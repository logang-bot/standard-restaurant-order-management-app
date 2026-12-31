//! The file itself, with its two sheets.

use rust_xlsxwriter::{DocProperties, Workbook, XlsxError};

use super::formats::Formats;
use super::Contents;
use super::orders_sheet::OrdersSheet;
use super::summary_sheet::SummarySheet;

/// The bytes of the file. They only depend on `contents`: without a date of its
/// own, the library would put that of the computer.
pub fn render(contents: &Contents) -> Result<Vec<u8>, XlsxError> {
    let mut workbook = Workbook::new();
    workbook.set_properties(&DocProperties::new().set_creation_datetime(&contents.made_at));
    let formats = Formats::new();
    SummarySheet::on(workbook.add_worksheet(), &formats).write(contents)?;
    OrdersSheet { sheet: workbook.add_worksheet(), formats: &formats }.write(&contents.orders)?;
    workbook.save_to_buffer()
}
