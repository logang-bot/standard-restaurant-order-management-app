//! sales spec: what counts, the total and the average, the services and the hours.

mod common;

use backend::orders::Status;
use backend::sales::Report;
use backend::sales::totals::Amount;
use common::sales::*;

const DAY: &str = "2026-12-20";

fn amount(orders: i64, total_centavos: i64) -> Amount {
    Amount { orders, total_centavos }
}

/// The orders of each hour.
fn hours(report: &Report) -> Vec<(usize, i64)> {
    report.totals.hours.iter().map(|hour| (hour.hour, hour.amount.orders)).collect()
}

#[test]
fn an_order_counts_whatever_its_status() {
    let mut shop = Shop::open();
    shop.sell_for("2026-12-20T12:00:00", 1000);
    let steps = [Status::Preparing, Status::Ready, Status::Delivered];
    for (n, centavos) in [(1, 2000), (2, 3000), (3, 5000)] {
        let order = shop.sell_for("2026-12-20T12:05:00", centavos);
        steps[..n].iter().for_each(|status| shop.move_to(&order, *status));
    }
    assert_eq!(shop.day(DAY).totals.sold, amount(4, 11_000));
}

#[test]
fn cancelled_and_undone_orders_do_not_count() {
    let mut shop = Shop::open();
    shop.sell_for("2026-12-20T12:00:00", 5000);
    let cancelled = shop.sell_for("2026-12-20T12:01:00", 3000);
    shop.cancel(&cancelled, "El cliente se fue");
    let undone = shop.sell_for("2026-12-20T12:02:00", 2000);
    shop.undo(&undone);
    assert_eq!(shop.day(DAY).totals.sold, amount(1, 5000));
}

#[test]
fn an_order_cancelled_on_a_later_day_leaves_its_own_day() {
    let mut shop = Shop::open();
    let order = shop.sell_for("2026-12-20T12:00:00", 5000);
    shop.time.set("2026-12-21T12:00:00");
    shop.cancel(&order, "El cliente se fue");
    for (day, cancelled) in [(DAY, 1), ("2026-12-21", 0)] {
        let report = shop.day(day);
        assert_eq!((report.totals.sold, report.cancelled.orders), (amount(0, 0), cancelled), "{day}");
    }
}

#[test]
fn an_order_after_midnight_belongs_to_the_day_that_is_open() {
    let mut shop = Shop::open();
    shop.sell_for("2026-12-21T03:59:00", 1000);
    shop.sell_for("2026-12-21T04:00:00", 2000);
    assert_eq!(shop.day(DAY).totals.sold, amount(1, 1000));
    assert_eq!(hours(&shop.day(DAY)), [(3, 1)]);
    assert_eq!(shop.day("2026-12-21").totals.sold, amount(1, 2000));
    assert_eq!(hours(&shop.day("2026-12-21")), [(4, 1)]);
}

fn average_of(orders: &[i64]) -> Option<i64> {
    let mut shop = Shop::open();
    for centavos in orders {
        shop.sell_for("2026-12-20T12:00:00", *centavos);
    }
    shop.day(DAY).totals.average_centavos
}

#[test]
fn the_average_is_rounded_to_the_nearest_centavo() {
    assert_eq!(average_of(&[2000, 3000, 5000]), Some(3333));
    assert_eq!(average_of(&[1000, 1001]), Some(1001));
    assert_eq!(average_of(&[100, 100, 101]), Some(100));
    assert_eq!(average_of(&[100, 101, 101]), Some(101));
    assert_eq!(average_of(&[4500]), Some(4500));
    assert_eq!(average_of(&[]), None);
}

#[test]
fn both_services_are_always_there() {
    let mut shop = Shop::open();
    shop.sell_for("2026-12-20T12:00:00", 3000);
    shop.sell_for("2026-12-20T12:01:00", 3000);
    let services = shop.day(DAY).totals.services;
    assert_eq!((services.dine_in, services.takeaway), (amount(2, 6000), amount(0, 0)));

    shop.take_away("2026-12-20T12:02:00", &[(PIQUE, 1)]);
    let services = shop.day(DAY).totals.services;
    assert_eq!((services.dine_in, services.takeaway), (amount(2, 6000), amount(1, 8000)));
}

#[test]
fn the_hours_go_from_the_first_to_the_last_in_the_order_of_the_day() {
    let mut shop = Shop::open();
    for at in ["2026-12-21T00:30:00", "2026-12-20T14:05:00", "2026-12-20T12:50:00", "2026-12-20T12:10:00"] {
        shop.sell_for(at, 1000);
    }
    let mut expected: Vec<(usize, i64)> = (12..24).map(|hour| (hour, 0)).collect();
    expected.push((0, 1));
    (expected[0].1, expected[2].1) = (2, 1);
    assert_eq!(hours(&shop.day(DAY)), expected);
    assert_eq!(hours(&shop.day("2026-12-19")), []);
}

#[test]
fn the_same_hour_of_several_days_is_one() {
    let mut shop = Shop::open();
    shop.sell_for("2026-12-21T13:00:00", 1000);
    shop.sell_for("2026-12-22T13:59:59", 2000);
    let report = shop.report("2026-12-21", "2026-12-22");
    assert_eq!(hours(&report), [(13, 2)]);
    assert_eq!(report.totals.hours[0].amount, amount(2, 3000));
}
