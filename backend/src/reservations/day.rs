//! Everything a window needs about one business day: one answer serves the list
//! and the form.

use chrono::NaiveDate;
use rusqlite::{Connection, Row, params};
use serde::Serialize;

use super::content::last_day;
use super::day_hours::{self, DayHours, OwnHours};
use super::hours::Hours;
use super::read::Reader;
use super::{Reservation, Shift};
use crate::business_day::DEFAULT_START;

const TABLES: &str = "
    SELECT t.id, t.name, t.seats, lunch.reservation_id, dinner.reservation_id FROM dining_tables t
    LEFT JOIN reservation_tables lunch
        ON lunch.table_id = t.id AND lunch.business_day = ?1 AND lunch.shift = ?2 AND lunch.holds = 1
    LEFT JOIN reservation_tables dinner
        ON dinner.table_id = t.id AND dinner.business_day = ?1 AND dinner.shift = ?3 AND dinner.holds = 1
    WHERE t.active = 1 ORDER BY t.sort_order, t.id";

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Day {
    pub business_day: NaiveDate,
    #[serde(flatten)]
    pub calendar: Calendar,
    pub hours: Hours,
    pub own_hours: Option<OwnHours>,
    pub reservations: Vec<Reservation>,
    /// The ones that aren't hidden.
    pub tables: Vec<DayTable>,
}

/// The days that can be reserved.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Calendar {
    /// The current business day.
    pub today: NaiveDate,
    /// The last one that can be reserved.
    pub last_day: NaiveDate,
    /// When a business day starts.
    pub day_start: String,
}

impl Calendar {
    fn on(today: NaiveDate) -> Self {
        Self { today, last_day: last_day(today), day_start: day_start() }
    }
}

#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DayTable {
    pub id: i64,
    pub name: String,
    pub seats: i64,
    pub held_by: HeldBy,
}

/// The reservation that holds a table for each shift.
#[derive(Debug, PartialEq, Eq, Serialize)]
pub struct HeldBy {
    pub lunch: Option<i64>,
    pub dinner: Option<i64>,
}

/// A business day, or `today` when none is chosen.
pub fn load(conn: &Connection, today: NaiveDate, chosen: Option<NaiveDate>) -> rusqlite::Result<Day> {
    let business_day = chosen.unwrap_or(today);
    let DayHours { hours, own } = day_hours::of_day(conn, business_day)?;
    Ok(Day {
        business_day,
        calendar: Calendar::on(today),
        hours,
        own_hours: own,
        reservations: Reader { conn, today }.of_day(business_day)?,
        tables: tables(conn, business_day)?,
    })
}

/// When a business day starts, such as `04:00`.
pub fn day_start() -> String {
    DEFAULT_START.format("%H:%M").to_string()
}

fn tables(conn: &Connection, day: NaiveDate) -> rusqlite::Result<Vec<DayTable>> {
    conn.prepare_cached(TABLES)?.query_map(params![day.to_string(), Shift::Lunch, Shift::Dinner], read_table)?.collect()
}

fn read_table(row: &Row) -> rusqlite::Result<DayTable> {
    let held_by = HeldBy { lunch: row.get(3)?, dinner: row.get(4)? };
    Ok(DayTable { id: row.get(0)?, name: row.get(1)?, seats: row.get(2)?, held_by })
}
