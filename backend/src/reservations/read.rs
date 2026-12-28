//! Reading reservations as the windows get them.

use chrono::NaiveDate;
use rusqlite::{Connection, Row};

use super::{Reservation, ReservationError, ReservedTable, Result, Status, day_hours};
use crate::db::columns::parsed;
use crate::orders::Author;

/// The columns of [`read_reserved_table`], from `dining_tables t`.
pub(super) const RESERVED_TABLE: &str = "t.id, t.name, t.seats";

const RESERVATIONS: &str = "
    SELECT r.id, r.business_day, r.shift, r.starts_at, r.customer_name, r.phone, r.people, r.note, r.status, r.version,
           r.created_at, e.id, e.name
    FROM reservations r JOIN employees e ON e.id = r.created_by";

/// Which reservations to read, as conditions on `reservations r`.
pub(super) struct Wanted<'a> {
    pub condition: &'a str,
    pub order_by: &'a str,
}

/// Reads on a business day, which decides what is still to come.
#[derive(Clone, Copy)]
pub struct Reader<'a> {
    pub conn: &'a Connection,
    pub today: NaiveDate,
}

impl Reader<'_> {
    pub fn find(self, id: i64) -> Result<Reservation> {
        let one = Wanted { condition: "r.id = ?1", order_by: "r.id" };
        self.select(&one, [id])?.pop().ok_or(ReservationError::NotFound)
    }

    /// The ones of a business day by time, whatever their status.
    pub(super) fn of_day(self, day: NaiveDate) -> rusqlite::Result<Vec<Reservation>> {
        self.select(&Wanted { condition: "r.business_day = ?1", order_by: "r.starts_at, r.id" }, [day.to_string()])
    }

    pub(super) fn select(self, wanted: &Wanted, params: impl rusqlite::Params) -> rusqlite::Result<Vec<Reservation>> {
        let Wanted { condition, order_by } = wanted;
        let mut query = self.conn.prepare_cached(&format!("{RESERVATIONS} WHERE {condition} ORDER BY {order_by}"))?;
        let read: Vec<Reservation> = query.query_map(params, read_reservation)?.collect::<rusqlite::Result<_>>()?;
        read.into_iter().map(|reservation| self.complete(reservation)).collect()
    }

    fn complete(self, reservation: Reservation) -> rusqlite::Result<Reservation> {
        Ok(Reservation {
            tables: tables_of(self.conn, &reservation)?,
            outside_hours: self.is_outside_hours(&reservation)?,
            ..reservation
        })
    }

    fn is_outside_hours(self, reservation: &Reservation) -> rusqlite::Result<bool> {
        if reservation.status != Status::Booked || reservation.business_day < self.today {
            return Ok(false);
        }
        let hours = day_hours::of_day(self.conn, reservation.business_day)?.hours;
        Ok(!hours.include(reservation.shift, reservation.starts_at.time()))
    }
}

/// Without its tables, and without looking at the hours.
fn read_reservation(row: &Row) -> rusqlite::Result<Reservation> {
    Ok(Reservation {
        id: row.get(0)?,
        business_day: parsed(row, 1)?,
        shift: row.get(2)?,
        starts_at: parsed(row, 3)?,
        outside_hours: false,
        customer_name: row.get(4)?,
        phone: row.get(5)?,
        people: row.get(6)?,
        note: row.get(7)?,
        tables: Vec::new(),
        status: row.get(8)?,
        version: row.get(9)?,
        created_at: parsed(row, 10)?,
        created_by: Author { id: row.get(11)?, name: row.get(12)? },
    })
}

fn tables_of(conn: &Connection, reservation: &Reservation) -> rusqlite::Result<Vec<ReservedTable>> {
    conn.prepare_cached(&format!(
        "SELECT {RESERVED_TABLE} FROM reservation_tables rt JOIN dining_tables t ON t.id = rt.table_id
         WHERE rt.reservation_id = ?1 AND rt.version = ?2 ORDER BY t.sort_order, t.id"
    ))?
    .query_map([reservation.id, reservation.version], read_reserved_table)?
    .collect()
}

pub(super) fn read_reserved_table(row: &Row) -> rusqlite::Result<ReservedTable> {
    Ok(ReservedTable { id: row.get(0)?, name: row.get(1)?, seats: row.get(2)? })
}
