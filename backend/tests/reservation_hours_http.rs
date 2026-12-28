//! The endpoints of the hours of the reservations. The rules themselves are
//! tested in `reservation_hours.rs`.

mod common;

use common::counter::*;
use serde_json::{Value, json};

const USUAL: &str = "/api/reservations/settings";
const THE_26TH: &str = "/api/reservations/days/2026-12-26/hours";

fn hours(dinner_is_on: bool) -> Value {
    json!({
        "lunch": { "open": true, "starts": "11:00", "ends": "16:00" },
        "dinner": { "open": dinner_is_on, "starts": "18:00", "ends": "23:00" },
    })
}

#[tokio::test]
async fn a_day_gets_its_own_hours_and_the_usual_ones_again() {
    let mut counter = Counter::open().await;
    assert_eq!(counter.send("PUT", THE_26TH, json!({ "hours": hours(false) })).await, (204, Value::Null));
    let day = counter.get("/api/reservations?day=2026-12-26").await;
    assert_eq!((&day["hours"], &day["ownHours"]["changedBy"]), (&hours(false), &json!({ "id": 2, "name": "Ana" })));
    assert_eq!(counter.send("PUT", THE_26TH, json!({ "hours": null })).await.0, 204);
    assert_eq!(counter.get("/api/reservations?day=2026-12-26").await["ownHours"], Value::Null);
    assert_eq!(counter.announced(), ["reservations.changed"; 2]);
    assert_eq!(counter.send("PUT", THE_26TH, json!({ "hours": null })).await.0, 204);
    assert_eq!(counter.announced(), [""; 0], "nothing to change");
}

#[tokio::test]
async fn a_day_that_leaves_some_out_is_saved_once_the_number_is_confirmed() {
    let mut counter = Counter::open().await;
    counter.take(carla('a')).await;
    counter.announced();
    let refused = refusal(counter.send("PUT", THE_26TH, json!({ "hours": hours(false) })).await);
    assert_eq!(refused, (409, "hours_leave_reservations_out".into(), json!({ "count": 1, "day": "2026-12-26" })));
    assert_eq!(counter.announced(), [""; 0]);
    assert_eq!(counter.send("PUT", THE_26TH, json!({ "hours": hours(false), "confirmed": 1 })).await.0, 204);
    assert_eq!(counter.announced(), ["reservations.changed"]);
}

#[tokio::test]
async fn the_usual_hours_are_read_by_anyone_and_changed_by_a_manager() {
    let mut counter = Counter::open().await;
    assert_eq!(counter.get(USUAL).await, json!({ "dayStart": "04:00", "hours": hours(true) }));
    let as_ana = counter.send("PUT", USUAL, json!({ "hours": hours(false) })).await;
    assert_eq!(refusal(as_ana), (403, "manage_locked".into(), Value::Null));
    assert_eq!(counter.as_manager("PUT", USUAL, json!({ "hours": hours(false) })).await.0, 204);
    assert_eq!(counter.get(USUAL).await, json!({ "dayStart": "04:00", "hours": hours(false) }));
    assert_eq!(counter.announced(), ["reservations.changed"]);
}

#[tokio::test]
async fn the_usual_hours_that_leave_some_out_need_the_number_too() {
    let counter = Counter::open().await;
    counter.take(carla('a')).await;
    let refused = refusal(counter.as_manager("PUT", USUAL, json!({ "hours": hours(false) })).await);
    assert_eq!(refused, (409, "hours_leave_reservations_out".into(), json!({ "count": 1, "day": "2026-12-26" })));
    assert_eq!(counter.as_manager("PUT", USUAL, json!({ "hours": hours(false), "confirmed": 1 })).await.0, 204);
}

async fn assert_bad_request(path: &str, body: Value) {
    let (status, code, _) = refusal(Counter::open().await.send("PUT", path, body).await);
    assert_eq!((status, code.as_str()), (400, "bad_request"), "{path}");
}

#[tokio::test]
async fn hours_that_are_not_valid_are_refused() {
    let backwards = with(hours(true), "lunch", json!({ "open": true, "starts": "16:00", "ends": "11:00" }));
    assert_bad_request(THE_26TH, json!({ "hours": backwards })).await;
    assert_bad_request(THE_26TH, json!({ "hours": { "lunch": null } })).await;
    assert_bad_request(THE_26TH, json!({})).await;
}

#[tokio::test]
async fn the_hours_of_a_past_day_or_of_no_day_are_refused() {
    assert_bad_request("/api/reservations/days/2026-12-20/hours", json!({ "hours": hours(false) })).await;
    assert_bad_request("/api/reservations/days/2026-02-30/hours", json!({ "hours": hours(false) })).await;
}

#[tokio::test]
async fn the_hours_of_a_day_need_a_current_user() {
    let counter = Counter::open().await;
    let refused = refusal(counter.nobody_sends("PUT", THE_26TH, json!({ "hours": hours(false) })).await);
    assert_eq!(refused, (403, "session_required".into(), Value::Null));
}
