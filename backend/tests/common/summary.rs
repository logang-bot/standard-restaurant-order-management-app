//! The sheet *Resumen* of an exported file, block by block.

use super::sales::Shop;
use super::xlsx::{Cell, ExcelFile, SUMMARY, text};

pub type Rows = Vec<Vec<Cell>>;

pub fn summary(shop: &Shop, from: &str, to: &str) -> Rows {
    ExcelFile::of(&shop.contents(from, to)).rows(SUMMARY)
}

pub fn is_empty(row: &[Cell]) -> bool {
    row.iter().all(|cell| *cell == Cell::Empty)
}

/// The headings and the rows of the block with that title, if it is there.
pub fn block(rows: &Rows, title: &str) -> Option<Rows> {
    let start = rows.iter().position(|row| row[0] == text(title) && is_empty(&row[1..]))?;
    Some(rows[start + 1..].iter().take_while(|row| !is_empty(row)).cloned().collect())
}

/// Its rows, without the headings.
pub fn rows_of(rows: &Rows, title: &str) -> Rows {
    block(rows, title).unwrap_or_else(|| panic!("no {title}")).split_off(1)
}

pub fn titles(rows: &Rows) -> Vec<&str> {
    const ALL: [&str; 7] = ["Por día", "Por mes", "Por hora", "Por categoría", "Servicio", "Productos", "Anulados"];
    ALL.into_iter().filter(|title| block(rows, title).is_some()).collect()
}
