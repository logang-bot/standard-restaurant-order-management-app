//! How long the sales take with years of orders. Only by hand, in release:
//! `cargo test --release -p backend --test sales_speed -- --ignored --nocapture`

mod common;

use std::time::{Duration, Instant};

use backend::sales::period::Period;
use backend::sales::report;
use chrono::{Days, NaiveDate};
use common::sales::*;
use rusqlite::Connection;

/// Three years that end on 20 December 2026, with 150 orders a day.
const ORDERS: i64 = 3 * 365 * 150;

/// Every 20th is cancelled, and every 10th has been edited once.
const FILL: &str = "
    WITH RECURSIVE counted (n) AS (SELECT 0 UNION ALL SELECT n + 1 FROM counted WHERE n + 1 < ?1)
    INSERT INTO orders (id, idempotency_key, business_day, daily_number, customer_name, customer_key, service, status,
                        total_centavos, version, created_by, created_at, cancel_reason)
    SELECT n + 1, printf('%032x', n), date('2026-12-20', (n / 150 - 1094) || ' days'), n % 150 + 1, 'Cliente', 'cliente',
           iif(n % 4 = 0, 'takeaway', 'dine_in'), iif(n % 20 = 0, 'cancelled', 'delivered'), 5000, 1 + (n % 10 = 0), 1,
           date('2026-12-20', (n / 150 - 1094) || ' days') || printf('T%02d:%02d:00.000Z', 15 + n % 9, n % 60),
           iif(n % 20 = 0, 'El cliente se fue', NULL)
    FROM counted";

const FILL_LINES: &str = "
    INSERT INTO order_lines (order_id, version, position, item_id, item_name, unit_price_centavos, quantity)
    SELECT o.id, v.version, p.position, 1 + (o.id * 7 + p.position) % 80, 'Producto', 1000, 1 + (o.id + p.position) % 3
    FROM orders o
    JOIN (SELECT 1 AS version UNION ALL SELECT 2) v ON v.version <= o.version
    CROSS JOIN (SELECT 0 AS position UNION ALL SELECT 1 UNION ALL SELECT 2) p";

const MORE_DISHES: &str = "
    WITH RECURSIVE counted (n) AS (SELECT 6 UNION ALL SELECT n + 1 FROM counted WHERE n < 80)
    INSERT INTO menu_items (id, category_id, name, name_key, price_centavos, sort_order)
    SELECT n, 1 + n % 3, 'Producto ' || n, 'producto ' || n, 1000, n FROM counted";

fn fill_years(conn: &mut Connection) {
    let tx = conn.transaction().unwrap();
    tx.execute_batch(MORE_DISHES).unwrap();
    tx.execute(FILL, [ORDERS]).unwrap();
    tx.execute_batch(FILL_LINES).unwrap();
    tx.commit().unwrap();
}

/// The fastest of five: whatever else the computer does only adds to it.
fn time_of(conn: &Connection, period: Period) -> Duration {
    let times = (0..5).map(|_| {
        let start = Instant::now();
        report(conn, period.to, period).unwrap();
        start.elapsed()
    });
    times.min().unwrap()
}

/// The time of the last `days`, which it also prints.
fn time_of_last(conn: &Connection, (name, days): (&str, u64)) -> Duration {
    let to: NaiveDate = "2026-12-20".parse().unwrap();
    let period = Period { from: to - Days::new(days - 1), to };
    let (orders, time) = (report(conn, to, period).unwrap().totals.sold.orders, time_of(conn, period));
    println!("{name}: {orders} sales in {time:?}");
    time
}

#[test]
#[ignore = "slow, and only says something in release"]
fn a_year_takes_under_300_ms() {
    let mut shop = Shop::open();
    fill_years(&mut shop.conn);
    for period in [("a day", 1), ("a month", 31), ("three years", 1095)] {
        time_of_last(&shop.conn, period);
    }
    let year = time_of_last(&shop.conn, ("a year", 365));
    assert!(year < Duration::from_millis(300), "{year:?}");
}
