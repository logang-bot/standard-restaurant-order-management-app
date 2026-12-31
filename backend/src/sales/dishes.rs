//! Which dishes were sold, and of which categories. Both with the name and the
//! category that the menu gives them now, and with the price that each order
//! kept.

use std::cmp::Reverse;
use std::collections::BTreeMap;

use rusqlite::{Connection, Row};
use serde::Serialize;

use super::period::Period;
use super::totals::SOLD;

const DISHES: &str = "
    SELECT i.id, i.name, c.id, c.name, c.color,
           sum(l.quantity) AS quantity, sum(l.quantity * l.unit_price_centavos) AS total
    FROM orders o
    JOIN order_lines l ON l.order_id = o.id AND l.version = o.version
    JOIN menu_items i ON i.id = l.item_id
    JOIN categories c ON c.id = i.category_id";

const BY_QUANTITY: &str = "GROUP BY i.id ORDER BY quantity DESC, total DESC, i.name_key, i.id";

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Dish {
    pub id: i64,
    pub name: String,
    pub category_id: i64,
    #[serde(flatten)]
    pub sold: Sold,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Category {
    pub id: i64,
    pub name: String,
    pub color: String,
    #[serde(flatten)]
    pub sold: Sold,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Sold {
    pub quantity: i64,
    pub total_centavos: i64,
}

/// The dishes, the largest quantity first, and the categories, the largest
/// amount first.
#[derive(Debug, Default, Serialize)]
pub struct Menu {
    pub dishes: Vec<Dish>,
    pub categories: Vec<Category>,
}

impl Menu {
    /// The categories are added up from the dishes, so both have one total.
    pub(super) fn sold_in(conn: &Connection, period: Period) -> rusqlite::Result<Self> {
        let rows = rows_of(conn, period)?;
        let mut categories = BTreeMap::new();
        for (_, category) in &rows {
            let known = categories.entry(category.id).or_insert(Category { sold: Sold::default(), ..category.clone() });
            known.sold = known.sold.plus(category.sold);
        }
        let mut categories: Vec<_> = categories.into_values().collect();
        categories.sort_by_key(|category| Reverse((category.sold.total_centavos, category.sold.quantity)));
        Ok(Self { dishes: rows.into_iter().map(|(dish, _)| dish).collect(), categories })
    }
}

impl Sold {
    fn plus(self, other: Self) -> Self {
        Self { quantity: self.quantity + other.quantity, total_centavos: self.total_centavos + other.total_centavos }
    }
}

/// Each dish, with its category as if it had only sold that dish.
fn rows_of(conn: &Connection, period: Period) -> rusqlite::Result<Vec<(Dish, Category)>> {
    let query = format!("{DISHES} WHERE {SOLD} {BY_QUANTITY}");
    conn.prepare(&query)?.query_map([period.from.to_string(), period.to.to_string()], read_row)?.collect()
}

fn read_row(row: &Row) -> rusqlite::Result<(Dish, Category)> {
    let sold = Sold { quantity: row.get(5)?, total_centavos: row.get(6)? };
    let category = Category { id: row.get(2)?, name: row.get(3)?, color: row.get(4)?, sold };
    Ok((Dish { id: row.get(0)?, name: row.get(1)?, category_id: category.id, sold }, category))
}
