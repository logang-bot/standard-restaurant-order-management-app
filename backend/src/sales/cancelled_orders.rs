//! The cancelled orders one by one, a page at a time.

use chrono::NaiveDate;
use rusqlite::{Connection, Row, params};
use serde::Serialize;

use super::period::Period;
use crate::db::columns::parsed;

const PAGE: usize = 50;

/// Cancelling an order and undoing it are recorded once, and nothing follows.
const NEWEST_FIRST: &str = "
    SELECT o.id, o.business_day, o.daily_number, o.customer_name, o.cancel_reason, by.name
    FROM orders o
    JOIN order_events e ON e.order_id = o.id AND e.kind IN ('cancelled', 'undone')
    JOIN employees by ON by.id = e.employee_id
    WHERE o.business_day BETWEEN ?1 AND ?2 AND o.status = 'cancelled' AND o.id < ?3
    ORDER BY o.id DESC LIMIT ?4";

#[derive(Debug, Serialize)]
pub struct Page {
    pub orders: Vec<CancelledOrder>,
    /// There are older ones.
    pub more: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CancelledOrder {
    pub id: i64,
    pub business_day: NaiveDate,
    /// Its number within the business day.
    pub number: i64,
    pub customer_name: String,
    /// As it was written. `None` if it was undone.
    pub reason: Option<String>,
    pub cancelled_by: String,
}

impl Page {
    /// Those with a smaller ID than `before`, or the newest ones. By ID and not
    /// by a page number: one that is cancelled meanwhile moves no other.
    pub fn before(conn: &Connection, period: Period, before: Option<i64>) -> rusqlite::Result<Self> {
        let (from, to) = (period.from.to_string(), period.to.to_string());
        let one_more = PAGE as i64 + 1;
        let mut orders: Vec<_> = conn
            .prepare(NEWEST_FIRST)?
            .query_map(params![from, to, before.unwrap_or(i64::MAX), one_more], read_order)?
            .collect::<rusqlite::Result<_>>()?;
        let more = orders.len() > PAGE;
        orders.truncate(PAGE);
        Ok(Self { orders, more })
    }
}

fn read_order(row: &Row) -> rusqlite::Result<CancelledOrder> {
    Ok(CancelledOrder {
        id: row.get(0)?,
        business_day: parsed(row, 1)?,
        number: row.get(2)?,
        customer_name: row.get(3)?,
        reason: row.get(4)?,
        cancelled_by: row.get(5)?,
    })
}
