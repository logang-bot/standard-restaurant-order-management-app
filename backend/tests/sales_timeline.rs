//! sales spec: the sales by day or by month.

mod common;

use backend::sales::timeline::{Timeline, Unit};
use common::sales::*;

fn timeline(shop: &Shop, from: &str, to: &str) -> Timeline {
    shop.report(from, to).timeline.unwrap()
}

/// The first and last day of each bar, and its orders.
fn bars(timeline: &Timeline) -> Vec<(String, String, i64)> {
    timeline.bars.iter().map(|bar| (bar.from.to_string(), bar.to.to_string(), bar.amount.orders)).collect()
}

fn expected(bars: &[(&str, &str, i64)]) -> Vec<(String, String, i64)> {
    bars.iter().map(|(from, to, orders)| (from.to_string(), to.to_string(), *orders)).collect()
}

/// Open since before every period of a test.
fn used_since(day: &str) -> Shop {
    let mut shop = Shop::open();
    shop.sell_for(&format!("{day}T12:00:00"), 1000);
    shop
}

#[test]
fn one_day_has_none() {
    let shop = used_since("2026-12-20");
    assert_eq!(shop.day("2026-12-20").timeline, None);
}

#[test]
fn a_day_without_sales_keeps_its_place() {
    let mut shop = used_since("2026-12-21");
    shop.sell_for("2026-12-23T12:00:00", 2000);
    shop.sell_for("2026-12-23T13:00:00", 3000);
    let week = timeline(&shop, "2026-12-21", "2026-12-23");
    let days = [("2026-12-21", "2026-12-21", 1), ("2026-12-22", "2026-12-22", 0), ("2026-12-23", "2026-12-23", 2)];
    assert_eq!((week.unit, bars(&week)), (Unit::Day, expected(&days)));
    assert_eq!(week.bars.iter().map(|bar| bar.amount.total_centavos).collect::<Vec<_>>(), [1000, 0, 5000]);
}

#[test]
fn two_whole_months_go_by_day_and_a_day_more_by_month() {
    let shop = used_since("2026-06-01");
    let two_months = timeline(&shop, "2026-07-01", "2026-08-31");
    assert_eq!((two_months.unit, two_months.bars.len()), (Unit::Day, 62));
    let one_more = timeline(&shop, "2026-07-01", "2026-09-01");
    let months = [("2026-07-01", "2026-07-31", 0), ("2026-08-01", "2026-08-31", 0), ("2026-09-01", "2026-09-01", 0)];
    assert_eq!((one_more.unit, bars(&one_more)), (Unit::Month, expected(&months)));
}

/// From 15 January to 20 June, with one order on each of these days: 15 and 31
/// January, 10 March and 20 June.
const CUT_AT_BOTH_ENDS: [(&str, &str, i64); 6] = [
    ("2026-01-15", "2026-01-31", 2),
    ("2026-02-01", "2026-02-28", 0),
    ("2026-03-01", "2026-03-31", 1),
    ("2026-04-01", "2026-04-30", 0),
    ("2026-05-01", "2026-05-31", 0),
    ("2026-06-01", "2026-06-20", 1),
];

#[test]
fn a_month_only_has_the_days_of_the_period() {
    let mut shop = used_since("2026-01-14");
    for day in ["2026-01-15", "2026-01-31", "2026-03-10", "2026-06-20", "2026-06-21"] {
        shop.sell_for(&format!("{day}T12:00:00"), 1000);
    }
    assert_eq!(bars(&timeline(&shop, "2026-01-15", "2026-06-20")), expected(&CUT_AT_BOTH_ENDS));
}

#[test]
fn the_months_go_on_across_the_year() {
    let shop = used_since("2026-11-01");
    let winter = timeline(&shop, "2026-11-20", "2027-01-31");
    let months = [("2026-11-20", "2026-11-30", 0), ("2026-12-01", "2026-12-31", 0), ("2027-01-01", "2027-01-31", 0)];
    assert_eq!(bars(&winter), expected(&months));
}

#[test]
fn it_does_not_begin_before_the_first_order() {
    let shop = used_since("2026-12-10");
    let year = timeline(&shop, "2026-01-01", "2026-12-31");
    assert_eq!((year.unit, year.bars.len()), (Unit::Day, 22), "counted from the 10th on");
    assert_eq!(bars(&year)[0], ("2026-12-10".into(), "2026-12-10".into(), 1));

    let after = timeline(&shop, "2026-12-11", "2026-12-12");
    assert_eq!(after.bars.len(), 2, "a first order before the period changes nothing");
    let before = timeline(&shop, "2026-11-01", "2026-11-30");
    assert_eq!(before.bars, [], "nobody used the app yet");
    let last_day = timeline(&shop, "2026-12-01", "2026-12-10");
    assert_eq!(last_day.bars.len(), 1, "of the days that were asked for, only one was used");
}

#[test]
fn a_cancelled_order_also_says_since_when_the_app_is_used() {
    let mut shop = Shop::open();
    let order = shop.sell_for("2026-12-10T12:00:00", 1000);
    shop.cancel(&order, "El cliente se fue");
    assert_eq!(timeline(&shop, "2026-12-01", "2026-12-12").bars.len(), 3);
}
