//! sales spec: which orders were cancelled, a page at a time.

mod common;

use backend::orders::Order;
use backend::sales::cancelled_orders::{CancelledOrder, Page};
use backend::sales::period::Period;
use common::sales::*;

const DAY: &str = "2026-12-20";
const NOON: &str = "2026-12-20T12:00:00";

fn page(shop: &Shop, (from, to): (&str, &str), before: Option<i64>) -> Page {
    let period = Period { from: from.parse().unwrap(), to: to.parse().unwrap() };
    Page::before(&shop.conn, period, before).unwrap()
}

fn of_the_day(shop: &Shop, before: Option<i64>) -> Page {
    page(shop, (DAY, DAY), before)
}

fn ids(page: &Page) -> Vec<i64> {
    page.orders.iter().map(|order| order.id).collect()
}

fn cancel_one(shop: &mut Shop, at: &str) -> Order {
    let order = shop.sell(at, &[(API, 1)]);
    shop.cancel(&order, "El cliente se fue");
    order
}

/// What the list says of the second order of the day.
fn by_luis(order: Order, reason: &str) -> CancelledOrder {
    CancelledOrder {
        id: order.id,
        business_day: DAY.parse().unwrap(),
        number: 2,
        customer_name: order.customer_name,
        reason: Some(reason.into()),
        cancelled_by: "Luis".into(),
    }
}

#[test]
fn each_one_says_which_it_was_and_who_cancelled_it() {
    let mut shop = Shop::open();
    shop.sell(NOON, &[(API, 1)]);
    let order = shop.sell(NOON, &[(API, 1)]);
    shop.cancel_as(LUIS, &order, "Se acabó  el ají");
    let page = of_the_day(&shop, None);
    assert_eq!((page.orders, page.more), (vec![by_luis(order, "Se acabó  el ají")], false));
}

#[test]
fn an_order_that_was_undone_has_no_reason() {
    let mut shop = Shop::open();
    let order = shop.sell(NOON, &[(API, 1)]);
    shop.undo(&order);
    let undone = &of_the_day(&shop, None).orders[0];
    assert_eq!((undone.reason.as_deref(), undone.cancelled_by.as_str()), (None, "Ana"));
}

#[test]
fn only_those_of_the_days_the_newest_first() {
    let mut shop = Shop::open();
    let days = ["2026-12-18", "2026-12-19", "2026-12-20", "2026-12-21"];
    let orders = days.map(|day| cancel_one(&mut shop, &format!("{day}T12:00:00")).id);
    let of_two_days = page(&shop, ("2026-12-19", "2026-12-20"), None);
    assert_eq!(ids(&of_two_days), [orders[2], orders[1]]);
    assert!(page(&shop, ("2026-12-01", "2026-12-10"), None).orders.is_empty());
}

#[test]
fn a_page_has_fifty() {
    let mut shop = Shop::open();
    (0..50).for_each(|_| drop(cancel_one(&mut shop, NOON)));
    let only_page = of_the_day(&shop, None);
    assert_eq!((only_page.orders.len(), only_page.more), (50, false));

    cancel_one(&mut shop, NOON);
    let first = of_the_day(&shop, None);
    assert_eq!((first.orders.len(), first.more), (50, true));
    let last = of_the_day(&shop, ids(&first).pop());
    assert_eq!((ids(&last), last.more), (vec![1], false));
}

#[test]
fn one_that_is_cancelled_meanwhile_moves_no_other() {
    let mut shop = Shop::open();
    (0..60).for_each(|_| drop(cancel_one(&mut shop, NOON)));
    let first = of_the_day(&shop, None);
    cancel_one(&mut shop, NOON);
    let next = of_the_day(&shop, ids(&first).pop());
    let read = [ids(&first), ids(&next)].concat();
    assert_eq!(read, (1..=60).rev().collect::<Vec<_>>());
}
