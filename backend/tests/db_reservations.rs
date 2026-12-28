//! Migration 6: the tables of the reservations, and what they refuse whatever
//! the rules in Rust do.

mod common;

use std::path::Path;

use backend::db::{self, MIGRATIONS};
use common::*;
use rusqlite::{Connection, params};
use serde_json::{Value, json};

const OLD_TABLES: [&str; 4] = ["categories", "menu_items", "employees", "orders"];
const NEW_TABLES: [&str; 5] =
    ["dining_tables", "reservations", "reservation_tables", "reservation_events", "reservation_hours"];

/// One row in each of [`OLD_TABLES`].
const VERSION_5_DATA: &str = "
    INSERT INTO categories (name, name_key, color, sort_order) VALUES ('Sopas', 'sopas', 'blue', 0);
    INSERT INTO menu_items (category_id, name, name_key, price_centavos, sort_order) VALUES (1, 'Chairo', 'chairo', 1800, 0);
    INSERT INTO employees (name, name_key, role) VALUES ('Ana', 'ana', 'receptionist');
    INSERT INTO orders (idempotency_key, business_day, daily_number, customer_name, customer_key, service, total_centavos, created_by, created_at)
    VALUES ('a', '2026-12-26', 1, 'Carla', 'carla', 'dine_in', 1800, 1, '2026-12-26T16:20:11.120Z');";

const ANA_AND_TWO_TABLES: &str = "
    INSERT INTO employees (name, name_key, role) VALUES ('Ana', 'ana', 'receptionist');
    INSERT INTO dining_tables (name, name_key, seats, sort_order) VALUES ('Mesa 4', 'mesa 4', 6, 0), ('Mesa 5', 'mesa 5', 6, 1);";

const ONE_TABLE: &str = "INSERT INTO dining_tables (name, name_key, seats, sort_order) VALUES ('Mesa 4', 'mesa 4', 6, 0)";

/// A reservation as SQL values, to change one at a time.
#[derive(Clone, Copy)]
struct RawReservation {
    key: &'static str,
    shift: &'static str,
    status: &'static str,
    people: Option<i64>,
}

const RAW: RawReservation = RawReservation { key: "a", shift: "dinner", status: "booked", people: None };

impl RawReservation {
    fn insert(&self, conn: &Connection) -> rusqlite::Result<usize> {
        conn.execute(
            "INSERT INTO reservations (idempotency_key, business_day, shift, starts_at, customer_name, customer_key,
                                       phone, phone_digits, people, status, created_by, created_at)
             VALUES (?1, '2026-12-26', ?2, '2026-12-26T20:00', 'Carla', 'carla', '70712345', '70712345', ?4, ?3, 1, '2026-12-21T19:02:11.000Z')",
            params![self.key, self.shift, self.status, self.people],
        )
    }
}

/// A row that says which table a reservation has.
#[derive(Clone, Copy)]
struct RawHold {
    reservation: i64,
    table: i64,
    day: &'static str,
    shift: &'static str,
    holds: bool,
}

const HOLD: RawHold = RawHold { reservation: 1, table: 1, day: "2026-12-26", shift: "dinner", holds: true };

impl RawHold {
    fn insert(&self, conn: &Connection) -> rusqlite::Result<usize> {
        conn.execute(
            "INSERT INTO reservation_tables (reservation_id, version, table_id, business_day, shift, holds) VALUES (?1, 1, ?2, ?3, ?4, ?5)",
            params![self.reservation, self.table, self.day, self.shift, self.holds],
        )
    }
}

fn count(conn: &Connection, table: &str) -> i64 {
    conn.query_row(&format!("SELECT count(*) FROM {table}"), [], |row| row.get(0)).unwrap()
}

fn version_5_with_data(data_dir: &Path) {
    let conn = db::open_and_migrate(data_dir, &MIGRATIONS[..5]).unwrap();
    backend::settings::set_folder(&conn, "/media/usb").unwrap();
    conn.execute_batch(VERSION_5_DATA).unwrap();
}

/// With *Ana* (1), *Mesa 4* (1) and *Mesa 5* (2).
fn migrated(tmp: &tempfile::TempDir) -> Connection {
    let conn = db::open_and_migrate(tmp.path(), MIGRATIONS).unwrap();
    conn.execute_batch(ANA_AND_TWO_TABLES).unwrap();
    conn
}

fn add_table(conn: &Connection, (key, seats, active): (&str, i64, bool)) -> rusqlite::Result<usize> {
    conn.execute(
        "INSERT INTO dining_tables (name, name_key, seats, sort_order, active) VALUES (?1, ?1, ?2, 0, ?3)",
        params![key, seats, active],
    )
}

async fn has_data(world: &World, sql: &'static str) -> Value {
    let running = world.start().await;
    running.db.call(move |conn| conn.execute_batch(sql)).await.unwrap();
    request(&running, "GET", "/api/restaurant", None).await.1["hasData"].clone()
}

#[test]
fn version_5_database_gains_the_reservations_and_keeps_everything() {
    let tmp = tempfile::tempdir().unwrap();
    version_5_with_data(tmp.path());
    let conn = db::open_and_migrate(tmp.path(), &MIGRATIONS[..6]).unwrap();
    assert_eq!(db::migrations::schema_version(&conn).unwrap(), 6);
    assert_eq!(backend::settings::folder(&conn).unwrap().as_deref(), Some("/media/usb"));
    assert_eq!(OLD_TABLES.map(|table| count(&conn, table)), [1; 4]);
    assert_eq!(NEW_TABLES.map(|table| count(&conn, table)), [0; 5]);
}

#[tokio::test]
async fn a_new_database_counts_as_empty_until_it_has_a_table() {
    assert_eq!(has_data(&World::new(), "").await, json!(false));
    assert_eq!(has_data(&World::new(), ONE_TABLE).await, json!(true));
}

#[test]
fn the_dining_tables_refuse_what_the_rules_forbid() {
    let tmp = tempfile::tempdir().unwrap();
    let conn = migrated(&tmp);
    add_table(&conn, ("terraza", 1, true)).unwrap();
    add_table(&conn, ("terraza", 50, false)).unwrap();
    assert!(add_table(&conn, ("terraza", 4, true)).is_err(), "two active tables with the same name");
    assert!(add_table(&conn, ("patio", 0, true)).is_err(), "0 seats");
    assert!(add_table(&conn, ("patio", 51, true)).is_err(), "51 seats");
}

#[test]
fn a_reservation_can_have_each_shift_and_status() {
    let tmp = tempfile::tempdir().unwrap();
    let conn = migrated(&tmp);
    RawReservation { key: "lunch", shift: "lunch", ..RAW }.insert(&conn).unwrap();
    RawReservation { key: "many", people: Some(200), ..RAW }.insert(&conn).unwrap();
    for status in ["booked", "arrived", "no_show", "cancelled"] {
        RawReservation { key: status, status, ..RAW }.insert(&conn).unwrap();
    }
}

#[test]
fn the_reservations_table_refuses_what_the_rules_forbid() {
    let tmp = tempfile::tempdir().unwrap();
    let conn = migrated(&tmp);
    RAW.insert(&conn).unwrap();
    let next = RawReservation { key: "b", ..RAW };
    assert!(RAW.insert(&conn).is_err(), "a repeated key");
    assert!(RawReservation { shift: "breakfast", ..next }.insert(&conn).is_err(), "an unknown shift");
    assert!(RawReservation { status: "lost", ..next }.insert(&conn).is_err(), "an unknown status");
    assert!(RawReservation { people: Some(0), ..next }.insert(&conn).is_err(), "0 people");
    assert!(RawReservation { people: Some(201), ..next }.insert(&conn).is_err(), "201 people");
}

/// [`migrated`], with reservations 1, 2 and 3. The first one holds *Mesa 4* for
/// dinner.
fn with_a_table_held(tmp: &tempfile::TempDir) -> Connection {
    let conn = migrated(tmp);
    for key in ["a", "b", "c"] {
        RawReservation { key, ..RAW }.insert(&conn).unwrap();
    }
    HOLD.insert(&conn).unwrap();
    conn
}

#[test]
fn a_table_is_held_once_for_each_day_and_shift() {
    let tmp = tempfile::tempdir().unwrap();
    let conn = with_a_table_held(&tmp);
    let other = RawHold { reservation: 2, ..HOLD };
    assert!(other.insert(&conn).is_err(), "the same table for the same dinner");
    RawHold { shift: "lunch", ..other }.insert(&conn).unwrap();
    RawHold { reservation: 3, holds: false, ..HOLD }.insert(&conn).unwrap();
    RawHold { table: 2, ..other }.insert(&conn).unwrap();
}

#[test]
fn a_table_is_held_by_a_reservation_that_exists() {
    let tmp = tempfile::tempdir().unwrap();
    let conn = with_a_table_held(&tmp);
    let other = RawHold { reservation: 2, table: 2, ..HOLD };
    assert!(RawHold { table: 99, ..other }.insert(&conn).is_err(), "a table that doesn't exist");
    assert!(RawHold { reservation: 99, ..other }.insert(&conn).is_err(), "a reservation that doesn't exist");
    assert!(RawHold { shift: "breakfast", ..other }.insert(&conn).is_err(), "an unknown shift");
}
