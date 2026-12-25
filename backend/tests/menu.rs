//! menu-catalog spec: the rules, without HTTP.

mod common;

use backend::db::{self, MIGRATIONS};
use backend::menu::{
    self, COLORS, CategoryChanges, Item, ItemChanges, Menu, MenuError, NewCategory, NewItem,
};
use chrono::NaiveDate;
use common::SetTime;
use rusqlite::Connection;

type Result<T> = std::result::Result<T, MenuError>;

/// A menu in a real database file, at a time the test sets.
struct Fixture {
    tmp: tempfile::TempDir,
    conn: Option<Connection>,
    time: SetTime,
}

impl Fixture {
    fn new() -> Self {
        let tmp = tempfile::tempdir().unwrap();
        let conn = Some(db::open_and_migrate(tmp.path(), MIGRATIONS).unwrap());
        Self { tmp, conn, time: SetTime::new("2026-12-20T12:00:00") }
    }

    fn reopen(&mut self) {
        self.conn.take().unwrap().close().unwrap();
        self.conn = Some(db::open_and_migrate(self.tmp.path(), MIGRATIONS).unwrap());
    }

    fn today(&self) -> NaiveDate {
        self.time.clock().today()
    }

    fn menu(&self) -> Menu {
        menu::load(self.conn.as_ref().unwrap(), self.today()).unwrap()
    }

    /// Runs a change, and checks that a refusal leaves the tables as they were.
    fn write(&mut self, change: impl FnOnce(&Connection, NaiveDate) -> Result<i64>) -> Result<i64> {
        let today = self.today();
        let conn = self.conn.as_mut().unwrap();
        let before = dump(conn);
        match menu::write(conn, today, |tx| change(tx, today)) {
            Ok((id, menu)) => {
                assert_eq!(menu, self.menu(), "the returned menu is the saved one");
                Ok(id)
            }
            Err(err) => {
                assert_eq!(dump(conn), before, "a refusal changes nothing");
                Err(err)
            }
        }
    }

    fn try_category(&mut self, name: &str, color: &str) -> Result<i64> {
        let new = NewCategory { name: name.into(), color: color.into() };
        self.write(|tx, _| menu::create_category(tx, new))
    }

    fn category(&mut self, name: &str) -> i64 {
        self.try_category(name, "blue").unwrap()
    }

    fn change_category(&mut self, id: i64, changes: CategoryChanges) -> Result<i64> {
        self.write(|tx, _| menu::update_category(tx, id, changes))
    }

    fn category_active(&mut self, id: i64, active: bool) -> Result<i64> {
        self.change_category(id, CategoryChanges { active: Some(active), ..Default::default() })
    }

    fn try_item(&mut self, new: NewItem) -> Result<i64> {
        self.write(|tx, today| menu::create_item(tx, new, today))
    }

    fn item(&mut self, category: i64, name: &str) -> i64 {
        self.try_item(new_item(category, name)).unwrap()
    }

    fn change_item(&mut self, id: i64, changes: ItemChanges) -> Result<i64> {
        self.write(|tx, today| menu::update_item(tx, id, changes, today))
    }

    fn item_active(&mut self, id: i64, active: bool) -> Result<i64> {
        self.change_item(id, ItemChanges { active: Some(active), ..Default::default() })
    }

    fn sold_out(&mut self, id: i64, sold_out: bool) {
        self.change_item(id, ItemChanges { sold_out: Some(sold_out), ..Default::default() }).unwrap();
    }

    fn get(&self, id: i64) -> Item {
        self.menu().items.into_iter().find(|item| item.id == id).unwrap()
    }

    fn category_names(&self) -> Vec<String> {
        self.menu().categories.into_iter().map(|c| c.name).collect()
    }

    fn item_names(&self, category: i64) -> Vec<String> {
        let items = self.menu().items.into_iter();
        items.filter(|i| i.category_id == category).map(|i| i.name).collect()
    }
}

/// Every stored value of both tables.
fn dump(conn: &Connection) -> Vec<String> {
    let mut rows = Vec::new();
    for table in ["categories", "menu_items"] {
        let mut statement = conn.prepare(&format!("SELECT * FROM {table} ORDER BY id")).unwrap();
        let columns = statement.column_count();
        let mut found = statement.query([]).unwrap();
        while let Some(row) = found.next().unwrap() {
            let values: Vec<rusqlite::types::Value> = (0..columns).map(|i| row.get(i).unwrap()).collect();
            rows.push(format!("{table} {values:?}"));
        }
    }
    rows
}

fn new_item(category: i64, name: &str) -> NewItem {
    NewItem {
        name: name.into(),
        category_id: category,
        price_centavos: 1500,
        ..Default::default()
    }
}

fn renamed(name: &str) -> ItemChanges {
    ItemChanges { name: Some(name.into()), ..Default::default() }
}

fn moved_to(category: i64) -> ItemChanges {
    ItemChanges { category_id: Some(category), ..Default::default() }
}

macro_rules! assert_refused {
    ($result:expr, $error:pat) => {{
        let result = $result;
        assert!(matches!(result, Err($error)), "{result:?}");
    }};
}

// --- 3.1 categories ---

#[test]
fn a_new_category_is_last_and_visible() {
    let mut f = Fixture::new();
    for (name, color) in ["Salteñas", "  Platos "].into_iter().zip(COLORS) {
        f.try_category(name, color).unwrap();
    }
    assert_eq!(f.category_names(), ["Salteñas", "Platos"]);
    let last = f.menu().categories.pop().unwrap();
    assert!(last.active);
    assert_eq!(last.color, "red");
}

#[test]
fn invalid_category_details_are_refused() {
    let mut f = Fixture::new();
    for name in ["", "   ", &"ñ".repeat(41)] {
        assert_refused!(f.try_category(name, "blue"), MenuError::Invalid(_));
    }
    for color in ["", "teal", "Orange", "#e07a1f"] {
        assert_refused!(f.try_category("Sopas", color), MenuError::Invalid(_));
    }
    let id = f.category(&"ñ".repeat(40));
    let color = CategoryChanges { color: Some("teal".into()), ..Default::default() };
    assert_refused!(f.change_category(id, color), MenuError::Invalid(_));
    let name = CategoryChanges { name: Some(" ".into()), ..Default::default() };
    assert_refused!(f.change_category(id, name), MenuError::Invalid(_));
}

#[test]
fn every_colour_of_the_list_is_accepted() {
    let mut f = Fixture::new();
    for color in COLORS {
        f.try_category(color, color).unwrap();
    }
    assert_eq!(COLORS.len(), 8);
}

#[test]
fn a_visible_category_name_is_taken() {
    let mut f = Fixture::new();
    let saltenas = f.category("Salteñas");
    let soups = f.category("Sopas");
    assert_refused!(f.try_category(" SALTENAS ", "red"), MenuError::CategoryNameTaken);
    let rename = |name: &str| CategoryChanges { name: Some(name.into()), ..Default::default() };
    assert_refused!(f.change_category(soups, rename("saltenas")), MenuError::CategoryNameTaken);

    // A hidden category doesn't take its name, but can't come back while it's used.
    f.category_active(saltenas, false).unwrap();
    f.category("Salteñas");
    assert_refused!(f.category_active(saltenas, true), MenuError::CategoryNameTaken);
    assert!(!f.menu().categories[0].active);
    let both = CategoryChanges { name: Some("Empanadas".into()), active: Some(true), color: None };
    f.change_category(saltenas, both).unwrap();
}

#[test]
fn a_category_can_correct_its_own_case_and_accents() {
    let mut f = Fixture::new();
    let id = f.category("Sandwiches");
    let name = CategoryChanges { name: Some("SÁNDWICHES".into()), ..Default::default() };
    f.change_category(id, name).unwrap();
    assert_eq!(f.category_names(), ["SÁNDWICHES"]);
}

#[test]
fn a_category_with_visible_items_can_not_be_hidden() {
    let mut f = Fixture::new();
    let soups = f.category("Sopas");
    let chairo = f.item(soups, "Chairo");
    assert_refused!(f.category_active(soups, false), MenuError::CategoryHasVisibleItems);
    f.item_active(chairo, false).unwrap();
    let before = f.get(chairo);
    f.category_active(soups, false).unwrap();
    assert_eq!(f.get(chairo), before);

    let empty = f.category("Postres");
    f.category_active(empty, false).unwrap();
}

#[test]
fn unknown_ids_are_not_found() {
    let mut f = Fixture::new();
    let soups = f.category("Sopas");
    let chairo = f.item(soups, "Chairo");
    assert_refused!(f.category_active(99, false), MenuError::NotFound);
    assert_refused!(f.item_active(999, false), MenuError::NotFound);
    assert_refused!(f.try_item(new_item(99, "Flan")), MenuError::NotFound);
    assert_refused!(f.change_item(chairo, moved_to(99)), MenuError::NotFound);
    assert_refused!(f.write(|tx, _| menu::move_category(tx, 99, None)), MenuError::NotFound);
    assert_refused!(f.write(|tx, _| menu::move_item(tx, 999, None)), MenuError::NotFound);
}

// --- 3.2 items ---

#[test]
fn an_item_keeps_every_detail_without_surrounding_spaces() {
    let mut f = Fixture::new();
    let pastries = f.category("Salteñas");
    let id = f
        .try_item(NewItem {
            name: " Salteña de queso ".into(),
            category_id: pastries,
            price_centavos: 700,
            description: " Con ají. ".into(),
            short_name: " Salt. queso ".into(),
            popular: true,
            sold_out: true,
        })
        .unwrap();
    let expected = Item {
        id,
        category_id: pastries,
        name: "Salteña de queso".into(),
        price_centavos: 700,
        description: "Con ají.".into(),
        short_name: "Salt. queso".into(),
        popular: true,
        sold_out: true,
        active: true,
    };
    assert_eq!(f.get(id), expected);

    let plain = f.item(pastries, "Tucumana");
    let item = f.get(plain);
    assert_eq!((item.description.as_str(), item.short_name.as_str()), ("", ""));
    assert!(item.active && !item.popular && !item.sold_out);

    let changes = ItemChanges {
        description: Some("  ".into()),
        price_centavos: Some(750),
        ..Default::default()
    };
    f.change_item(id, changes).unwrap();
    assert_eq!(f.get(id), Item { description: String::new(), price_centavos: 750, ..expected });
}

#[test]
fn item_texts_have_limits() {
    let mut f = Fixture::new();
    let c = f.category("Platos");
    let with = |name: usize, description: usize, short: usize| NewItem {
        name: "ñ".repeat(name),
        description: "é".repeat(description),
        short_name: "á".repeat(short),
        ..new_item(c, "")
    };
    for new in [with(0, 0, 0), with(61, 0, 0), with(1, 301, 0), with(1, 0, 21)] {
        assert_refused!(f.try_item(new), MenuError::Invalid(_));
    }
    assert_refused!(f.try_item(new_item(c, "   ")), MenuError::Invalid(_));
    let id = f.try_item(with(60, 300, 20)).unwrap();
    assert_refused!(f.change_item(id, renamed(&"a".repeat(61))), MenuError::Invalid(_));
    assert_refused!(f.change_item(id, renamed(" ")), MenuError::Invalid(_));
}

#[test]
fn prices_have_limits() {
    let mut f = Fixture::new();
    let c = f.category("Platos");
    let id = f.item(c, "Silpancho");
    for price in [0, -1, 10_000_000] {
        let new = NewItem { price_centavos: price, ..new_item(c, "Otro") };
        assert_refused!(f.try_item(new), MenuError::Invalid(_));
        let changes = ItemChanges { price_centavos: Some(price), ..Default::default() };
        assert_refused!(f.change_item(id, changes), MenuError::Invalid(_));
    }
    for price in [1, 9_999_999] {
        let changes = ItemChanges { price_centavos: Some(price), ..Default::default() };
        f.change_item(id, changes).unwrap();
        assert_eq!(f.get(id).price_centavos, price);
    }
}

#[test]
fn a_visible_item_name_is_taken_in_its_category() {
    let mut f = Fixture::new();
    let plates = f.category("Platos");
    let sandwiches = f.category("Sándwiches");
    let coffee = f.item(plates, "Café");
    let special = f.item(plates, "Especial");
    let other_special = f.item(sandwiches, "Especial");

    assert_refused!(f.try_item(new_item(plates, " CAFE ")), MenuError::ItemNameTaken);
    assert_refused!(f.change_item(special, renamed("cafe")), MenuError::ItemNameTaken);
    assert_refused!(f.change_item(special, moved_to(sandwiches)), MenuError::ItemNameTaken);
    assert_eq!(f.get(special).category_id, plates);

    // Judged by where it ends up: moving and renaming at once is fine.
    let both = ItemChanges { name: Some("Lomito".into()), ..moved_to(sandwiches) };
    f.change_item(special, both).unwrap();
    f.change_item(other_special, moved_to(plates)).unwrap();

    // Hiding frees the name, until it is shown again.
    f.item_active(coffee, false).unwrap();
    f.item(plates, "Cafe");
    assert_refused!(f.item_active(coffee, true), MenuError::ItemNameTaken);
    assert!(!f.get(coffee).active);
}

#[test]
fn an_item_can_correct_its_own_case_and_accents() {
    let mut f = Fixture::new();
    let c = f.category("Bebidas");
    let id = f.item(c, "Cafe");
    f.change_item(id, renamed("Café")).unwrap();
    assert_eq!(f.get(id).name, "Café");
}

#[test]
fn nothing_is_visible_in_a_hidden_category() {
    let mut f = Fixture::new();
    let plates = f.category("Platos");
    let hidden = f.category("Desayunos");
    let visible_item = f.item(plates, "Silpancho");
    let hidden_item = f.item(plates, "Pique");
    f.item_active(hidden_item, false).unwrap();
    f.category_active(hidden, false).unwrap();

    assert_refused!(f.try_item(new_item(hidden, "Api")), MenuError::CategoryHidden);
    assert_refused!(f.change_item(visible_item, moved_to(hidden)), MenuError::CategoryHidden);
    f.change_item(hidden_item, moved_to(hidden)).unwrap();
    assert_refused!(f.item_active(hidden_item, true), MenuError::CategoryHidden);
    // Editing it while hidden is fine, and so is hiding it on the way in.
    f.change_item(hidden_item, renamed("Pique macho")).unwrap();
    let hide = ItemChanges { active: Some(false), ..moved_to(hidden) };
    f.change_item(visible_item, hide).unwrap();
}

#[test]
fn a_moved_item_goes_last() {
    let mut f = Fixture::new();
    let plates = f.category("Platos");
    let soups = f.category("Sopas");
    let first = f.item(plates, "A");
    f.item(plates, "B");
    f.item(plates, "C");
    f.item(soups, "X");
    f.item(soups, "Y");
    f.change_item(first, moved_to(soups)).unwrap();
    assert_eq!(f.item_names(soups), ["X", "Y", "A"]);
    assert_eq!(f.item_names(plates), ["B", "C"]);
    // Naming the category it is already in doesn't move it.
    let x = f.menu().items.iter().find(|i| i.name == "X").unwrap().id;
    f.change_item(x, moved_to(soups)).unwrap();
    assert_eq!(f.item_names(soups), ["X", "Y", "A"]);
}

#[test]
fn hiding_and_showing_keeps_popular_and_the_place() {
    let mut f = Fixture::new();
    let c = f.category("Platos");
    f.item(c, "A");
    let id = f.try_item(NewItem { popular: true, ..new_item(c, "B") }).unwrap();
    f.item(c, "C");
    let before = f.menu();
    f.item_active(id, false).unwrap();
    assert!(f.get(id).popular && !f.get(id).active);
    f.item_active(id, true).unwrap();
    assert_eq!(f.menu(), before);
}

// --- 3.3 sold out by business day ---

#[test]
fn sold_out_lasts_until_the_business_day_ends() {
    let mut f = Fixture::new();
    let c = f.category("Sopas");
    let id = f.item(c, "Chairo");
    f.time.set("2026-12-20T23:00:00");
    f.sold_out(id, true);
    f.time.set("2026-12-21T03:59:00");
    f.reopen();
    assert!(f.get(id).sold_out);
    f.time.set("2026-12-21T04:00:00");
    assert!(!f.get(id).sold_out);
}

#[test]
fn sold_out_after_midnight_ends_the_same_morning() {
    let mut f = Fixture::new();
    let c = f.category("Sopas");
    let id = f.item(c, "Chairo");
    f.time.set("2026-12-21T01:00:00");
    f.sold_out(id, true);
    assert!(f.get(id).sold_out);
    f.time.set("2026-12-21T04:00:00");
    assert!(!f.get(id).sold_out);
}

#[test]
fn sold_out_ends_while_the_app_is_closed() {
    let mut f = Fixture::new();
    let c = f.category("Sopas");
    let id = f.item(c, "Chairo");
    f.sold_out(id, true);
    f.time.set("2026-12-21T10:00:00");
    f.reopen();
    assert!(!f.get(id).sold_out);
}

#[test]
fn sold_out_can_be_cleared_the_same_day() {
    let mut f = Fixture::new();
    let c = f.category("Sopas");
    let id = f.item(c, "Chairo");
    f.sold_out(id, true);
    f.sold_out(id, false);
    assert!(!f.get(id).sold_out);
}

#[test]
fn editing_another_field_keeps_the_mark_only_on_its_day() {
    let mut f = Fixture::new();
    let c = f.category("Sopas");
    let id = f.item(c, "Chairo");
    f.sold_out(id, true);
    f.change_item(id, renamed("Chairo paceño")).unwrap();
    assert!(f.get(id).sold_out);
    f.time.set("2026-12-21T10:00:00");
    f.change_item(id, renamed("Chairo")).unwrap();
    assert!(!f.get(id).sold_out);
}

// --- 3.4 order ---

#[test]
fn categories_move_before_another_or_last() {
    let mut f = Fixture::new();
    let ids: Vec<i64> = ["A", "B", "C", "D"].map(|name| f.category(name)).into();
    let mut order = |id: i64, before: Option<i64>| {
        f.write(|tx, _| menu::move_category(tx, id, before)).unwrap();
        f.category_names().concat()
    };
    assert_eq!(order(ids[3], Some(ids[0])), "DABC");
    assert_eq!(order(ids[3], Some(ids[2])), "ABDC");
    assert_eq!(order(ids[0], None), "BDCA");
    assert_eq!(order(ids[1], Some(ids[1])), "BDCA", "before itself");
    assert_refused!(
        f.write(|tx, _| menu::move_category(tx, ids[0], Some(99))),
        MenuError::Invalid(_)
    );
    f.reopen();
    assert_eq!(f.category_names().concat(), "BDCA");
    f.category("E");
    assert_eq!(f.category_names().concat(), "BDCAE");
}

#[test]
fn items_follow_the_order_of_their_categories() {
    let mut f = Fixture::new();
    let a = f.category("A");
    let b = f.category("B");
    f.item(b, "b1");
    f.item(a, "a1");
    let names = |f: &Fixture| f.menu().items.into_iter().map(|i| i.name).collect::<Vec<_>>();
    assert_eq!(names(&f), ["a1", "b1"]);
    f.write(|tx, _| menu::move_category(tx, b, Some(a))).unwrap();
    assert_eq!(names(&f), ["b1", "a1"]);
}

#[test]
fn items_move_within_their_category() {
    let mut f = Fixture::new();
    let c = f.category("Platos");
    let ids: Vec<i64> = ["A", "B", "C", "D"].map(|name| f.item(c, name)).into();
    f.item_active(ids[1], false).unwrap();
    let mut order = |id: i64, before: Option<i64>| {
        f.write(|tx, _| menu::move_item(tx, id, before)).unwrap();
        f.item_names(c).concat()
    };
    assert_eq!(order(ids[3], Some(ids[2])), "ABDC", "B is hidden and keeps its place");
    assert_eq!(order(ids[2], Some(ids[0])), "CABD");
    assert_eq!(order(ids[2], None), "ABDC");
    assert_eq!(order(ids[0], Some(ids[0])), "ABDC", "before itself");

    let other = f.category("Sopas");
    let elsewhere = f.item(other, "X");
    for before in [elsewhere, 999] {
        assert_refused!(
            f.write(|tx, _| menu::move_item(tx, ids[0], Some(before))),
            MenuError::Invalid(_)
        );
    }
    f.reopen();
    assert_eq!(f.item_names(c).concat(), "ABDC");
}
