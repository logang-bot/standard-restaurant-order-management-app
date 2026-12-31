//! sales spec: the cancelled orders, and that every part adds up to the total.

mod common;

use backend::orders::Order;
use backend::sales::Report;
use backend::sales::dishes::Menu;
use backend::sales::totals::Amount;
use chrono::{Days, NaiveDate};
use common::sales::*;

const DAY: &str = "2026-12-20";
const NOON: &str = "2026-12-20T12:00:00";

fn reasons(report: &Report) -> Vec<(Option<&str>, i64)> {
    report.cancelled.reasons.iter().map(|reason| (reason.reason.as_deref(), reason.orders)).collect()
}

fn cancel_one(shop: &mut Shop, reason: &str) {
    let order = shop.sell(NOON, &[(API, 1)]);
    shop.cancel(&order, reason);
}

fn undo_one(shop: &mut Shop) {
    let order = shop.sell(NOON, &[(API, 1)]);
    shop.undo(&order);
}

#[test]
fn reasons_are_the_same_whatever_their_case_accents_and_spaces() {
    let mut shop = Shop::open();
    for reason in ["se acabo el aji", "El cliente se fue", "el  cliente se fue", "Se acabó el ají", "El cliente se FUE"] {
        cancel_one(&mut shop, reason);
    }
    undo_one(&mut shop);
    let report = shop.day(DAY);
    assert_eq!(report.cancelled.orders, 6);
    let expected = [(Some("El cliente se FUE"), 3), (Some("Se acabó el ají"), 2), (None, 1)];
    assert_eq!(reasons(&report), expected, "as the latest order says it");
}

/// *Motivo 1* three times, and so on up to *Motivo 10*, and one of each later one.
fn cancel_for_reasons(shop: &mut Shop, different: usize) {
    for n in 1..=different {
        for _ in 0..if n <= 10 { 3 } else { 1 } {
            cancel_one(shop, &format!("Motivo {n}"));
        }
    }
}

#[test]
fn only_ten_reasons_are_listed_and_the_rest_are_added_up() {
    for (different, orders, others) in [(10, 30, 0), (11, 31, 1), (12, 32, 2)] {
        let mut shop = Shop::open();
        cancel_for_reasons(&mut shop, different);
        let cancelled = shop.day(DAY).cancelled;
        assert_eq!((cancelled.orders, cancelled.others, cancelled.reasons.len()), (orders, others, 10));
        assert!(cancelled.reasons.iter().all(|reason| reason.orders == 3), "{different}");
    }
}

#[test]
fn a_period_can_have_no_cancelled_orders() {
    let mut shop = Shop::open();
    shop.sell(NOON, &[(API, 1)]);
    assert_eq!((shop.day(DAY).cancelled.orders, reasons(&shop.day(DAY))), (0, vec![]));
}

/// Orders of every kind, from 5 November to 9 January: for here and to take
/// away, at any hour, edited, cancelled and undone.
fn busy_shop() -> Shop {
    let mut shop = Shop::open();
    for n in 0..400 {
        let dishes = [(1 + n % 4, 1 + n % 3), (1 + (n + 1 + n % 3) % 4, 1 + n % 2)];
        let order = if n % 5 == 0 { shop.take_away(&time_of(n), &dishes) } else { shop.sell(&time_of(n), &dishes) };
        change_some(&mut shop, &order, n);
    }
    shop
}

fn time_of(n: i64) -> String {
    let day = NaiveDate::from_ymd_opt(2026, 11, 5).unwrap() + Days::new((n * 7 % 66).unsigned_abs());
    format!("{day}T{:02}:{:02}:00", (n * 5) % 24, (n * 17) % 60)
}

fn change_some(shop: &mut Shop, order: &Order, n: i64) {
    match n % 13 {
        3 => shop.edit(order, &[(PIQUE, 1 + n % 4)]),
        5 => shop.cancel(order, "El cliente se fue"),
        7 => shop.undo(order),
        _ => {}
    }
}

/// The amount and the orders of the days, straight from the orders.
fn in_the_database(shop: &Shop, from: &str, to: &str) -> (i64, i64) {
    let query = "SELECT coalesce(sum(total_centavos), 0), count(*) FROM orders
                 WHERE business_day >= ?1 AND business_day <= ?2 AND undone = 0 AND cancel_reason IS NULL";
    shop.conn.query_row(query, [from, to], |row| Ok((row.get(0)?, row.get(1)?))).unwrap()
}

fn sum(parts: impl IntoIterator<Item = Amount>) -> (i64, i64) {
    parts.into_iter().fold((0, 0), |sum, part| (sum.0 + part.total_centavos, sum.1 + part.orders))
}

/// Of the days or months, the hours and the services.
fn check_the_orders_of(report: &Report, whole: (i64, i64)) {
    let bars = report.timeline.iter().flat_map(|timeline| &timeline.bars).map(|bar| bar.amount);
    assert_eq!(sum(bars), if report.timeline.is_some() { whole } else { (0, 0) }, "days or months");
    assert_eq!(sum(report.totals.hours.iter().map(|hour| hour.amount)), whole, "hours");
    assert_eq!(sum([report.totals.services.dine_in, report.totals.services.takeaway]), whole, "services");
}

fn check_the_menu_of(report: &Report, total: i64) {
    let Menu { dishes, categories } = &report.menu;
    assert_eq!(dishes.iter().map(|dish| dish.sold.total_centavos).sum::<i64>(), total, "dishes");
    assert_eq!(categories.iter().map(|category| category.sold.total_centavos).sum::<i64>(), total, "categories");
}

/// A month, three months, two days and one.
const PERIODS: [(&str, &str); 4] =
    [("2026-12-01", "2026-12-31"), ("2026-11-01", "2027-01-31"), ("2026-12-15", "2026-12-16"), ("2026-12-24", "2026-12-24")];

#[test]
fn every_part_adds_up_to_the_total() {
    let shop = busy_shop();
    for (from, to) in PERIODS {
        let report = shop.report(from, to);
        let whole = sum([report.totals.sold]);
        assert_eq!(whole, in_the_database(&shop, from, to), "{from} to {to}");
        assert!(whole.1 > 0, "{from} to {to} has sales");
        check_the_orders_of(&report, whole);
        check_the_menu_of(&report, whole.0);
    }
}

#[test]
fn the_invented_orders_are_of_every_kind() {
    let shop = busy_shop();
    let count = |condition: &str| -> i64 {
        let query = format!("SELECT count(*) FROM orders WHERE {condition}");
        shop.conn.query_row(&query, [], |row| row.get(0)).unwrap()
    };
    for condition in ["version > 1", "undone = 1", "cancel_reason IS NOT NULL", "service = 'takeaway'", "date(created_at) > business_day"] {
        assert!(count(condition) > 20, "{condition}");
    }
}
