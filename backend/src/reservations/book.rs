//! Taking a reservation, and changing it while it is booked.
//!
//! The order of the checks decides which refusal the user sees: the key or the
//! version, then the day, the hours and the tables. What is already saved as it
//! was sent is never refused, so a lost answer can be asked for again.

use rusqlite::{Connection, OptionalExtension, Row, params};

use super::content::{Content, NewReservation, ReservationChange, check_day, digits_of};
use super::history::{Act, Desk, EventKind, Happened};
use super::holding::{assign, hold, release};
use super::{Reservation, ReservationError, Result, Saved, Shift, StartsAt, Status, day_hours, invalid};
use crate::db::columns::parsed;
use crate::settings::format_time;
use crate::text::{name_key, valid_key};

const INSERT: &str = "
    INSERT INTO reservations (idempotency_key, business_day, shift, starts_at, customer_name, customer_key, phone,
                              phone_digits, people, note, created_by, created_at)
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)";

const UPDATE: &str = "
    UPDATE reservations SET business_day = ?2, shift = ?3, starts_at = ?4, customer_name = ?5, customer_key = ?6,
                            phone = ?7, phone_digits = ?8, people = ?9, note = ?10, version = version + 1
    WHERE id = ?1";

const WHEN_TAKEN: &str = "
    SELECT customer_name, phone, business_day, starts_at, people, note FROM reservation_events
    WHERE reservation_id = ?1 AND kind = ?2";

const TABLES_WHEN_TAKEN: &str = "
    SELECT table_id FROM reservation_tables WHERE reservation_id = ?1 AND version = 1 ORDER BY table_id";

/// What is about to be written.
struct Booking<'a> {
    content: &'a Content,
    shift: Shift,
}

/// Saves a new reservation. One that was saved with the same key is given back,
/// also if it was changed since.
pub fn take(desk: Desk, new: NewReservation) -> Result<Saved> {
    let key = valid_key(new.idempotency_key.clone()).map_err(invalid)?;
    let content = Content::from(new).checked()?;
    desk.write(|act| match id_with_key(act.tx, &key)? {
        Some(id) => already_saved(act, id, &content),
        None => save_new(act, &key, &content),
    })
}

/// Changes a reservation. Who took it, and when, stay.
pub fn change(desk: Desk, id: i64, change: ReservationChange) -> Result<Saved> {
    let version = change.version;
    let content = Content::from(change).checked()?;
    desk.write(|act| {
        let before = find_booked(act, id)?;
        if content_of(&before) == content {
            return Ok(unchanged(before));
        }
        check_version(&before, version)?;
        save_change(act, &before, &content)
    })
}

fn unchanged(reservation: Reservation) -> Saved {
    Saved { reservation, changed: false }
}

fn id_with_key(conn: &Connection, key: &str) -> rusqlite::Result<Option<i64>> {
    conn.query_row("SELECT id FROM reservations WHERE idempotency_key = ?1", [key], |row| row.get(0)).optional()
}

fn already_saved(act: &Act, id: i64, content: &Content) -> Result<Saved> {
    let reservation = act.find(id)?;
    if content_when_taken(act.tx, id)? == *content {
        Ok(unchanged(reservation))
    } else {
        Err(ReservationError::KeyUsed(Box::new(reservation)))
    }
}

/// What it said when it was taken: a late retry has to be recognised also after
/// a change.
fn content_when_taken(conn: &Connection, id: i64) -> rusqlite::Result<Content> {
    let said = conn.query_row(WHEN_TAKEN, params![id, EventKind::Taken], read_content)?;
    let tables = conn.prepare_cached(TABLES_WHEN_TAKEN)?.query_map([id], |row| row.get(0))?.collect::<rusqlite::Result<_>>()?;
    Ok(Content { tables, ..said })
}

/// Without its tables.
fn read_content(row: &Row) -> rusqlite::Result<Content> {
    Ok(Content {
        customer_name: row.get(0)?,
        phone: row.get(1)?,
        day: parsed(row, 2)?,
        time: parsed::<StartsAt>(row, 3)?.time(),
        people: row.get(4)?,
        note: row.get(5)?,
        tables: Vec::new(),
    })
}

fn save_new(act: &Act, key: &str, content: &Content) -> Result<Saved> {
    check_day(content.day, act.now.today)?;
    let booking = Booking { content, shift: shift_of(act.tx, content)? };
    let id = insert(act, key, &booking)?;
    assign(act.tx, id, &content.tables)?;
    hold(act.tx, id)?;
    act.record(id, Happened { kind: EventKind::Taken, from: None })
}

fn insert(act: &Act, key: &str, Booking { content, shift }: &Booking) -> rusqlite::Result<i64> {
    let (day, starts_at) = (content.day.to_string(), StartsAt::new(content.day, content.time).to_string());
    let (name_key, digits) = (name_key(&content.customer_name), digits_of(&content.phone));
    act.tx.execute(INSERT, params![
        key, day, shift, starts_at, content.customer_name, name_key, content.phone, digits, content.people, content.note,
        act.employee, format_time(act.now.at),
    ])?;
    Ok(act.tx.last_insert_rowid())
}

fn find_booked(act: &Act, id: i64) -> Result<Reservation> {
    let found = act.find(id)?;
    if found.status == Status::Booked { Ok(found) } else { Err(ReservationError::NotEditable) }
}

fn check_version(reservation: &Reservation, version: i64) -> Result<()> {
    if reservation.version == version { Ok(()) } else { Err(ReservationError::Changed(Box::new(reservation.clone()))) }
}

fn content_of(reservation: &Reservation) -> Content {
    Content {
        customer_name: reservation.customer_name.clone(),
        phone: reservation.phone.clone(),
        day: reservation.business_day,
        time: reservation.starts_at.time(),
        people: reservation.people,
        tables: tables_by_id(reservation),
        note: reservation.note.clone(),
    }
}

fn tables_by_id(reservation: &Reservation) -> Vec<i64> {
    let mut tables: Vec<i64> = reservation.tables.iter().map(|table| table.id).collect();
    tables.sort_unstable();
    tables
}

/// First it lets go of the tables it had. A refusal brings them back, with the
/// rest of the transaction.
fn save_change(act: &Act, before: &Reservation, content: &Content) -> Result<Saved> {
    check_day(content.day, act.now.today)?;
    let is_same_time = (before.business_day, before.starts_at.time()) == (content.day, content.time);
    let shift = if is_same_time { before.shift } else { shift_of(act.tx, content)? };
    update(act.tx, before.id, &Booking { content, shift })?;
    release(act.tx, before.id)?;
    assign(act.tx, before.id, &content.tables)?;
    hold(act.tx, before.id)?;
    act.record(before.id, Happened { kind: EventKind::Changed, from: Some(before.status) })
}

fn update(conn: &Connection, id: i64, Booking { content, shift }: &Booking) -> rusqlite::Result<()> {
    let (day, starts_at) = (content.day.to_string(), StartsAt::new(content.day, content.time).to_string());
    let (name_key, digits) = (name_key(&content.customer_name), digits_of(&content.phone));
    conn.execute(UPDATE, params![
        id, day, shift, starts_at, content.customer_name, name_key, content.phone, digits, content.people, content.note,
    ])?;
    Ok(())
}

fn shift_of(conn: &Connection, content: &Content) -> Result<Shift> {
    let hours = day_hours::of_day(conn, content.day)?.hours;
    hours.shift_at(content.time).ok_or_else(|| ReservationError::OutsideHours(Box::new(hours)))
}
