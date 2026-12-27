//! local-database spec: location, write mode, migrations, refusal of newer
//! databases, async access.

use std::path::Path;

use backend::db::{self, Db, DbError, MIGRATIONS, Migration};
use backend::{StartupError, StartupErrorCode};
use rusqlite::Connection;

fn pragma_i64(conn: &Connection, name: &str) -> i64 {
    conn.query_row(&format!("PRAGMA {name}"), [], |r| r.get(0)).unwrap()
}

fn table_exists(conn: &Connection, name: &str) -> bool {
    conn.query_row(
        "SELECT count(*) FROM sqlite_master WHERE type = 'table' AND name = ?1",
        [name],
        |r| r.get::<_, i64>(0),
    )
    .unwrap()
        == 1
}

fn user_version(path: &Path) -> u32 {
    Connection::open(path)
        .unwrap()
        .query_row("PRAGMA user_version", [], |r| r.get(0))
        .unwrap()
}

// --- 2.1 location and pragmas ---

#[test]
fn first_launch_creates_folder_and_file_in_wal_mode() {
    let tmp = tempfile::tempdir().unwrap();
    let data_dir = tmp.path().join("app-data").join("bo.restaurante.pedidos");
    assert!(!data_dir.exists());

    let conn = db::open_and_migrate(&data_dir, MIGRATIONS).unwrap();

    assert!(db::db_path(&data_dir).is_file());
    let mode: String = conn.query_row("PRAGMA journal_mode", [], |r| r.get(0)).unwrap();
    assert_eq!(mode, "wal");
    assert_eq!(pragma_i64(&conn, "synchronous"), 2, "synchronous = FULL");
    assert_eq!(pragma_i64(&conn, "foreign_keys"), 1);
    assert_eq!(pragma_i64(&conn, "busy_timeout"), 5000);
}

#[test]
fn later_launch_opens_the_same_file_with_earlier_data() {
    let tmp = tempfile::tempdir().unwrap();
    {
        let conn = db::open_and_migrate(tmp.path(), MIGRATIONS).unwrap();
        conn.execute_batch("CREATE TABLE note (text TEXT); INSERT INTO note VALUES ('hola');")
            .unwrap();
    }
    let conn = db::open_and_migrate(tmp.path(), MIGRATIONS).unwrap();
    let text: String = conn.query_row("SELECT text FROM note", [], |r| r.get(0)).unwrap();
    assert_eq!(text, "hola");
}

#[test]
fn data_dir_with_spaces_and_accents_works() {
    let tmp = tempfile::tempdir().unwrap();
    let data_dir = tmp.path().join("Users").join("José Pérez").join("datos ñandú");

    let conn = db::open_and_migrate(&data_dir, MIGRATIONS).unwrap();
    conn.execute_batch("CREATE TABLE t (x); INSERT INTO t VALUES (1);").unwrap();
    drop(conn);

    assert!(db::db_path(&data_dir).is_file());
    let conn = db::open_and_migrate(&data_dir, MIGRATIONS).unwrap();
    assert_eq!(conn.query_row("SELECT x FROM t", [], |r| r.get::<_, i64>(0)).unwrap(), 1);
}

// --- 2.2 migrations ---

const LOGGED: &[Migration] = &[
    Migration { version: 1, name: "one", sql: "CREATE TABLE log (v INTEGER); INSERT INTO log VALUES (1);" },
    Migration { version: 2, name: "two", sql: "INSERT INTO log VALUES (2);" },
    Migration { version: 3, name: "three", sql: "INSERT INTO log VALUES (3);" },
];

fn log_rows(conn: &Connection) -> Vec<i64> {
    let mut stmt = conn.prepare("SELECT v FROM log ORDER BY rowid").unwrap();
    stmt.query_map([], |r| r.get(0)).unwrap().map(Result::unwrap).collect()
}

#[test]
fn new_database_reaches_the_latest_version() {
    let tmp = tempfile::tempdir().unwrap();
    let conn = db::open_and_migrate(tmp.path(), MIGRATIONS).unwrap();
    assert_eq!(
        db::migrations::schema_version(&conn).unwrap(),
        db::migrations::latest_version(MIGRATIONS)
    );

    let tmp = tempfile::tempdir().unwrap();
    let conn = db::open_and_migrate(tmp.path(), LOGGED).unwrap();
    assert_eq!(db::migrations::schema_version(&conn).unwrap(), 3);
    assert_eq!(log_rows(&conn), vec![1, 2, 3]);
}

#[test]
fn up_to_date_database_runs_no_migration() {
    let tmp = tempfile::tempdir().unwrap();
    drop(db::open_and_migrate(tmp.path(), LOGGED).unwrap());
    let conn = db::open_and_migrate(tmp.path(), LOGGED).unwrap();
    assert_eq!(log_rows(&conn), vec![1, 2, 3], "no migration ran a second time");
}

#[test]
fn older_database_applies_only_pending_migrations_in_order() {
    let tmp = tempfile::tempdir().unwrap();
    {
        let conn = db::open_and_migrate(tmp.path(), &LOGGED[..1]).unwrap();
        conn.execute("INSERT INTO log VALUES (100)", []).unwrap();
    }
    let conn = db::open_and_migrate(tmp.path(), LOGGED).unwrap();
    assert_eq!(db::migrations::schema_version(&conn).unwrap(), 3);
    assert_eq!(log_rows(&conn), vec![1, 100, 2, 3], "existing rows kept, 2 then 3 applied");
}

// --- 2.3 failed migration ---

#[test]
fn failed_migration_rolls_back_and_keeps_last_good_version() {
    const FAILING: &[Migration] = &[
        Migration { version: 1, name: "a", sql: "CREATE TABLE a (x);" },
        Migration { version: 2, name: "b", sql: "CREATE TABLE b (x);" },
        Migration {
            version: 3,
            name: "c",
            sql: "CREATE TABLE c (x); INSERT INTO c VALUES (1); THIS IS NOT SQL;",
        },
    ];
    let tmp = tempfile::tempdir().unwrap();

    let err = db::open_and_migrate(tmp.path(), FAILING).unwrap_err();
    assert!(matches!(err, DbError::MigrationFailed { version: 3, .. }), "{err:?}");
    assert_eq!(StartupError::from(err).code, StartupErrorCode::MigrationFailed);

    let conn = Connection::open(db::db_path(tmp.path())).unwrap();
    assert_eq!(db::migrations::schema_version(&conn).unwrap(), 2);
    assert!(table_exists(&conn, "a") && table_exists(&conn, "b"));
    assert!(!table_exists(&conn, "c"), "none of migration 3's changes remain");
}

// --- 2.4 newer database ---

#[test]
fn newer_database_is_refused_and_left_unchanged() {
    let tmp = tempfile::tempdir().unwrap();
    let path = db::db_path(tmp.path());
    {
        let conn = Connection::open(&path).unwrap();
        conn.execute_batch("CREATE TABLE future (x); INSERT INTO future VALUES (1); PRAGMA user_version = 99;")
            .unwrap();
    }
    let before = std::fs::read(&path).unwrap();

    let err = db::open_and_migrate(tmp.path(), MIGRATIONS).unwrap_err();

    assert!(matches!(err, DbError::TooNew { found: 99, .. }), "{err:?}");
    assert_eq!(StartupError::from(err).code, StartupErrorCode::DatabaseTooNew);
    assert_eq!(std::fs::read(&path).unwrap(), before, "file bytes unchanged");
    assert_eq!(user_version(&path), 99);
}

// --- 2.5 async access ---

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn concurrent_async_callers_all_succeed() {
    let tmp = tempfile::tempdir().unwrap();
    let conn = db::open_and_migrate(tmp.path(), MIGRATIONS).unwrap();
    conn.execute_batch("CREATE TABLE hits (n INTEGER)").unwrap();
    let db = Db::new(conn);

    let tasks: Vec<_> = (0..50)
        .map(|n| {
            let db = db.clone();
            tokio::spawn(async move {
                db.call(move |c| c.execute("INSERT INTO hits VALUES (?1)", [n])).await
            })
        })
        .collect();
    for task in tasks {
        assert_eq!(task.await.unwrap().unwrap(), 1);
    }

    let count: i64 = db
        .call(|c| c.query_row("SELECT count(*) FROM hits", [], |r| r.get(0)))
        .await
        .unwrap();
    assert_eq!(count, 50);
    assert_eq!(db.schema_version().await.unwrap(), db::migrations::latest_version(MIGRATIONS));
}

// --- persistence-and-backups 1.1: settings table ---

#[test]
fn new_database_has_the_settings_table_at_version_2() {
    let tmp = tempfile::tempdir().unwrap();
    let conn = db::open_and_migrate(tmp.path(), &MIGRATIONS[..2]).unwrap();
    assert_eq!(db::migrations::schema_version(&conn).unwrap(), 2);
    assert!(table_exists(&conn, "settings"));
}

#[test]
fn version_1_database_gains_settings_and_keeps_its_data() {
    let tmp = tempfile::tempdir().unwrap();
    {
        let conn = db::open_and_migrate(tmp.path(), &MIGRATIONS[..1]).unwrap();
        conn.execute_batch("CREATE TABLE note (text TEXT); INSERT INTO note VALUES ('hola');")
            .unwrap();
    }
    let conn = db::open_and_migrate(tmp.path(), &MIGRATIONS[..2]).unwrap();
    assert_eq!(db::migrations::schema_version(&conn).unwrap(), 2);
    assert!(table_exists(&conn, "settings"));
    let text: String = conn.query_row("SELECT text FROM note", [], |r| r.get(0)).unwrap();
    assert_eq!(text, "hola");
}

// --- menu-catalog 2.1: menu tables ---

#[test]
fn version_2_database_gains_the_menu_and_keeps_its_settings() {
    let tmp = tempfile::tempdir().unwrap();
    {
        let conn = db::open_and_migrate(tmp.path(), &MIGRATIONS[..2]).unwrap();
        backend::settings::set_folder(&conn, "/media/usb").unwrap();
    }
    let conn = db::open_and_migrate(tmp.path(), &MIGRATIONS[..3]).unwrap();
    assert_eq!(db::migrations::schema_version(&conn).unwrap(), 3);
    assert_eq!(backend::settings::folder(&conn).unwrap().as_deref(), Some("/media/usb"));
    for table in ["categories", "menu_items"] {
        let rows: i64 = conn
            .query_row(&format!("SELECT count(*) FROM {table}"), [], |r| r.get(0))
            .unwrap();
        assert_eq!(rows, 0, "{table}");
    }
}

#[test]
fn the_menu_tables_refuse_what_the_rules_forbid() {
    let tmp = tempfile::tempdir().unwrap();
    let conn = db::open_and_migrate(tmp.path(), MIGRATIONS).unwrap();
    let category = |active: i64| {
        conn.execute(
            "INSERT INTO categories (name, name_key, color, sort_order, active)
             VALUES ('Sopas', 'sopas', 'blue', 0, ?1)",
            [active],
        )
    };
    category(1).unwrap();
    category(0).unwrap();
    category(0).unwrap();
    assert!(category(1).is_err(), "two active categories with the same name");

    let item = |category: i64, price: i64, active: i64| {
        conn.execute(
            "INSERT INTO menu_items (category_id, name, name_key, price_centavos, sort_order, active)
             VALUES (?1, 'Chairo', 'chairo', ?2, 0, ?3)",
            [category, price, active],
        )
    };
    item(1, 1800, 1).unwrap();
    item(1, 1800, 0).unwrap();
    item(2, 1800, 1).unwrap();
    assert!(item(1, 1800, 1).is_err(), "two active items with the same name");
    assert!(item(1, 0, 0).is_err(), "a price of 0");
    assert!(item(99, 1800, 0).is_err(), "a category that doesn't exist");
}

// --- employees-and-access 1.1: employees table ---

#[test]
fn version_3_database_gains_employees_and_keeps_its_menu_and_settings() {
    let tmp = tempfile::tempdir().unwrap();
    {
        let conn = db::open_and_migrate(tmp.path(), &MIGRATIONS[..3]).unwrap();
        backend::settings::set_folder(&conn, "/media/usb").unwrap();
        conn.execute_batch(
            "INSERT INTO categories (name, name_key, color, sort_order) VALUES ('Sopas', 'sopas', 'blue', 0);
             INSERT INTO menu_items (category_id, name, name_key, price_centavos, sort_order)
             VALUES (1, 'Chairo', 'chairo', 1800, 0);",
        )
        .unwrap();
    }
    let conn = db::open_and_migrate(tmp.path(), &MIGRATIONS[..4]).unwrap();
    assert_eq!(db::migrations::schema_version(&conn).unwrap(), 4);
    assert_eq!(backend::settings::folder(&conn).unwrap().as_deref(), Some("/media/usb"));
    let count = |table: &str| -> i64 {
        conn.query_row(&format!("SELECT count(*) FROM {table}"), [], |r| r.get(0)).unwrap()
    };
    assert_eq!((count("categories"), count("menu_items"), count("employees")), (1, 1, 0));
}

#[test]
fn the_employees_table_refuses_what_the_rules_forbid() {
    let tmp = tempfile::tempdir().unwrap();
    let conn = db::open_and_migrate(tmp.path(), MIGRATIONS).unwrap();
    let add = |key: &str, role: &str, pin: Option<&str>, active: i64| {
        conn.execute(
            "INSERT INTO employees (name, name_key, role, pin_hash, active) VALUES (?1, ?1, ?2, ?3, ?4)",
            rusqlite::params![key, role, pin, active],
        )
    };
    add("ana", "receptionist", None, 1).unwrap();
    add("ana", "receptionist", None, 0).unwrap();
    add("rosa", "manager", Some("hash"), 1).unwrap();
    assert!(add("ana", "receptionist", None, 1).is_err(), "two active employees with the same name");
    assert!(add("luis", "manager", None, 1).is_err(), "a manager without a PIN");
    assert!(add("luis", "cook", None, 1).is_err(), "an unknown role");
}

// --- order-registration 2.1: order tables ---

const ORDER_TABLES: [&str; 3] = ["orders", "order_lines", "order_events"];

/// A category, two items and an employee, for a database with any of the
/// migrations from 4 on.
fn add_menu_and_ana(conn: &Connection) {
    conn.execute_batch(
        "INSERT INTO categories (name, name_key, color, sort_order) VALUES ('Sopas', 'sopas', 'blue', 0);
         INSERT INTO menu_items (category_id, name, name_key, price_centavos, sort_order)
         VALUES (1, 'Chairo', 'chairo', 1800, 0), (1, 'Fricasé', 'fricase', 3000, 1);
         INSERT INTO employees (name, name_key, role) VALUES ('Ana', 'ana', 'receptionist');",
    )
    .unwrap();
}

#[test]
fn version_4_database_gains_orders_and_keeps_its_menu_employees_and_settings() {
    let tmp = tempfile::tempdir().unwrap();
    {
        let conn = db::open_and_migrate(tmp.path(), &MIGRATIONS[..4]).unwrap();
        backend::settings::set_folder(&conn, "/media/usb").unwrap();
        add_menu_and_ana(&conn);
    }
    let conn = db::open_and_migrate(tmp.path(), &MIGRATIONS[..5]).unwrap();
    assert_eq!(db::migrations::schema_version(&conn).unwrap(), 5);
    assert_eq!(backend::settings::folder(&conn).unwrap().as_deref(), Some("/media/usb"));
    let count = |table: &str| -> i64 {
        conn.query_row(&format!("SELECT count(*) FROM {table}"), [], |r| r.get(0)).unwrap()
    };
    assert_eq!((count("categories"), count("menu_items"), count("employees")), (1, 2, 1));
    for table in ORDER_TABLES {
        assert_eq!(count(table), 0, "{table}");
    }
}

/// An order as SQL values, to change one at a time.
#[derive(Clone)]
struct RawOrder {
    key: &'static str,
    day: &'static str,
    number: i64,
    service: &'static str,
    status: &'static str,
    total: i64,
    by: i64,
    undone: i64,
    reason: Option<&'static str>,
}

const RAW: RawOrder = RawOrder {
    key: "a",
    day: "2026-12-26",
    number: 1,
    service: "dine_in",
    status: "new",
    total: 1800,
    by: 1,
    undone: 0,
    reason: None,
};

impl RawOrder {
    fn insert(&self, conn: &Connection) -> rusqlite::Result<usize> {
        conn.execute(
            "INSERT INTO orders (idempotency_key, business_day, daily_number, customer_name, customer_key,
                                 service, status, total_centavos, created_by, created_at, undone, cancel_reason)
             VALUES (?1, ?2, ?3, 'Carla', 'carla', ?4, ?5, ?6, ?7, '2026-12-26T16:20:11.120Z', ?8, ?9)",
            rusqlite::params![
                self.key, self.day, self.number, self.service, self.status, self.total, self.by,
                self.undone, self.reason
            ],
        )
    }
}

#[test]
fn the_orders_table_refuses_what_the_rules_forbid() {
    let tmp = tempfile::tempdir().unwrap();
    let conn = db::open_and_migrate(tmp.path(), MIGRATIONS).unwrap();
    add_menu_and_ana(&conn);
    RAW.insert(&conn).unwrap();

    let next = RawOrder { key: "b", number: 2, ..RAW };
    for (why, order) in [
        ("a repeated key", RawOrder { key: "a", ..next.clone() }),
        ("a repeated number of the day", RawOrder { number: 1, ..next.clone() }),
        ("number 0", RawOrder { number: 0, ..next.clone() }),
        ("an unknown service", RawOrder { service: "delivery", ..next.clone() }),
        ("an unknown status", RawOrder { status: "lost", ..next.clone() }),
        ("a total of 0", RawOrder { total: 0, ..next.clone() }),
        ("an employee that doesn't exist", RawOrder { by: 99, ..next.clone() }),
        ("undone but not cancelled", RawOrder { undone: 1, ..next.clone() }),
        ("cancelled without a reason", RawOrder { status: "cancelled", ..next.clone() }),
    ] {
        assert!(order.insert(&conn).is_err(), "{why}");
    }

    for (n, status) in ["new", "preparing", "ready", "delivered"].into_iter().enumerate() {
        let key = ["n", "p", "r", "d"][n];
        RawOrder { key, number: 10 + n as i64, status, ..RAW }.insert(&conn).unwrap();
    }
    RawOrder { key: "u", number: 20, status: "cancelled", undone: 1, ..RAW }.insert(&conn).unwrap();
    RawOrder { key: "c", number: 21, status: "cancelled", reason: Some("x"), ..RAW }.insert(&conn).unwrap();
    RawOrder { key: "t", day: "2026-12-27", service: "takeaway", ..RAW }.insert(&conn).unwrap();
}

#[test]
fn the_order_lines_and_events_refuse_what_the_rules_forbid() {
    let tmp = tempfile::tempdir().unwrap();
    let conn = db::open_and_migrate(tmp.path(), MIGRATIONS).unwrap();
    add_menu_and_ana(&conn);
    RAW.insert(&conn).unwrap();

    let line = |order: i64, version: i64, position: i64, item: i64, quantity: i64| {
        conn.execute(
            "INSERT INTO order_lines (order_id, version, position, item_id, item_name, unit_price_centavos, quantity)
             VALUES (?1, ?2, ?3, ?4, 'Chairo', 1800, ?5)",
            [order, version, position, item, quantity],
        )
    };
    line(1, 1, 0, 1, 2).unwrap();
    line(1, 1, 1, 2, 1).unwrap();
    line(1, 2, 0, 1, 1).unwrap();
    assert!(line(1, 1, 0, 2, 1).is_err(), "a repeated place");
    assert!(line(1, 1, 2, 2, 0).is_err(), "a quantity of 0");
    assert!(line(9, 1, 0, 1, 1).is_err(), "an order that doesn't exist");
    assert!(line(1, 1, 2, 99, 1).is_err(), "an item that doesn't exist");

    let event = |order: i64, employee: i64| {
        conn.execute(
            "INSERT INTO order_events (order_id, kind, to_status, version, customer_name, service, employee_id, at)
             VALUES (?1, 'registered', 'new', 1, 'Carla', 'dine_in', ?2, '2026-12-26T16:20:11.120Z')",
            [order, employee],
        )
    };
    event(1, 1).unwrap();
    assert!(event(9, 1).is_err(), "an order that doesn't exist");
    assert!(event(1, 9).is_err(), "an employee that doesn't exist");
}
