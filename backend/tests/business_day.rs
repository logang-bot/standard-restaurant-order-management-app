//! business-day spec: announcing a new business day.

mod common;

use std::time::Duration;

use backend::{Config, start};
use common::*;
use serde_json::json;
use tokio::sync::broadcast::error::TryRecvError;

const CHECK: Duration = Duration::from_millis(20);

/// Starts at `from`, sets the clock to each time of `then` in turn, and
/// returns the days announced.
async fn announced(from: &str, then: &[&str]) -> Vec<serde_json::Value> {
    let world = World::new();
    let time = SetTime::new(from);
    let running = start(Config {
        clock: time.clock(),
        business_day_check_interval: CHECK,
        ..world.config()
    })
    .await
    .unwrap();
    let (_, mut events) = running.events.subscribe();
    for local in then {
        time.set(local);
        // Several checks, to catch a repeated event.
        tokio::time::sleep(CHECK * 10).await;
    }
    let mut days = Vec::new();
    loop {
        match events.try_recv() {
            Ok(event) if event.kind == "business_day.changed" => days.push(event.data.clone()),
            Ok(_) => {}
            Err(TryRecvError::Empty) => return days,
            Err(err) => panic!("{err}"),
        }
    }
}

#[tokio::test]
async fn crossing_the_boundary_is_announced_once() {
    let days = announced("2026-12-21T03:59:00", &["2026-12-21T04:00:00", "2026-12-21T04:01:00"]).await;
    assert_eq!(days, [json!({ "businessDay": "2026-12-21" })]);
}

#[tokio::test]
async fn waking_up_after_the_boundary_is_announced_once() {
    let days = announced("2026-12-20T23:00:00", &["2026-12-21T08:00:00"]).await;
    assert_eq!(days, [json!({ "businessDay": "2026-12-21" })]);
}

#[tokio::test]
async fn the_same_day_is_not_announced() {
    let days = announced(
        "2026-12-20T10:00:00",
        &["2026-12-20T23:00:00", "2026-12-21T00:30:00", "2026-12-21T03:59:00"],
    )
    .await;
    assert!(days.is_empty(), "{days:?}");
}
