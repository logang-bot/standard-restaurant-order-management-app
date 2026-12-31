//! sales spec: the orders that an exported file has, before they are written.

mod common;

use backend::orders::{Order, Service, Status};
use backend::sales::export::Contents;
use backend::sales::export::orders::OrderRow;
use backend::settings::{self, RestaurantName};
use chrono::Local;
use common::sales::*;

const DAY: &str = "2026-12-20";
const NOON: &str = "2026-12-20T12:00:00";

/// The rows of the day.
fn rows(shop: &Shop) -> Vec<OrderRow> {
    shop.contents(DAY, DAY).orders
}

/// The day, the number and the local time of each row, in order.
fn places(contents: &Contents) -> Vec<(String, i64, String)> {
    let place = |row: &OrderRow| {
        let time = row.registered_at.with_timezone(&Local).format("%H:%M").to_string();
        (row.business_day.to_string(), row.number, time)
    };
    contents.orders.iter().map(place).collect()
}

fn place(day: &str, number: i64, time: &str) -> (String, i64, String) {
    (day.into(), number, time.into())
}

const STATUSES: [Status; 4] = [Status::New, Status::Preparing, Status::Ready, Status::Delivered];

/// The row of a *Silpancho* to take away, the first order of the day.
fn silpancho(order: Order) -> OrderRow {
    OrderRow {
        business_day: DAY.parse().unwrap(),
        number: 1,
        registered_at: order.created_at,
        service: Service::Takeaway,
        status: Status::New,
        total_centavos: Some(3500),
        registered_by: "Ana".into(),
        reason: None,
    }
}

#[test]
fn a_row_says_everything_about_its_order_but_the_customer_and_the_dishes() {
    let mut shop = Shop::open();
    let order = shop.take_away(NOON, &[(SILPANCHO, 1)]);
    assert_eq!(rows(&shop), [silpancho(order)]);
}

#[test]
fn an_order_of_each_status_has_its_total() {
    let mut shop = Shop::open();
    for moves in 0..STATUSES.len() {
        let order = shop.sell(NOON, &[(API, moves as i64 + 1)]);
        STATUSES[1..=moves].iter().for_each(|status| shop.move_to(&order, *status));
    }
    let found: Vec<_> = rows(&shop).iter().map(|row| (row.status, row.total_centavos)).collect();
    let expected: Vec<_> = STATUSES.into_iter().zip([500, 1000, 1500, 2000].map(Some)).collect();
    assert_eq!(found, expected);
}

#[test]
fn a_cancelled_order_has_no_total_and_an_undone_one_no_reason_either() {
    let mut shop = Shop::open();
    let cancelled = shop.sell(NOON, &[(API, 6)]);
    shop.cancel(&cancelled, "El cliente se fue");
    let undone = shop.sell(NOON, &[(API, 2)]);
    shop.undo(&undone);
    let found: Vec<_> = rows(&shop).into_iter().map(|row| (row.status, row.total_centavos, row.reason)).collect();
    assert_eq!(found, [(Status::Cancelled, None, Some("El cliente se fue".into())), (Status::Cancelled, None, None)]);
}

#[test]
fn an_edited_order_has_one_row_with_what_it_has_now() {
    let mut shop = Shop::open();
    let order = shop.sell(NOON, &[(SILPANCHO, 2)]);
    shop.edit(&order, &[(SILPANCHO, 1)]);
    let found: Vec<_> = rows(&shop).iter().map(|row| (row.number, row.total_centavos)).collect();
    assert_eq!(found, [(1, Some(3500))]);
}

#[test]
fn a_business_day_ends_at_four() {
    let mut shop = Shop::open();
    for at in ["2026-12-20T03:59:00", "2026-12-20T04:00:00", "2026-12-21T03:59:00", "2026-12-21T04:00:00"] {
        shop.sell(at, &[(API, 1)]);
    }
    assert_eq!(places(&shop.contents(DAY, DAY)), [place(DAY, 1, "04:00"), place(DAY, 2, "03:59")]);
}

const OF_THREE_DAYS: [&str; 5] =
    ["2026-12-20T23:50:00", "2026-12-21T00:30:00", "2026-12-19T13:00:00", "2026-12-21T09:00:00", "2026-12-19T20:00:00"];

#[test]
fn the_rows_go_by_day_and_number_also_after_midnight() {
    let mut shop = Shop::open();
    for at in OF_THREE_DAYS {
        shop.sell(at, &[(API, 1)]);
    }
    let (first, last) = ("2026-12-19", "2026-12-21");
    let days = [place(first, 1, "13:00"), place(first, 2, "20:00"), place(DAY, 1, "23:50"), place(DAY, 2, "00:30")];
    let expected = [&days[..], &[place(last, 1, "09:00")]].concat();
    assert_eq!(places(&shop.contents("2026-12-19", "2026-12-21")), expected);
    assert_eq!(places(&shop.contents("2026-12-19", DAY)), expected[..4], "only those of the days");
}

#[test]
fn it_says_who_registered_an_order_that_someone_else_cancelled() {
    let mut shop = Shop::open();
    let order = shop.sell(NOON, &[(API, 1)]);
    shop.cancel_as(LUIS, &order, "Pedido repetido");
    assert_eq!(rows(&shop)[0].registered_by, "Ana");
}

#[test]
fn both_parts_are_of_the_same_orders_and_say_when_they_were_read() {
    let mut shop = Shop::open();
    shop.sell(NOON, &[(API, 1)]);
    shop.sell(NOON, &[(SILPANCHO, 2)]);
    shop.time.set("2026-12-21T09:15:00");
    let contents = shop.contents("2026-12-19", DAY);
    let total: i64 = contents.orders.iter().filter_map(|row| row.total_centavos).sum();
    assert_eq!((total, contents.report.totals.sold.total_centavos), (7500, 7500));
    assert_eq!((contents.report.period.from.to_string(), contents.report.period.to.to_string()), ("2026-12-19".into(), DAY.into()));
    assert_eq!(contents.made_at.with_timezone(&Local).naive_local().to_string(), "2026-12-21 09:15:00");
    assert_eq!(contents.report.today.to_string(), "2026-12-21");
}

#[test]
fn it_has_the_name_of_the_restaurant_if_there_is_one() {
    let shop = Shop::open();
    assert_eq!(shop.contents(DAY, DAY).restaurant, None);
    settings::set_restaurant_name(&shop.conn, &RestaurantName::parse("Sabor Ñandú").unwrap()).unwrap();
    assert_eq!(shop.contents(DAY, DAY).restaurant.as_deref(), Some("Sabor Ñandú"));
}
