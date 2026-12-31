//! sales spec: the counter doesn't wait for a file that is being written.
#![cfg(unix)]

mod common;

use std::fs::File;
use std::process::Command;
use std::time::Duration;

use common::desk::{Desk, code};
use common::request_with;
use serde_json::{Value, json};
use tokio::task::{JoinHandle, spawn_blocking};
use tokio::time::timeout;

/// Enough orders for a file that is larger than what a pipe holds.
const FILL: &str = "
    WITH RECURSIVE counted (n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM counted WHERE n < 6000)
    INSERT INTO orders (idempotency_key, business_day, daily_number, customer_name, customer_key, service, status,
                        total_centavos, version, created_by, created_at)
    SELECT printf('a%031x', n), '2026-12-19', n, 'Cliente', 'cliente', 'dine_in', 'new', n * 37, 1, 2,
           printf('2026-12-19T%02d:%02d:00.000Z', 12 + n % 10, n % 60)
    FROM counted";

/// Asks for a file at that place, without waiting for it.
async fn start_export(desk: &Desk, name: &str) -> JoinHandle<(u16, Value)> {
    let manage = desk.running.access.open_manage(backend::secrets::Pin::parse("1111")).await.unwrap();
    let (running, body) = (desk.running.clone(), json!({ "from": "2026-12-19", "to": "2026-12-20", "path": desk.place(name) }));
    tokio::spawn(async move {
        request_with(&running, "POST", "/api/sales/export", Some(body), &[("X-Manage", &manage)]).await
    })
}

/// Whoever writes there waits, once it is full, for as long as it stays open.
fn endless_place(desk: &Desk, name: &str) -> impl FnOnce() -> File + Send + 'static {
    let place = desk.place(name);
    assert!(Command::new("mkfifo").arg(&place).status().unwrap().success());
    move || File::open(place).unwrap()
}

#[tokio::test(flavor = "multi_thread")]
async fn an_order_is_registered_while_a_file_is_written_to_a_place_that_does_not_end() {
    let desk = Desk::open().await;
    desk.running.db.call(|conn| conn.execute(FILL, [])).await.unwrap();
    let place = endless_place(&desk, "ventas.xlsx.partial");
    let export = start_export(&desk, "ventas.xlsx").await;
    let being_written = timeout(Duration::from_secs(20), spawn_blocking(place)).await.unwrap().unwrap();

    timeout(Duration::from_secs(5), desk.register(1)).await.expect("it doesn't wait");
    assert!(!export.is_finished(), "the file was still being written");

    drop(being_written);
    assert_eq!(code(&export.await.unwrap()), (409, "sales_export_failed"), "the place went away");
    assert_eq!(desk.world.files(), [""; 0]);
}
