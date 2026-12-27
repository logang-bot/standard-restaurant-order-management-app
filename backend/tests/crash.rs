//! local-database spec, "Crash-safe write mode": a process killed in the middle
//! of a transaction leaves a database that opens cleanly and holds none of the
//! uncommitted changes.
//!
//! The test re-runs this same test binary as a child process (selected by an
//! environment variable) so the transaction really belongs to a process that
//! gets killed, like a power cut or crash.
//!
//! And orders spec, "An order is saved once": a process killed while saving
//! orders leaves each one whole, or none of it.

use std::io::{BufRead, BufReader, Lines};
use std::path::Path;
use std::process::{Child, ChildStdout, Command, Stdio};
use std::time::{Duration, Instant};

use backend::Clock;
use backend::db::{self, MIGRATIONS};
use backend::orders::{self, NewLine, NewOrder, Service};
use rusqlite::Connection;

const CHILD_ENV: &str = "PEDIDOS_CRASH_CHILD_DATA_DIR";
const ORDERS_CHILD_ENV: &str = "PEDIDOS_CRASH_ORDERS_CHILD_DATA_DIR";

/// Runs `entry` of this binary as a process of its own.
fn spawn(entry: &str, env: &str, data_dir: &Path) -> (Child, Lines<BufReader<ChildStdout>>) {
    let mut child = Command::new(std::env::current_exe().unwrap())
        .args(["--exact", entry, "--nocapture", "--test-threads=1"])
        .env(env, data_dir)
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .unwrap();
    let stdout = child.stdout.take().unwrap();
    (child, BufReader::new(stdout).lines())
}

/// Runs only as the child process; a no-op in a normal test run.
#[test]
fn crash_child_entry() {
    let Ok(data_dir) = std::env::var(CHILD_ENV) else {
        return;
    };
    let mut conn = db::open_and_migrate(data_dir.as_ref(), MIGRATIONS).unwrap();
    let tx = conn.transaction().unwrap();
    // Enough rows that SQLite spills uncommitted pages into the WAL file.
    for n in 0..20_000 {
        tx.execute("INSERT INTO items VALUES (?1, randomblob(200))", [n])
            .unwrap();
    }
    println!("READY");
    std::thread::sleep(Duration::from_secs(120));
    unreachable!("the parent kills this process");
}

#[test]
fn killed_transaction_leaves_no_trace() {
    let tmp = tempfile::tempdir().unwrap();
    {
        let conn = db::open_and_migrate(tmp.path(), MIGRATIONS).unwrap();
        conn.execute_batch(
            "CREATE TABLE items (n INTEGER, payload BLOB);
             INSERT INTO items VALUES (-1, NULL), (-2, NULL), (-3, NULL);",
        )
        .unwrap();
    }

    let (mut child, output) = spawn("crash_child_entry", CHILD_ENV, tmp.path());
    let ready = output.map_while(Result::ok).any(|line| line.contains("READY"));
    assert!(ready, "child never reached the open transaction");
    assert!(
        db::db_path(tmp.path()).with_extension("db-wal").exists(),
        "WAL file exists while the transaction is open"
    );

    child.kill().unwrap();
    child.wait().unwrap();

    let conn = db::open_and_migrate(tmp.path(), MIGRATIONS).unwrap();
    let integrity: String = conn
        .query_row("PRAGMA integrity_check", [], |r| r.get(0))
        .unwrap();
    assert_eq!(integrity, "ok");
    let count: i64 = conn
        .query_row("SELECT count(*) FROM items", [], |r| r.get(0))
        .unwrap();
    assert_eq!(count, 3, "only the committed rows remain");
}

const DISHES: i64 = 20;

/// A database with a menu of [`DISHES`] and an employee.
fn restaurant() -> tempfile::TempDir {
    let tmp = tempfile::tempdir().unwrap();
    let conn = db::open_and_migrate(tmp.path(), MIGRATIONS).unwrap();
    conn.execute_batch(
        "INSERT INTO employees (name, name_key, role) VALUES ('Ana', 'ana', 'receptionist');
         INSERT INTO categories (name, name_key, color, sort_order) VALUES ('Platos', 'platos', 'blue', 0);",
    )
    .unwrap();
    for n in 1..=DISHES {
        conn.execute(
            "INSERT INTO menu_items (category_id, name, name_key, price_centavos, sort_order)
             VALUES (1, 'Plato ' || ?1, 'plato ' || ?1, 100, ?1)",
            [n],
        )
        .unwrap();
    }
    tmp
}

/// Runs only as the child process: registers orders until it is killed, and
/// says when each one was saved.
#[test]
fn registering_child_entry() {
    let Ok(data_dir) = std::env::var(ORDERS_CHILD_ENV) else {
        return;
    };
    let mut conn = db::open_and_migrate(data_dir.as_ref(), MIGRATIONS).unwrap();
    println!("READY");
    for n in count(&conn, "SELECT count(*) FROM orders").. {
        let new = NewOrder {
            idempotency_key: format!("{n:032x}"),
            customer_name: "Carla".into(),
            service: Service::DineIn,
            lines: (1..=DISHES).map(|item_id| NewLine { item_id, quantity: 1, note: "nota".into() }).collect(),
            total_centavos: DISHES * 100,
            confirmed_duplicate_id: Some(i64::MAX),
        };
        orders::register(&mut conn, &Clock::default(), 1, new).unwrap();
        println!("SAVED");
    }
}

fn count(conn: &Connection, sql: &str) -> i64 {
    conn.query_row(sql, [], |r| r.get(0)).unwrap()
}

/// How many orders there are, after checking that each one is whole and that
/// their numbers have no gap.
fn whole_orders(data_dir: &Path) -> i64 {
    let conn = db::open_and_migrate(data_dir, MIGRATIONS).unwrap();
    let integrity: String = conn.query_row("PRAGMA integrity_check", [], |r| r.get(0)).unwrap();
    assert_eq!(integrity, "ok");
    let orders = count(&conn, "SELECT count(*) FROM orders");
    assert_eq!(count(&conn, "SELECT count(*) FROM order_lines"), orders * DISHES);
    assert_eq!(count(&conn, "SELECT count(*) FROM order_events"), orders);
    let whole = count(
        &conn,
        "SELECT count(*) FROM orders o
         WHERE (SELECT sum(quantity * unit_price_centavos) FROM order_lines WHERE order_id = o.id) = o.total_centavos
           AND (SELECT count(*) FROM order_events WHERE order_id = o.id AND kind = 'registered') = 1",
    );
    assert_eq!(whole, orders);
    // By day, in case the test runs at 04:00.
    let gaps = count(
        &conn,
        "SELECT count(*) FROM (SELECT 1 FROM orders GROUP BY business_day HAVING max(daily_number) <> count(*))",
    );
    assert_eq!(gaps, 0);
    orders
}

#[test]
fn a_process_killed_between_orders_leaves_every_saved_one_whole() {
    let tmp = restaurant();
    let mut before = 0;
    for round in 0..8 {
        let (mut child, mut output) = spawn("registering_child_entry", ORDERS_CHILD_ENV, tmp.path());
        let mut saved = 0;
        while saved < 5 {
            let line = output.next().expect("the child stopped by itself").unwrap();
            saved += i64::from(line.contains("SAVED"));
        }
        // At a different point of the next order each time.
        std::thread::sleep(Duration::from_micros(300 * round));
        child.kill().unwrap();
        child.wait().unwrap();
        saved += output.map_while(Result::ok).filter(|line| line.contains("SAVED")).count() as i64;

        let after = whole_orders(tmp.path());
        // One more can have been saved without the child having time to say so.
        assert!((saved..=saved + 1).contains(&(after - before)), "{saved} said, {} saved", after - before);
        before = after;
    }
}

#[test]
fn a_process_killed_in_the_middle_of_an_order_leaves_none_of_it() {
    let tmp = restaurant();
    {
        // Keeps the transaction busy after its last row, with enough data
        // that SQLite spills it, and the order with it, into the WAL file.
        let conn = db::open_and_migrate(tmp.path(), MIGRATIONS).unwrap();
        conn.execute_batch(
            "CREATE TABLE ballast (payload BLOB);
             CREATE TRIGGER slow AFTER INSERT ON order_events BEGIN
                 INSERT INTO ballast SELECT randomblob(1000)
                 FROM menu_items a, menu_items b, menu_items c, menu_items d;
             END;",
        )
        .unwrap();
    }
    let (mut child, mut output) = spawn("registering_child_entry", ORDERS_CHILD_ENV, tmp.path());
    assert!(output.by_ref().map_while(Result::ok).any(|line| line.contains("READY")));
    let wal = db::db_path(tmp.path()).with_extension("db-wal");
    let start = Instant::now();
    while std::fs::metadata(&wal).map_or(0, |file| file.len()) < 1_000_000 {
        assert!(start.elapsed() < Duration::from_secs(20), "nothing of the order was written");
        std::thread::sleep(Duration::from_millis(1));
    }
    child.kill().unwrap();
    child.wait().unwrap();
    let said = output.map_while(Result::ok).filter(|line| line.contains("SAVED")).count();
    assert_eq!(said, 0, "it was killed before the order was saved");
    assert_eq!(whole_orders(tmp.path()), 0);
}
