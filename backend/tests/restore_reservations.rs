//! Tables, reservations and both kinds of hours come back with a backup.

mod common;

use backend::Clock;
use backend::reservations::day;
use backend::reservations::day_hours::{HoursChange, change_day, change_usual};
use backend::reservations::{Desk, NewReservation, take};
use common::reservations::*;
use common::{SetTime, World};
use rusqlite::Connection;
use serde_json::{Value, json};

fn clock() -> Clock {
    SetTime::new("2026-12-21T15:00:00").clock()
}

fn take_one(conn: &mut Connection, new: NewReservation) {
    take(Desk { conn, clock: &clock(), employee: ANA }, new).unwrap();
}

/// *Carla* on the 26th, no dinner on the 24th and a longer lunch every day.
fn fill(conn: &mut Connection) {
    conn.execute_batch(PEOPLE_AND_TABLES).unwrap();
    take_one(conn, carla());
    let eve = HoursChange { hours: Some(hours(LUNCH, None)), confirmed: 0 };
    change_day(Desk { conn, clock: &clock(), employee: LUIS }, "2026-12-24".parse().unwrap(), eve).unwrap();
    change_usual(conn, &clock(), HoursChange { hours: hours(Some(("11:00", "17:00")), DINNER), confirmed: 0 }).unwrap();
}

fn change_everything(conn: &mut Connection) {
    take_one(conn, NewReservation { idempotency_key: "d".repeat(32), table_ids: vec![MESA_5], ..carla() });
    conn.execute("UPDATE dining_tables SET name = 'Patio', name_key = 'patio' WHERE id = ?1", [MESA_4]).unwrap();
    change_day(Desk { conn, clock: &clock(), employee: ANA }, "2026-12-24".parse().unwrap(), HoursChange { hours: None, confirmed: 0 }).unwrap();
    change_usual(conn, &clock(), HoursChange { hours: hours(LUNCH, DINNER), confirmed: 0 }).unwrap();
}

/// What the windows see on both days.
fn seen(conn: &Connection) -> Value {
    let days = ["2026-12-24", "2026-12-26"].map(|day| day::load(conn, clock().today(), Some(day.parse().unwrap())).unwrap());
    json!(days)
}

#[tokio::test]
async fn tables_reservations_and_hours_come_back_with_the_backup() {
    let world = World::new();
    let running = world.start_configured().await;
    let before = running.db.call(|conn| { fill(conn); Ok(seen(conn)) }).await.unwrap();
    let backup = running.backups.take_backup().await.unwrap();
    let changed = running.db.call(|conn| { change_everything(conn); Ok(seen(conn)) }).await.unwrap();
    assert_ne!(changed, before);
    running.backups.restore(&backup.name).await.unwrap();
    world.wait_for_restart(1).await;
    assert_eq!(world.start().await.db.call(|conn| Ok(seen(conn))).await.unwrap(), before);
}
