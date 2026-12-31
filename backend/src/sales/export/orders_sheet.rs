//! The sheet *Pedidos*: a row for each order.

use chrono::{DateTime, Local, NaiveTime, Timelike, Utc};
use rust_xlsxwriter::{Worksheet, XlsxError};

use super::formats::{Formats, bolivianos};
use super::labels;
use super::orders::OrderRow;
use crate::orders::Status;

/// Each column, and how many characters fit in it.
const COLUMNS: [(&str, u8); 8] = [
    (labels::DAY, 12),
    (labels::NUMBER, 8),
    (labels::TIME, 9),
    (labels::SERVICE, 13),
    (labels::STATUS, 13),
    (labels::TOTAL, 16),
    (labels::REGISTERED_BY, 24),
    (labels::REASON, 48),
];
const LAST_COLUMN: u16 = COLUMNS.len() as u16 - 1;

pub(super) struct OrdersSheet<'a> {
    pub sheet: &'a mut Worksheet,
    pub formats: &'a Formats,
}

impl OrdersSheet<'_> {
    pub fn write(&mut self, orders: &[OrderRow]) -> Result<(), XlsxError> {
        self.sheet.set_name(labels::ORDERS_SHEET)?;
        self.write_headings()?;
        for (row, order) in (1..).zip(orders) {
            self.write_order(row, order)?;
        }
        self.sheet.set_freeze_panes(1, 0)?;
        self.sheet.autofilter(0, 0, orders.len() as u32, LAST_COLUMN)?;
        Ok(())
    }

    fn write_headings(&mut self) -> Result<(), XlsxError> {
        for (column, (heading, width)) in (0..).zip(COLUMNS) {
            self.sheet.set_column_width(column, width)?;
            self.sheet.write_string_with_format(0, column, heading, &self.formats.headings.texts)?;
        }
        Ok(())
    }

    fn write_order(&mut self, row: u32, order: &OrderRow) -> Result<(), XlsxError> {
        self.sheet
            .write_datetime_with_format(row, 0, order.business_day, &self.formats.dates.day)?
            .write_number_with_format(row, 1, order.number as f64, &self.formats.order_number)?
            .write_datetime_with_format(row, 2, minute_of(order.registered_at), &self.formats.dates.time)?
            .write_string(row, 3, labels::service(order.service))?
            .write_string(row, 4, labels::status(order.status))?
            .write_string_with_format(row, 6, &order.registered_by, &self.formats.after_amount)?;
        self.write_total_or_reason(row, order)
    }

    fn write_total_or_reason(&mut self, row: u32, order: &OrderRow) -> Result<(), XlsxError> {
        if let Some(total) = order.total_centavos {
            self.sheet.write_number_with_format(row, 5, bolivianos(total), &self.formats.amount)?;
        }
        if order.status == Status::Cancelled {
            self.sheet.write_string(row, 7, order.reason.as_deref().unwrap_or(labels::UNDONE))?;
        }
        Ok(())
    }
}

/// As the app shows it. With its seconds, each program would decide whether to
/// round it up.
fn minute_of(at: DateTime<Utc>) -> NaiveTime {
    let time = at.with_timezone(&Local).time();
    NaiveTime::from_hms_opt(time.hour(), time.minute(), 0).unwrap_or(time)
}
