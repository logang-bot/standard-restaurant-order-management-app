//! The sales of a period as an Excel file. Everything it says is read at once,
//! and the file is made without the database.

mod blocks;
mod formats;
mod labels;
pub mod orders;
mod orders_sheet;
mod summary_sheet;
pub mod workbook;

use chrono::{DateTime, Utc};
use rusqlite::Connection;

use super::period::Period;
use super::{Report, report};
use crate::business_day::Moment;
use crate::settings::restaurant_name;
use orders::OrderRow;

/// What the file says.
#[derive(Debug)]
pub struct Contents {
    pub restaurant: Option<String>,
    pub made_at: DateTime<Utc>,
    pub report: Report,
    pub orders: Vec<OrderRow>,
}

/// In one call to the database, so both sheets have the same orders.
pub fn read(conn: &Connection, Moment { at, today }: Moment, period: Period) -> rusqlite::Result<Contents> {
    Ok(Contents {
        restaurant: restaurant_name(conn)?,
        made_at: at,
        report: report(conn, today, period)?,
        orders: orders::in_period(conn, period)?,
    })
}
