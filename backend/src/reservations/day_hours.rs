//! The hours of one day, and what a change of hours leaves out. A reservation is
//! never cancelled by it: someone has to call the customer.

use std::collections::HashSet;

use chrono::{DateTime, NaiveDate, Utc};
use rusqlite::{Connection, OptionalExtension, Row, params};
use serde::Serialize;

use super::content::check_day;
use super::history::{Act, Desk};
use super::hours::{self, Hours, save_usual, to_json};
use super::{ReservationError, Result, Shift, StartsAt, Status};
use crate::business_day::Clock;
use crate::db::change::write;
use crate::db::columns::parsed;
use crate::orders::Author;
use crate::settings::format_time;

const LAST_OF_DAY: &str = "
    SELECT h.hours, h.at, e.id, e.name FROM reservation_hours h JOIN employees e ON e.id = h.employee_id
    WHERE h.business_day = ?1 ORDER BY h.id DESC LIMIT 1";

/// The hours that count on a day.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DayHours {
    pub hours: Hours,
    /// Who gave the day its own. `None` when it has the usual ones.
    pub own: Option<OwnHours>,
}

impl DayHours {
    fn own_hours(&self) -> Option<Hours> {
        self.own.as_ref().map(|_| self.hours)
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OwnHours {
    pub changed_by: Author,
    pub changed_at: DateTime<Utc>,
}

/// What someone wants to save.
#[derive(Debug, Clone, Copy)]
pub struct HoursChange<T> {
    pub hours: T,
    /// How many reservations left out the user was told about.
    pub confirmed: usize,
}

/// A reservation still to come.
struct Waiting {
    day: NaiveDate,
    shift: Shift,
    starts_at: StartsAt,
}

/// The change from some hours to others.
struct Step {
    before: Hours,
    after: Hours,
}

impl Step {
    /// One that was already out before doesn't count.
    fn left_out(&self, waiting: Vec<Waiting>) -> Vec<Waiting> {
        let is_out = |Waiting { shift, starts_at, .. }: &Waiting| {
            self.before.include(*shift, starts_at.time()) && !self.after.include(*shift, starts_at.time())
        };
        waiting.into_iter().filter(is_out).collect()
    }
}

pub fn of_day(conn: &Connection, day: NaiveDate) -> rusqlite::Result<DayHours> {
    let last = conn.prepare_cached(LAST_OF_DAY)?.query_row([day.to_string()], read_own).optional()?;
    match last.flatten() {
        Some((hours, own)) => Ok(DayHours { hours, own: Some(own) }),
        None => Ok(DayHours { hours: hours::usual(conn)?, own: None }),
    }
}

/// Gives a day its own hours, or the usual ones again with `None`. Gives whether
/// there was anything to change.
pub fn change_day(desk: Desk, day: NaiveDate, change: HoursChange<Option<Hours>>) -> Result<bool> {
    desk.write(|act| {
        check_day(day, act.now.today)?;
        let before = of_day(act.tx, day)?;
        if before.own_hours() == change.hours {
            return Ok(false);
        }
        let step = Step { before: before.hours, after: change.hours.map_or_else(|| hours::usual(act.tx), Ok)? };
        confirm(&step.left_out(still_to_come(act.tx, act.now.today, |waiting| waiting.day == day)?), change.confirmed)?;
        add_row(act, day, change.hours)
    })
}

/// Changes the hours of every day without its own.
pub fn change_usual(conn: &mut Connection, clock: &Clock, change: HoursChange<Hours>) -> Result<bool> {
    write(conn, clock, |tx, now| {
        let step = Step { before: hours::usual(tx)?, after: change.hours };
        if step.before == step.after {
            return Ok(false);
        }
        let own = days_with_their_own(tx)?;
        let waiting = still_to_come(tx, now.today, |waiting| !own.contains(&waiting.day))?;
        confirm(&step.left_out(waiting), change.confirmed)?;
        save_usual(tx, &change.hours)
    })
}

/// `None` when the last thing that happened was going back to the usual ones.
fn read_own(row: &Row) -> rusqlite::Result<Option<(Hours, OwnHours)>> {
    let hours: Option<String> = row.get(0)?;
    let own = OwnHours { changed_at: parsed(row, 1)?, changed_by: Author { id: row.get(2)?, name: row.get(3)? } };
    Ok(hours.and_then(|text| serde_json::from_str(&text).ok()).map(|hours| (hours, own)))
}

/// Refuses a change that leaves out more reservations than the user knows about.
fn confirm(left_out: &[Waiting], confirmed: usize) -> Result<()> {
    match left_out.first() {
        Some(first) if left_out.len() > confirmed => {
            Err(ReservationError::HoursLeaveOut { count: left_out.len(), day: first.day })
        }
        _ => Ok(()),
    }
}

/// The booked ones from `today` on that count, by time.
fn still_to_come(conn: &Connection, today: NaiveDate, counts: impl Fn(&Waiting) -> bool) -> rusqlite::Result<Vec<Waiting>> {
    let read = |row: &Row| Ok(Waiting { day: parsed(row, 0)?, shift: row.get(1)?, starts_at: parsed(row, 2)? });
    conn.prepare("SELECT business_day, shift, starts_at FROM reservations WHERE status = ?1 AND business_day >= ?2 ORDER BY starts_at")?
        .query_map(params![Status::Booked, today.to_string()], read)?
        .filter(|waiting| waiting.as_ref().map_or(true, &counts))
        .collect()
}

fn days_with_their_own(conn: &Connection) -> rusqlite::Result<HashSet<NaiveDate>> {
    conn.prepare(
        "SELECT business_day FROM reservation_hours
         WHERE hours IS NOT NULL AND id IN (SELECT max(id) FROM reservation_hours GROUP BY business_day)",
    )?
    .query_map([], |row| parsed(row, 0))?
    .collect()
}

fn add_row(act: &Act, day: NaiveDate, hours: Option<Hours>) -> Result<bool> {
    act.tx.execute(
        "INSERT INTO reservation_hours (business_day, hours, employee_id, at) VALUES (?1, ?2, ?3, ?4)",
        params![day.to_string(), hours.as_ref().map(to_json), act.employee, format_time(act.now.at)],
    )?;
    Ok(true)
}
