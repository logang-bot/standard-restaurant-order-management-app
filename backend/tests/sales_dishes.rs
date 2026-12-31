//! sales spec: the dishes and the categories.

mod common;

use backend::menu::ItemChanges;
use backend::sales::Report;
use common::sales::*;

const DAY: &str = "2026-12-20";
const NOON: &str = "2026-12-20T12:00:00";

/// The name, the quantity and the amount of each dish.
fn dishes(report: &Report) -> Vec<(&str, i64, i64)> {
    report.menu.dishes.iter().map(|dish| (dish.name.as_str(), dish.sold.quantity, dish.sold.total_centavos)).collect()
}

fn categories(report: &Report) -> Vec<(&str, i64, i64)> {
    let categories = report.menu.categories.iter();
    categories.map(|category| (category.name.as_str(), category.sold.quantity, category.sold.total_centavos)).collect()
}

fn renamed(name: &str) -> ItemChanges {
    ItemChanges { name: Some(name.into()), ..Default::default() }
}

fn hidden() -> ItemChanges {
    ItemChanges { active: Some(false), ..Default::default() }
}

fn hide_category(shop: &Shop, id: i64) {
    shop.conn.execute("UPDATE categories SET active = 0 WHERE id = ?1", [id]).unwrap();
}

#[test]
fn an_edited_order_counts_as_it_is_now() {
    let mut shop = Shop::open();
    let order = shop.sell(NOON, &[(SILPANCHO, 2), (API, 1)]);
    shop.edit(&order, &[(SILPANCHO, 1)]);
    assert_eq!(dishes(&shop.day(DAY)), [("Silpancho", 1, 3500)]);
    assert_eq!(shop.day(DAY).totals.sold.total_centavos, 3500);
}

#[test]
fn each_order_keeps_the_price_it_had() {
    let mut shop = Shop::open();
    shop.sell(NOON, &[(SILPANCHO, 2)]);
    shop.change(SILPANCHO, ItemChanges { price_centavos: Some(4000), ..Default::default() });
    shop.sell(NOON, &[(SILPANCHO, 1)]);
    assert_eq!(dishes(&shop.day(DAY)), [("Silpancho", 3, 11_000)]);
}

#[test]
fn a_cancelled_order_sold_no_dish() {
    let mut shop = Shop::open();
    shop.sell(NOON, &[(API, 1)]);
    let order = shop.sell(NOON, &[(SILPANCHO, 2)]);
    shop.cancel(&order, "El cliente se fue");
    assert_eq!(dishes(&shop.day(DAY)), [("Api", 1, 500)]);
}

#[test]
fn a_dish_has_the_name_and_the_category_of_now() {
    let mut shop = Shop::open();
    shop.sell(NOON, &[(API, 3)]);
    assert_eq!(categories(&shop.day(DAY)), [("Postres", 3, 1500)]);

    shop.change(API, ItemChanges { category_id: Some(BEBIDAS), ..renamed("Api morado") });
    shop.sell(NOON, &[(API, 2), (JUGO, 1)]);
    let after = shop.day(DAY);
    assert_eq!(dishes(&after), [("Api morado", 5, 2500), ("Jugo", 1, 1000)]);
    assert_eq!(categories(&after), [("Bebidas", 6, 3500)]);
    assert_eq!(after.menu.dishes[0].category_id, BEBIDAS);
}

#[test]
fn a_hidden_dish_keeps_its_sales() {
    let mut shop = Shop::open();
    shop.sell(NOON, &[(API, 3)]);
    shop.change(API, hidden());
    assert_eq!(dishes(&shop.day(DAY)), [("Api", 3, 1500)]);
}

#[test]
fn a_hidden_category_keeps_its_sales() {
    let mut shop = Shop::open();
    shop.sell(NOON, &[(JUGO, 2)]);
    shop.change(JUGO, hidden());
    hide_category(&shop, BEBIDAS);
    let report = shop.day(DAY);
    assert_eq!(categories(&report), [("Bebidas", 2, 2000)]);
    assert_eq!((report.menu.categories[0].id, report.menu.categories[0].color.as_str()), (BEBIDAS, "blue"));
}

#[test]
fn two_dishes_with_one_name_are_two() {
    let mut shop = Shop::open();
    shop.sell(NOON, &[(JUGO, 2)]);
    shop.change(JUGO, hidden());
    shop.change(API, renamed("Jugo"));
    shop.sell(NOON, &[(API, 1)]);
    let report = shop.day(DAY);
    assert_eq!(dishes(&report), [("Jugo", 2, 2000), ("Jugo", 1, 500)]);
    assert_eq!(report.menu.dishes.iter().map(|dish| dish.category_id).collect::<Vec<_>>(), [BEBIDAS, POSTRES]);
}

#[test]
fn dishes_go_by_quantity_and_categories_by_amount() {
    let mut shop = Shop::open();
    shop.sell(NOON, &[(API, 20), (PIQUE, 5), (JUGO, 5)]);
    let report = shop.day(DAY);
    assert_eq!(dishes(&report), [("Api", 20, 10_000), ("Pique macho", 5, 40_000), ("Jugo", 5, 5000)]);
    assert_eq!(categories(&report), [("Platos", 5, 40_000), ("Postres", 20, 10_000), ("Bebidas", 5, 5000)]);
}
