//! How many orders were cancelled, and why.

use std::cmp::Reverse;

use rusqlite::Connection;
use serde::Serialize;

use super::period::Period;
use crate::text::name_key;

/// How many reasons are listed. They are free text, so there can be hundreds.
const MAX_REASONS: usize = 10;

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct Cancelled {
    pub orders: i64,
    /// The most common ones, in that order.
    pub reasons: Vec<Reason>,
    /// How many orders have any other reason.
    pub others: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Reason {
    /// As the latest order with it says it. `None` for the orders that were
    /// undone, which have none.
    pub reason: Option<String>,
    pub orders: i64,
}

impl Cancelled {
    pub(super) fn in_period(conn: &Connection, period: Period) -> rusqlite::Result<Self> {
        let given = reasons_given(conn, period)?;
        let orders = given.len() as i64;
        let mut reasons = counted(given);
        reasons.truncate(MAX_REASONS);
        let listed: i64 = reasons.iter().map(|reason| reason.orders).sum();
        Ok(Self { orders, reasons, others: orders - listed })
    }
}

/// The reason of each one, the latest order first.
fn reasons_given(conn: &Connection, period: Period) -> rusqlite::Result<Vec<Option<String>>> {
    conn.prepare(
        "SELECT CASE WHEN undone THEN NULL ELSE cancel_reason END FROM orders
         WHERE business_day BETWEEN ?1 AND ?2 AND status = 'cancelled' ORDER BY id DESC",
    )?
    .query_map([period.from.to_string(), period.to.to_string()], |row| row.get(0))?
    .collect()
}

fn counted(given: Vec<Option<String>>) -> Vec<Reason> {
    let mut reasons: Vec<(Option<String>, Reason)> = Vec::new();
    for reason in given {
        let key = reason.as_deref().map(name_key);
        match reasons.iter_mut().find(|(known, _)| *known == key) {
            Some((_, known)) => known.orders += 1,
            None => reasons.push((key, Reason { reason, orders: 1 })),
        }
    }
    reasons.sort_by_key(|(_, reason)| Reverse(reason.orders));
    reasons.into_iter().map(|(_, reason)| reason).collect()
}
