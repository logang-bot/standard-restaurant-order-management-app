//! The restaurant's tables, which can be reserved. An order doesn't know its
//! table.
//!
//! As in the menu, an update applies the given changes and judges the result.

use chrono::NaiveDate;
use rusqlite::{Connection, OptionalExtension, Row, params};
use serde::{Deserialize, Serialize};

use crate::db::columns::parsed;
use crate::placing::moved;
use crate::text::{name_key, valid_text};

/// Published after every saved change to the tables.
pub const TABLES_CHANGED: &str = "tables.changed";

const MAX_NAME: usize = 20;
const MAX_SEATS: i64 = 50;

#[derive(Debug, thiserror::Error)]
pub enum TableError {
    #[error("{0}")]
    Invalid(String),
    #[error("another visible table has that name")]
    NameTaken,
    #[error("the table is reserved from {day} on")]
    HasReservations { day: NaiveDate },
    #[error("no such table")]
    NotFound,
    #[error("table query failed: {0}")]
    Db(#[from] rusqlite::Error),
}

type Result<T> = std::result::Result<T, TableError>;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct DiningTable {
    pub id: i64,
    pub name: String,
    pub seats: i64,
    /// A hidden one isn't offered any more, but its reservations still name it.
    pub active: bool,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct NewTable {
    pub name: String,
    pub seats: i64,
}

/// What to change in a table; `None` leaves it as it is.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct TableChanges {
    pub name: Option<String>,
    pub seats: Option<i64>,
    pub active: Option<bool>,
}

impl TableChanges {
    fn apply(self, table: DiningTable) -> DiningTable {
        DiningTable {
            id: table.id,
            name: self.name.unwrap_or(table.name),
            seats: self.seats.unwrap_or(table.seats),
            active: self.active.unwrap_or(table.active),
        }
    }
}

/// A change to a table, on a business day.
#[derive(Debug, Clone)]
pub struct TableUpdate {
    pub id: i64,
    pub changes: TableChanges,
    pub today: NaiveDate,
}

/// Every table in its order, hidden ones included.
pub fn list(conn: &Connection) -> rusqlite::Result<Vec<DiningTable>> {
    conn.prepare_cached("SELECT id, name, seats, active FROM dining_tables ORDER BY sort_order, id")?
        .query_map([], read_table)?
        .collect()
}

pub fn create(conn: &Connection, new: NewTable) -> Result<i64> {
    let table = checked(conn, DiningTable { id: 0, name: new.name, seats: new.seats, active: true })?;
    conn.execute(
        "INSERT INTO dining_tables (name, name_key, seats, sort_order)
         VALUES (?1, ?2, ?3, (SELECT coalesce(max(sort_order), -1) + 1 FROM dining_tables))",
        params![table.name, name_key(&table.name), table.seats],
    )?;
    Ok(conn.last_insert_rowid())
}

/// Hiding a table that is reserved on `today` or later is refused.
pub fn update(conn: &Connection, TableUpdate { id, changes, today }: TableUpdate) -> Result<i64> {
    let table = checked(conn, changes.apply(find(conn, id)?))?;
    if let Some(day) = first_day_reserved(conn, id, today)?.filter(|_| !table.active) {
        return Err(TableError::HasReservations { day });
    }
    conn.execute(
        "UPDATE dining_tables SET name = ?2, name_key = ?3, seats = ?4, active = ?5 WHERE id = ?1",
        params![id, table.name, name_key(&table.name), table.seats, table.active],
    )?;
    Ok(id)
}

/// Puts a table just before `before`, or last.
pub fn place(conn: &Connection, id: i64, before: Option<i64>) -> Result<i64> {
    find(conn, id)?;
    let ids = list(conn)?.into_iter().map(|table| table.id).collect();
    for (place, id) in moved(ids, id, before).map_err(TableError::Invalid)?.into_iter().enumerate() {
        conn.execute("UPDATE dining_tables SET sort_order = ?2 WHERE id = ?1", params![id, place as i64])?;
    }
    Ok(id)
}

pub(crate) fn find(conn: &Connection, id: i64) -> Result<DiningTable> {
    conn.query_row("SELECT id, name, seats, active FROM dining_tables WHERE id = ?1", [id], read_table)
        .optional()?
        .ok_or(TableError::NotFound)
}

/// A table as it would be saved, if it can be. A new one has ID 0.
fn checked(conn: &Connection, table: DiningTable) -> Result<DiningTable> {
    let name = valid_text("name", &table.name, MAX_NAME).map_err(TableError::Invalid)?;
    if name.is_empty() {
        return Err(TableError::Invalid("name is required".into()));
    }
    if !(1..=MAX_SEATS).contains(&table.seats) {
        return Err(TableError::Invalid(format!("seats must be from 1 to {MAX_SEATS}")));
    }
    let table = DiningTable { name, ..table };
    if table.active && is_name_taken(conn, &table)? { Err(TableError::NameTaken) } else { Ok(table) }
}

/// From `today` on. A reservation that is cancelled or didn't come holds none.
fn first_day_reserved(conn: &Connection, id: i64, today: NaiveDate) -> rusqlite::Result<Option<NaiveDate>> {
    conn.prepare_cached(
        "SELECT business_day FROM reservation_tables WHERE table_id = ?1 AND holds = 1 AND business_day >= ?2
         ORDER BY business_day LIMIT 1",
    )?
    .query_row(params![id, today.to_string()], |row| parsed(row, 0))
    .optional()
}

fn is_name_taken(conn: &Connection, table: &DiningTable) -> rusqlite::Result<bool> {
    conn.query_row(
        "SELECT EXISTS (SELECT 1 FROM dining_tables WHERE active = 1 AND name_key = ?1 AND id <> ?2)",
        params![name_key(&table.name), table.id],
        |row| row.get(0),
    )
}

fn read_table(row: &Row) -> rusqlite::Result<DiningTable> {
    Ok(DiningTable { id: row.get(0)?, name: row.get(1)?, seats: row.get(2)?, active: row.get(3)? })
}
