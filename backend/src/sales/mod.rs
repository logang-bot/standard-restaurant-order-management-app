//! What was sold in a period, worked out each time from the orders. A sale is
//! any order that isn't cancelled, with what it has now.

pub mod cancelled;
pub mod cancelled_orders;
pub mod dishes;
pub mod export;
pub mod period;
pub mod timeline;
pub mod totals;

use chrono::NaiveDate;
use rusqlite::{Connection, OptionalExtension};
use serde::Serialize;

use crate::business_day::DEFAULT_START;
use crate::db::columns::parsed;
use cancelled::Cancelled;
use dishes::Menu;
use period::Period;
use timeline::Timeline;
use totals::{Totals, sales_in};

#[derive(Debug, Serialize)]
pub struct Report {
    /// The current business day.
    pub today: NaiveDate,
    #[serde(flatten)]
    pub period: Period,
    #[serde(flatten)]
    pub totals: Totals,
    /// `None` for a single day.
    pub timeline: Option<Timeline>,
    #[serde(flatten)]
    pub menu: Menu,
    pub cancelled: Cancelled,
}

/// The sales of `period`. In one call to the database, so all of its parts are
/// from the same moment.
pub fn report(conn: &Connection, today: NaiveDate, period: Period) -> rusqlite::Result<Report> {
    let sales = sales_in(conn, period)?;
    Ok(Report {
        today,
        period,
        totals: Totals::of(&sales, DEFAULT_START),
        timeline: Timeline::of(&sales, period, first_order(conn)?),
        menu: Menu::sold_in(conn, period)?,
        cancelled: Cancelled::in_period(conn, period)?,
    })
}

fn first_order(conn: &Connection) -> rusqlite::Result<Option<NaiveDate>> {
    let query = "SELECT business_day FROM orders ORDER BY business_day LIMIT 1";
    conn.query_row(query, [], |row| parsed(row, 0)).optional()
}
