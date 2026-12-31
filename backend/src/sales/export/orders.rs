//! Every order of a period, without its customer and its dishes: a file has no
//! PIN.

use chrono::{DateTime, NaiveDate, Utc};
use rusqlite::{Connection, Row};

use crate::db::columns::parsed;
use crate::orders::{Service, Status};
use crate::sales::period::Period;

const BY_DAY_AND_NUMBER: &str = "
    SELECT o.business_day, o.daily_number, o.created_at, o.service, o.status,
           iif(o.status = 'cancelled', NULL, o.total_centavos), by.name, o.cancel_reason
    FROM orders o
    JOIN employees by ON by.id = o.created_by
    WHERE o.business_day BETWEEN ?1 AND ?2
    ORDER BY o.business_day, o.daily_number";

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct OrderRow {
    pub business_day: NaiveDate,
    /// Its number within the business day.
    pub number: i64,
    pub registered_at: DateTime<Utc>,
    pub service: Service,
    pub status: Status,
    /// `None` if it was cancelled, so that the rest add up to what was sold.
    pub total_centavos: Option<i64>,
    pub registered_by: String,
    /// Why it was cancelled, as it was written. `None` too if it was undone.
    pub reason: Option<String>,
}

pub(super) fn in_period(conn: &Connection, period: Period) -> rusqlite::Result<Vec<OrderRow>> {
    let days = [period.from.to_string(), period.to.to_string()];
    conn.prepare(BY_DAY_AND_NUMBER)?.query_map(days, read_order)?.collect()
}

fn read_order(row: &Row) -> rusqlite::Result<OrderRow> {
    Ok(OrderRow {
        business_day: parsed(row, 0)?,
        number: row.get(1)?,
        registered_at: parsed(row, 2)?,
        service: row.get(3)?,
        status: row.get(4)?,
        total_centavos: row.get(5)?,
        registered_by: row.get(6)?,
        reason: row.get(7)?,
    })
}
