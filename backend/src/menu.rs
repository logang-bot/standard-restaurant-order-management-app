//! The menu: categories, items, and every rule that keeps them consistent.
//!
//! An update applies the given changes and judges the *result* as a whole, so
//! moving, renaming and showing an item in one save depends only on where it
//! ends up. Run changes through [`write`], which makes them all-or-nothing.

use chrono::NaiveDate;
use rusqlite::{Connection, OptionalExtension, Row, TransactionBehavior, params};
use serde::{Deserialize, Serialize};

use crate::text::name_key;

/// Published after every saved change to the menu.
pub const MENU_CHANGED: &str = "menu.changed";

/// The colours a category can have. The values live in src/index.css.
pub const COLORS: &[&str] = &["orange", "red", "mustard", "brown", "blue", "purple", "green", "pink"];

pub const MAX_PRICE_CENTAVOS: i64 = 9_999_999;
const MAX_CATEGORY_NAME: usize = 40;
const MAX_ITEM_NAME: usize = 60;
const MAX_DESCRIPTION: usize = 300;
const MAX_SHORT_NAME: usize = 20;

#[derive(Debug, thiserror::Error)]
pub enum MenuError {
    #[error("{0}")]
    Invalid(String),
    #[error("another visible category has that name")]
    CategoryNameTaken,
    #[error("another visible item of the category has that name")]
    ItemNameTaken,
    #[error("the category has visible items")]
    CategoryHasVisibleItems,
    #[error("the category is hidden")]
    CategoryHidden,
    #[error("no such category or item")]
    NotFound,
    #[error("menu query failed: {0}")]
    Db(#[from] rusqlite::Error),
}

type Result<T> = std::result::Result<T, MenuError>;

/// The whole menu in display order, hidden entries included.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Menu {
    pub business_day: NaiveDate,
    pub categories: Vec<Category>,
    pub items: Vec<Item>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Category {
    pub id: i64,
    pub name: String,
    pub color: String,
    pub active: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Item {
    pub id: i64,
    pub category_id: i64,
    pub name: String,
    pub price_centavos: i64,
    pub description: String,
    pub short_name: String,
    pub popular: bool,
    /// Sold out on the menu's business day.
    pub sold_out: bool,
    pub active: bool,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct NewCategory {
    pub name: String,
    pub color: String,
}

/// What to change in a category; `None` leaves it as it is.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CategoryChanges {
    pub name: Option<String>,
    pub color: Option<String>,
    pub active: Option<bool>,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct NewItem {
    pub name: String,
    pub category_id: i64,
    pub price_centavos: i64,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub short_name: String,
    #[serde(default)]
    pub popular: bool,
    #[serde(default)]
    pub sold_out: bool,
}

/// What to change in an item; `None` leaves it as it is.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ItemChanges {
    pub name: Option<String>,
    pub category_id: Option<i64>,
    pub price_centavos: Option<i64>,
    pub description: Option<String>,
    pub short_name: Option<String>,
    pub popular: Option<bool>,
    pub sold_out: Option<bool>,
    pub active: Option<bool>,
}

/// Runs one change in a transaction. Returns the ID it gives and the menu
/// after it; a refusal changes nothing.
pub fn write(
    conn: &mut Connection,
    today: NaiveDate,
    change: impl FnOnce(&Connection) -> Result<i64>,
) -> Result<(i64, Menu)> {
    // Rolled back when dropped by an early return.
    let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let id = change(&tx)?;
    let menu = load(&tx, today)?;
    tx.commit()?;
    Ok((id, menu))
}

pub fn load(conn: &Connection, today: NaiveDate) -> rusqlite::Result<Menu> {
    let categories = conn
        .prepare("SELECT id, name, color, active FROM categories ORDER BY sort_order, id")?
        .query_map([], read_category)?
        .collect::<rusqlite::Result<_>>()?;
    let items = conn
        .prepare(
            "SELECT i.id, i.category_id, i.name, i.price_centavos, i.description, i.short_name,
                    i.popular, i.sold_out_on IS ?1, i.active
             FROM menu_items i JOIN categories c ON c.id = i.category_id
             ORDER BY c.sort_order, c.id, i.sort_order, i.id",
        )?
        .query_map([today.to_string()], read_item)?
        .collect::<rusqlite::Result<_>>()?;
    Ok(Menu { business_day: today, categories, items })
}

fn read_category(row: &Row) -> rusqlite::Result<Category> {
    Ok(Category {
        id: row.get(0)?,
        name: row.get(1)?,
        color: row.get(2)?,
        active: row.get(3)?,
    })
}

fn read_item(row: &Row) -> rusqlite::Result<Item> {
    Ok(Item {
        id: row.get(0)?,
        category_id: row.get(1)?,
        name: row.get(2)?,
        price_centavos: row.get(3)?,
        description: row.get(4)?,
        short_name: row.get(5)?,
        popular: row.get(6)?,
        sold_out: row.get(7)?,
        active: row.get(8)?,
    })
}

pub fn create_category(conn: &Connection, new: NewCategory) -> Result<i64> {
    let category = Category {
        id: 0,
        name: valid_name(&new.name, MAX_CATEGORY_NAME)?,
        color: new.color,
        active: true,
    };
    check_category(conn, &category)?;
    conn.execute(
        "INSERT INTO categories (name, name_key, color, sort_order)
         VALUES (?1, ?2, ?3, (SELECT coalesce(max(sort_order), -1) + 1 FROM categories))",
        params![category.name, name_key(&category.name), category.color],
    )?;
    Ok(conn.last_insert_rowid())
}

pub fn update_category(conn: &Connection, id: i64, changes: CategoryChanges) -> Result<i64> {
    let mut category = find_category(conn, id)?;
    if let Some(name) = changes.name {
        category.name = valid_name(&name, MAX_CATEGORY_NAME)?;
    }
    if let Some(color) = changes.color {
        category.color = color;
    }
    if let Some(active) = changes.active {
        category.active = active;
    }
    check_category(conn, &category)?;
    conn.execute(
        "UPDATE categories SET name = ?2, name_key = ?3, color = ?4, active = ?5 WHERE id = ?1",
        params![id, category.name, name_key(&category.name), category.color, category.active],
    )?;
    Ok(id)
}

/// Checks a category as it would be saved. A new one has ID 0.
fn check_category(conn: &Connection, category: &Category) -> Result<()> {
    if !COLORS.contains(&category.color.as_str()) {
        return Err(MenuError::Invalid(format!("color must be one of {}", COLORS.join(", "))));
    }
    if category.active {
        let taken = conn.query_row(
            "SELECT EXISTS (SELECT 1 FROM categories WHERE active = 1 AND name_key = ?1 AND id <> ?2)",
            params![name_key(&category.name), category.id],
            |row| row.get(0),
        )?;
        if taken {
            return Err(MenuError::CategoryNameTaken);
        }
    } else {
        let has_visible_items = conn.query_row(
            "SELECT EXISTS (SELECT 1 FROM menu_items WHERE active = 1 AND category_id = ?1)",
            [category.id],
            |row| row.get(0),
        )?;
        if has_visible_items {
            return Err(MenuError::CategoryHasVisibleItems);
        }
    }
    Ok(())
}

pub fn create_item(conn: &Connection, new: NewItem, today: NaiveDate) -> Result<i64> {
    let item = Item {
        id: 0,
        category_id: new.category_id,
        name: valid_name(&new.name, MAX_ITEM_NAME)?,
        price_centavos: new.price_centavos,
        description: valid_text("description", &new.description, MAX_DESCRIPTION)?,
        short_name: valid_text("shortName", &new.short_name, MAX_SHORT_NAME)?,
        popular: new.popular,
        sold_out: new.sold_out,
        active: true,
    };
    check_item(conn, &item)?;
    conn.execute(
        "INSERT INTO menu_items (category_id, name, name_key, price_centavos, description,
                                 short_name, popular, sold_out_on, sort_order)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        params![
            item.category_id,
            item.name,
            name_key(&item.name),
            item.price_centavos,
            item.description,
            item.short_name,
            item.popular,
            item.sold_out.then(|| today.to_string()),
            last_place(conn, item.category_id)?,
        ],
    )?;
    Ok(conn.last_insert_rowid())
}

pub fn update_item(conn: &Connection, id: i64, changes: ItemChanges, today: NaiveDate) -> Result<i64> {
    let mut item = find_item(conn, id, today)?;
    let old_category = item.category_id;
    if let Some(name) = changes.name {
        item.name = valid_name(&name, MAX_ITEM_NAME)?;
    }
    if let Some(category_id) = changes.category_id {
        item.category_id = category_id;
    }
    if let Some(price) = changes.price_centavos {
        item.price_centavos = price;
    }
    if let Some(description) = changes.description {
        item.description = valid_text("description", &description, MAX_DESCRIPTION)?;
    }
    if let Some(short_name) = changes.short_name {
        item.short_name = valid_text("shortName", &short_name, MAX_SHORT_NAME)?;
    }
    if let Some(popular) = changes.popular {
        item.popular = popular;
    }
    if let Some(sold_out) = changes.sold_out {
        item.sold_out = sold_out;
    }
    if let Some(active) = changes.active {
        item.active = active;
    }
    check_item(conn, &item)?;
    // Last in its new category; otherwise where it was.
    let place = if item.category_id == old_category {
        None
    } else {
        Some(last_place(conn, item.category_id)?)
    };
    conn.execute(
        "UPDATE menu_items
         SET name = ?2, name_key = ?3, price_centavos = ?4, description = ?5, short_name = ?6,
             popular = ?7, sold_out_on = ?8, active = ?9, category_id = ?10,
             sort_order = coalesce(?11, sort_order)
         WHERE id = ?1",
        params![
            id,
            item.name,
            name_key(&item.name),
            item.price_centavos,
            item.description,
            item.short_name,
            item.popular,
            item.sold_out.then(|| today.to_string()),
            item.active,
            item.category_id,
            place,
        ],
    )?;
    Ok(id)
}

/// Checks an item as it would be saved. A new one has ID 0.
fn check_item(conn: &Connection, item: &Item) -> Result<()> {
    if !(1..=MAX_PRICE_CENTAVOS).contains(&item.price_centavos) {
        return Err(MenuError::Invalid(format!(
            "priceCentavos must be from 1 to {MAX_PRICE_CENTAVOS}"
        )));
    }
    let category = find_category(conn, item.category_id)?;
    if !item.active {
        return Ok(());
    }
    if !category.active {
        return Err(MenuError::CategoryHidden);
    }
    let taken = conn.query_row(
        "SELECT EXISTS (SELECT 1 FROM menu_items
                        WHERE active = 1 AND category_id = ?1 AND name_key = ?2 AND id <> ?3)",
        params![item.category_id, name_key(&item.name), item.id],
        |row| row.get(0),
    )?;
    if taken { Err(MenuError::ItemNameTaken) } else { Ok(()) }
}

/// Puts a category just before `before`, or last.
pub fn move_category(conn: &Connection, id: i64, before: Option<i64>) -> Result<i64> {
    find_category(conn, id)?;
    let ids = ids(conn, "SELECT id FROM categories ORDER BY sort_order, id", [])?;
    for (place, id) in moved(ids, id, before)?.into_iter().enumerate() {
        conn.execute("UPDATE categories SET sort_order = ?2 WHERE id = ?1", params![id, place as i64])?;
    }
    Ok(id)
}

/// Puts an item just before `before`, an item of the same category, or last.
pub fn move_item(conn: &Connection, id: i64, before: Option<i64>) -> Result<i64> {
    let category: i64 = conn
        .query_row("SELECT category_id FROM menu_items WHERE id = ?1", [id], |row| row.get(0))
        .optional()?
        .ok_or(MenuError::NotFound)?;
    let ids = ids(
        conn,
        "SELECT id FROM menu_items WHERE category_id = ?1 ORDER BY sort_order, id",
        [category],
    )?;
    for (place, id) in moved(ids, id, before)?.into_iter().enumerate() {
        conn.execute("UPDATE menu_items SET sort_order = ?2 WHERE id = ?1", params![id, place as i64])?;
    }
    Ok(id)
}

fn ids(conn: &Connection, sql: &str, params: impl rusqlite::Params) -> rusqlite::Result<Vec<i64>> {
    conn.prepare(sql)?.query_map(params, |row| row.get(0))?.collect()
}

/// `ids` with `id` just before `before`, or last.
fn moved(mut ids: Vec<i64>, id: i64, before: Option<i64>) -> Result<Vec<i64>> {
    if before == Some(id) {
        return Ok(ids);
    }
    ids.retain(|other| *other != id);
    let place = match before {
        None => ids.len(),
        Some(before) => ids
            .iter()
            .position(|other| *other == before)
            .ok_or_else(|| MenuError::Invalid("beforeId is not in the same list".into()))?,
    };
    ids.insert(place, id);
    Ok(ids)
}

fn find_category(conn: &Connection, id: i64) -> Result<Category> {
    conn.query_row(
        "SELECT id, name, color, active FROM categories WHERE id = ?1",
        [id],
        read_category,
    )
    .optional()?
    .ok_or(MenuError::NotFound)
}

fn find_item(conn: &Connection, id: i64, today: NaiveDate) -> Result<Item> {
    conn.query_row(
        "SELECT id, category_id, name, price_centavos, description, short_name,
                popular, sold_out_on IS ?2, active
         FROM menu_items WHERE id = ?1",
        params![id, today.to_string()],
        read_item,
    )
    .optional()?
    .ok_or(MenuError::NotFound)
}

fn last_place(conn: &Connection, category_id: i64) -> rusqlite::Result<i64> {
    conn.query_row(
        "SELECT coalesce(max(sort_order), -1) + 1 FROM menu_items WHERE category_id = ?1",
        [category_id],
        |row| row.get(0),
    )
}

fn valid_name(name: &str, max: usize) -> Result<String> {
    let name = valid_text("name", name, max)?;
    if name.is_empty() {
        return Err(MenuError::Invalid("name is required".into()));
    }
    Ok(name)
}

/// The text without surrounding spaces, if it isn't too long.
fn valid_text(field: &str, text: &str, max: usize) -> Result<String> {
    let text = text.trim();
    if text.chars().count() > max {
        return Err(MenuError::Invalid(format!("{field} must have at most {max} characters")));
    }
    Ok(text.to_owned())
}
