//! Which tables a reservation has, and whether it keeps them from the others.
//! Tables are only taken by [`hold`], so the check is in one place.

use rusqlite::{Connection, params};

use super::read::{RESERVED_TABLE, read_reserved_table};
use super::{ReservationError, ReservedTable, Result};

const ASSIGN: &str = "
    INSERT INTO reservation_tables (reservation_id, version, table_id, business_day, shift, holds)
    SELECT r.id, r.version, t.id, r.business_day, r.shift, 0
    FROM reservations r JOIN dining_tables t ON t.id = ?2 WHERE r.id = ?1";

const THAT_CAN_NOT_BE_HAD: &str = "
    FROM reservations r
    JOIN reservation_tables mine ON mine.reservation_id = r.id AND mine.version = r.version
    JOIN dining_tables t ON t.id = mine.table_id
    WHERE r.id = ?1 AND (t.active = 0 OR EXISTS (
        SELECT 1 FROM reservation_tables other
        WHERE other.table_id = t.id AND other.business_day = r.business_day AND other.shift = r.shift
            AND other.holds = 1 AND other.reservation_id <> r.id))
    ORDER BY t.sort_order, t.id";

/// Writes down the tables of a reservation's current version, without taking
/// them yet.
pub(super) fn assign(conn: &Connection, reservation: i64, tables: &[i64]) -> Result<()> {
    let mut insert = conn.prepare_cached(ASSIGN)?;
    for table in tables {
        if insert.execute(params![reservation, table])? == 0 {
            return Err(ReservationError::TableNotFound);
        }
    }
    Ok(())
}

/// Takes the tables of the current version for its day and shift, or none of them
/// if one can't be had.
pub(super) fn hold(conn: &Connection, reservation: i64) -> Result<()> {
    let unavailable = unavailable(conn, reservation)?;
    if !unavailable.is_empty() {
        return Err(ReservationError::TableUnavailable(unavailable));
    }
    conn.execute(
        "UPDATE reservation_tables SET holds = 1
         WHERE reservation_id = ?1 AND version = (SELECT version FROM reservations WHERE id = ?1)",
        [reservation],
    )?;
    Ok(())
}

/// Lets go of whatever the reservation holds.
pub(super) fn release(conn: &Connection, reservation: i64) -> rusqlite::Result<()> {
    conn.execute("UPDATE reservation_tables SET holds = 0 WHERE reservation_id = ?1 AND holds = 1", [reservation])?;
    Ok(())
}

/// The tables of the current version that are hidden or held by another one.
fn unavailable(conn: &Connection, reservation: i64) -> rusqlite::Result<Vec<ReservedTable>> {
    let wanted = format!("SELECT {RESERVED_TABLE} {THAT_CAN_NOT_BE_HAD}");
    conn.prepare_cached(&wanted)?.query_map([reservation], read_reserved_table)?.collect()
}
