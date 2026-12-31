//! Reads an exported file back, as another program would.

use std::io::{Cursor, Read};

use backend::sales::export::Contents;
use backend::sales::export::workbook::render;
use calamine::{Data, ExcelDateTime, Reader, Xlsx, open_workbook_from_rs};
use chrono::{NaiveDate, NaiveDateTime, NaiveTime};
use zip::ZipArchive;

pub const SUMMARY: &str = "Resumen";
pub const ORDERS: &str = "Pedidos";

/// What a cell has, with its type.
#[derive(Debug, Clone, PartialEq)]
pub enum Cell {
    Empty,
    Text(String),
    Number(f64),
    Day(NaiveDate),
    Time(NaiveTime),
    Moment(NaiveDateTime),
}

pub fn text(text: &str) -> Cell {
    Cell::Text(text.into())
}

pub fn number(number: impl Into<f64>) -> Cell {
    Cell::Number(number.into())
}

pub fn day(day: &str) -> Cell {
    Cell::Day(day.parse().unwrap())
}

pub fn time(time: &str) -> Cell {
    Cell::Time(NaiveTime::parse_from_str(time, "%H:%M").unwrap())
}

pub struct ExcelFile(Vec<u8>);

impl ExcelFile {
    pub fn of(contents: &Contents) -> Self {
        Self(render(contents).unwrap())
    }

    pub fn new(bytes: Vec<u8>) -> Self {
        Self(bytes)
    }

    pub fn sheets(&self) -> Vec<String> {
        self.open().sheet_names().to_vec()
    }

    /// From the first cell of the sheet on, whatever is empty.
    pub fn rows(&self, sheet: &str) -> Vec<Vec<Cell>> {
        let used = self.open().worksheet_range(sheet).unwrap();
        let Some((last_row, last_column)) = used.end() else { return Vec::new() };
        let cells = |row| (0..=last_column).map(|column| cell_of(used.get_value((row, column)))).collect();
        (0..=last_row).map(|row| cells(row)).collect()
    }

    /// The text of each part inside the file, by its name.
    pub fn parts(&self) -> Vec<(String, String)> {
        let mut archive = ZipArchive::new(Cursor::new(&self.0)).unwrap();
        (0..archive.len())
            .map(|n| {
                let mut part = archive.by_index(n).unwrap();
                let mut text = String::new();
                part.read_to_string(&mut text).unwrap();
                (part.name().unwrap().into_owned(), text)
            })
            .collect()
    }

    pub fn part(&self, name: &str) -> String {
        self.parts().into_iter().find(|(known, _)| known == name).unwrap().1
    }

    /// How a cell such as `F2` of sheet number `sheet` is shown.
    pub fn format_of(&self, sheet: usize, cell: &str) -> String {
        let sheet = self.part(&format!("xl/worksheets/sheet{sheet}.xml"));
        let styles = self.part("xl/styles.xml");
        let style: usize = attribute(&sheet, &format!("<c r=\"{cell}\""), "s").parse().unwrap();
        let used = styles.split_once("<cellXfs").unwrap().1.split("<xf ").nth(style + 1).unwrap();
        let id = attribute(used, "", "numFmtId");
        attribute(&styles, &format!("<numFmt numFmtId=\"{id}\""), "formatCode").replace("&quot;", "\"").replace("&lt;", "<")
    }

    fn open(&self) -> Xlsx<Cursor<&[u8]>> {
        open_workbook_from_rs(Cursor::new(self.0.as_slice())).unwrap()
    }
}

/// The value of an attribute, in the first element that begins like that.
fn attribute(xml: &str, element: &str, name: &str) -> String {
    let rest = xml.split_once(element).unwrap_or_else(|| panic!("no {element}")).1;
    let value = rest.split_once(&format!("{name}=\"")).unwrap().1;
    value.split_once('"').unwrap().0.to_owned()
}

fn cell_of(data: Option<&Data>) -> Cell {
    match data {
        None | Some(Data::Empty) => Cell::Empty,
        Some(Data::String(text)) => Cell::Text(text.clone()),
        Some(Data::Float(number)) => Cell::Number(*number),
        Some(Data::Int(number)) => Cell::Number(*number as f64),
        Some(Data::DateTime(moment)) => moment_of(*moment),
        Some(other) => panic!("no cell has {other:?}"),
    }
}

fn moment_of(moment: ExcelDateTime) -> Cell {
    let at = moment.as_datetime().unwrap();
    match moment.as_f64() {
        serial if serial < 1.0 => Cell::Time(at.time()),
        serial if serial.fract() == 0.0 => Cell::Day(at.date()),
        _ => Cell::Moment(at),
    }
}
