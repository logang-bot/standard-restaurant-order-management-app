//! The sheet *Resumen*: what *Ventas* shows, in blocks one below the other.

use chrono::Local;
use rust_xlsxwriter::{Format, Worksheet, XlsxError};

use super::blocks::{self, Block, Row, Value, text};
use super::formats::{Formats, Headings, bolivianos};
use super::{Contents, labels};
use crate::sales::totals::Totals;

/// How many characters fit in each column.
const WIDTHS: [u8; 4] = [40, 24, 12, 18];
/// The first column with numbers.
const NUMBERS: u16 = 2;

pub(super) struct SummarySheet<'a> {
    sheet: &'a mut Worksheet,
    formats: &'a Formats,
    /// The next row to write.
    row: u32,
}

/// A number, and how it is shown.
struct Figure<'a> {
    number: f64,
    format: &'a Format,
}

impl<'a> SummarySheet<'a> {
    pub fn on(sheet: &'a mut Worksheet, formats: &'a Formats) -> Self {
        Self { sheet, formats, row: 0 }
    }

    pub fn write(&mut self, contents: &Contents) -> Result<(), XlsxError> {
        self.sheet.set_name(labels::SUMMARY_SHEET)?;
        for (column, width) in (0..).zip(WIDTHS) {
            self.sheet.set_column_width(column, width)?;
        }
        self.write_beginning(contents)?;
        self.write_totals(&contents.report.totals)?;
        blocks::of(&contents.report).iter().try_for_each(|block| self.write_block(block))
    }

    fn write_beginning(&mut self, contents: &Contents) -> Result<(), XlsxError> {
        if let Some(restaurant) = &contents.restaurant {
            self.sheet.write_string_with_format(self.row, 0, restaurant, &self.formats.headings.sheet)?;
            self.row += 1;
        }
        let days = contents.report.period;
        self.write_row(&with_second(labels::FROM, Value::Day(days.from)))?;
        self.write_row(&with_second(labels::TO, Value::Day(days.to)))?;
        let made_at = contents.made_at.with_timezone(&Local).naive_local();
        self.write_row(&with_second(labels::MADE_AT, Value::Moment(made_at)))?;
        self.write_row(&with_second(labels::EXPLAINED, Value::Empty))
    }

    fn write_totals(&mut self, Totals { sold, average_centavos, .. }: &Totals) -> Result<(), XlsxError> {
        self.row += 1;
        let average = average_centavos.map_or(Value::Empty, Value::Centavos);
        self.write_row(&[text(labels::SOLD), Value::Empty, Value::Empty, Value::Centavos(sold.total_centavos)])?;
        self.write_row(&[text(labels::ORDERS), Value::Empty, Value::Count(sold.orders), Value::Empty])?;
        self.write_row(&[text(labels::AVERAGE), Value::Empty, Value::Empty, average])
    }

    fn write_block(&mut self, Block { title, headings, rows }: &Block) -> Result<(), XlsxError> {
        self.row += 1;
        self.sheet.write_string_with_format(self.row, 0, *title, &self.formats.headings.block)?;
        self.row += 1;
        if let Some(headings) = headings {
            self.write_headings(headings)?;
        }
        rows.iter().try_for_each(|row| self.write_row(row))
    }

    fn write_headings(&mut self, headings: &[&str; 4]) -> Result<(), XlsxError> {
        for (column, heading) in (0..).zip(headings) {
            let Headings { texts, numbers, .. } = &self.formats.headings;
            let format = if column < NUMBERS { texts } else { numbers };
            self.sheet.write_string_with_format(self.row, column, *heading, format)?;
        }
        self.row += 1;
        Ok(())
    }

    fn write_row(&mut self, row: &Row) -> Result<(), XlsxError> {
        for (column, value) in (0..).zip(row) {
            self.write_value(column, value)?;
        }
        self.row += 1;
        Ok(())
    }

    fn write_value(&mut self, column: u16, value: &Value) -> Result<(), XlsxError> {
        let (row, formats) = (self.row, self.formats);
        match value {
            Value::Empty => Ok(()),
            Value::Text(text) => self.sheet.write_string(row, column, text).map(drop),
            Value::Day(day) => self.sheet.write_datetime_with_format(row, column, day, &formats.dates.day).map(drop),
            Value::Moment(at) => self.sheet.write_datetime_with_format(row, column, at, &formats.dates.moment).map(drop),
            Value::Share(share) => self.write_figure(column, Figure { number: *share, format: &formats.share }),
            Value::Count(count) => self.write_figure(column, Figure { number: *count as f64, format: &formats.count }),
            Value::Centavos(n) => self.write_figure(column, Figure { number: bolivianos(*n), format: &formats.amount }),
        }
    }

    fn write_figure(&mut self, column: u16, Figure { number, format }: Figure) -> Result<(), XlsxError> {
        self.sheet.write_number_with_format(self.row, column, number, format).map(drop)
    }
}

fn with_second(first: &str, second: Value) -> Row {
    [text(first), second, Value::Empty, Value::Empty]
}
