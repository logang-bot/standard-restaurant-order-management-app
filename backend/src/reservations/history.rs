//! Who changes a reservation, and the record of everything that happened to it.

use chrono::{DateTime, Utc};
use rusqlite::{Connection, params};

use super::read::Reader;
use super::{Reservation, Result, Saved, Status};
use crate::business_day::{Clock, Moment};
use crate::db::change::write;
use crate::db::columns::{parsed, text_enum};
use crate::settings::format_time;

/// Where a change is made, and by whom.
pub struct Desk<'a> {
    pub conn: &'a mut Connection,
    pub clock: &'a Clock,
    pub employee: i64,
}

impl Desk<'_> {
    pub(super) fn write<T>(self, change: impl FnOnce(&Act) -> Result<T>) -> Result<T> {
        let employee = self.employee;
        write(self.conn, self.clock, |tx, now| change(&Act { tx, now, employee }))
    }
}

/// One change while it is made: its transaction, its moment and its author.
pub(super) struct Act<'a> {
    pub tx: &'a Connection,
    pub now: Moment,
    pub employee: i64,
}

impl Act<'_> {
    pub fn find(&self, id: i64) -> Result<Reservation> {
        Reader { conn: self.tx, today: self.now.today }.find(id)
    }

    /// Adds what just happened to the history of a reservation, with what it
    /// says now. Gives it as it was saved.
    pub fn record(&self, id: i64, what: Happened) -> Result<Saved> {
        self.tx.execute(
            "INSERT INTO reservation_events (reservation_id, kind, from_status, to_status, version, business_day, shift,
                                             starts_at, customer_name, phone, people, note, employee_id, at)
             SELECT id, ?2, ?3, status, version, business_day, shift, starts_at, customer_name, phone, people, note, ?4, ?5
             FROM reservations WHERE id = ?1",
            params![id, what.kind, what.from, self.employee, format_time(self.now.at)],
        )?;
        Ok(Saved { reservation: self.find(id)?, changed: true })
    }
}

text_enum!(
    /// What happened to a reservation. The list the database column refers to.
    EventKind { Taken = "taken", Changed = "changed", Moved = "moved", MoveUndone = "move_undone" }
);

pub(super) struct Happened {
    pub kind: EventKind,
    /// The status it had. `None` when it was taken.
    pub from: Option<Status>,
}

/// One entry of a reservation's history.
pub(super) struct Event {
    pub kind: EventKind,
    pub from: Option<Status>,
    pub to: Status,
    pub at: DateTime<Utc>,
}

/// The last thing that happened to a reservation. By ID and not by time, which
/// goes back when someone corrects the laptop's clock.
pub(super) fn last_event(conn: &Connection, reservation: i64) -> rusqlite::Result<Event> {
    conn.query_row(
        "SELECT kind, from_status, to_status, at FROM reservation_events WHERE reservation_id = ?1 ORDER BY id DESC LIMIT 1",
        [reservation],
        |row| Ok(Event { kind: row.get(0)?, from: row.get(1)?, to: row.get(2)?, at: parsed(row, 3)? }),
    )
}
