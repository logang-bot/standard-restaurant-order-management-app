//! How the cells of the file look. The separators of a number are those of the
//! computer that opens it.

use rust_xlsxwriter::{Format, FormatAlign, FormatBorder};

use super::labels;

const CENTAVOS_IN_BOLIVIANO: f64 = 100.0;
const TITLE_SIZE: u8 = 16;
const BLOCK_TITLE_SIZE: u8 = 13;

pub(super) struct Formats {
    pub amount: Format,
    pub count: Format,
    pub share: Format,
    /// The number of an order, which nobody adds up.
    pub order_number: Format,
    /// A text at the right of an amount.
    pub after_amount: Format,
    pub dates: Dates,
    pub headings: Headings,
}

pub(super) struct Dates {
    pub day: Format,
    pub time: Format,
    pub moment: Format,
}

pub(super) struct Headings {
    pub sheet: Format,
    pub block: Format,
    pub texts: Format,
    /// Over a column of numbers.
    pub numbers: Format,
}

impl Formats {
    pub fn new() -> Self {
        Self {
            amount: shown_as("\"Bs\" #,##0.00"),
            count: shown_as("#,##0"),
            share: at_left(&share()),
            order_number: at_left("0"),
            after_amount: Format::new().set_indent(1),
            dates: Dates { day: at_left("dd/mm/yyyy"), time: at_left("hh:mm"), moment: at_left("dd/mm/yyyy hh:mm") },
            headings: Headings::new(),
        }
    }
}

impl Headings {
    fn new() -> Self {
        let of_size = |size: u8| Format::new().set_bold().set_font_size(size);
        let texts = Format::new().set_bold().set_border_bottom(FormatBorder::Thin);
        let numbers = texts.clone().set_align(FormatAlign::Right);
        Self { sheet: of_size(TITLE_SIZE), block: of_size(BLOCK_TITLE_SIZE), texts, numbers }
    }
}

fn shown_as(number: &str) -> Format {
    Format::new().set_num_format(number)
}

/// A share under 1 % says so, as in *Ventas*, and is still a number.
fn share() -> String {
    format!("[=0]0\\ %;[<0.01]\"{}\";0\\ %", labels::UNDER_ONE_PERCENT)
}

/// Like the texts it is among.
fn at_left(number: &str) -> Format {
    shown_as(number).set_align(FormatAlign::Left)
}

/// Only for a cell: nothing is added up with decimals.
pub(super) fn bolivianos(centavos: i64) -> f64 {
    centavos as f64 / CENTAVOS_IN_BOLIVIANO
}
