//! The `/api/reservations` endpoints over real HTTP, and `reservations.changed`.
//! The rules themselves are tested in the other `reservation_*.rs`.

mod common;

use common::counter::*;
use serde_json::{Value, json};

const FIRST: &str = "/api/reservations/1";
const STATUS: &str = "/api/reservations/1/status";
const UNDO: &str = "/api/reservations/1/status/undo";
const DAY: &str = "/api/reservations?day=2026-12-26";
const MESA_4: (i64, &str) = (2, "Mesa 4");

/// What of a second reservation is refused once *Carla* has *Mesa 4* on the 26th
/// for dinner: the field that is different, its value, and the refusal.
const REFUSED_TO_TAKE: &[(&str, &str, (u16, &str))] = &[
    ("note", r#""""#, (409, "reservation_table_unavailable")),
    ("time", r#""17:00""#, (409, "reservation_outside_hours")),
    ("tableIds", "[999]", (404, "table_not_found")),
    ("day", r#""2026-02-30""#, (400, "bad_request")),
    ("day", r#""2026-12-20""#, (400, "bad_request")),
    ("time", r#""8pm""#, (400, "bad_request")),
    ("shift", r#""dinner""#, (400, "bad_request")),
    ("idempotencyKey", r#""b""#, (400, "bad_request")),
];

/// And of the changes of status.
const REFUSED_TO_MOVE: &[(&str, &str, (u16, &str))] = &[
    (STATUS, r#"{ "to": "arrived" }"#, (400, "bad_request")),
    (STATUS, r#"{ "to": "lost" }"#, (400, "bad_request")),
    (UNDO, r#"{ "from": "arrived" }"#, (409, "reservation_status_changed")),
    ("/api/reservations/999/status", r#"{ "to": "cancelled" }"#, (404, "reservation_not_found")),
];

#[tokio::test]
async fn a_reservation_is_taken_once_and_read_with_its_day() {
    let mut counter = Counter::open().await;
    let taken = counter.take(carla('a')).await;
    assert_eq!(counter.announced(), ["reservations.changed"]);
    assert_eq!(counter.send("POST", RESERVATIONS, carla('a')).await, (200, taken.clone()), "the same request again");
    assert_eq!(counter.announced(), [""; 0]);
    let day = counter.get(DAY).await;
    assert_eq!(day["reservations"], json!([taken]));
    assert_eq!(day["tables"][1], json!({ "id": 2, "name": "Mesa 4", "seats": 6, "heldBy": { "lunch": null, "dinner": 1 } }));
}

#[tokio::test]
async fn a_reservation_has_the_shape_of_the_design() {
    let counter = Counter::open().await;
    let mut taken = counter.take(carla('a')).await;
    assert!(taken["createdAt"].take().as_str().unwrap().ends_with('Z'));
    let expected = json!({
        "id": 1, "businessDay": "2026-12-26", "shift": "dinner", "startsAt": "2026-12-26T20:00", "outsideHours": false,
        "customerName": "Carla", "phone": "70712345", "people": 6, "note": "cumpleaños",
        "tables": [{ "id": MESA_4.0, "name": MESA_4.1, "seats": 6 }],
        "status": "booked", "version": 1, "createdAt": null, "createdBy": { "id": 2, "name": "Ana" },
    });
    assert_eq!(taken, expected);
}

#[tokio::test]
async fn a_day_has_the_shape_of_the_design() {
    let counter = Counter::open().await;
    let day = counter.get(RESERVATIONS).await;
    let shift = |starts: &str, ends: &str| json!({ "open": true, "starts": starts, "ends": ends });
    assert_eq!([&day["businessDay"], &day["today"], &day["lastDay"], &day["dayStart"]], ["2026-12-21", "2026-12-21", "2027-12-21", "04:00"]);
    assert_eq!(day["hours"], json!({ "lunch": shift("11:00", "16:00"), "dinner": shift("18:00", "23:00") }));
    assert_eq!((&day["ownHours"], &day["reservations"]), (&Value::Null, &json!([])));
}

#[tokio::test]
async fn a_reservation_is_changed_moved_and_undone() {
    let mut counter = Counter::open().await;
    counter.take(carla('a')).await;
    let (status, changed) = counter.send("PUT", FIRST, with(unchanged(1), "time", json!("21:00"))).await;
    assert_eq!((status, &changed["startsAt"], &changed["version"]), (200, &json!("2026-12-26T21:00"), &json!(2)));
    let (status, cancelled) = counter.send("POST", STATUS, json!({ "to": "cancelled" })).await;
    assert_eq!((status, &cancelled["status"]), (200, &json!("cancelled")));
    assert_eq!(counter.send("POST", UNDO, json!({ "from": "cancelled" })).await, (200, changed));
    assert_eq!(counter.announced(), ["reservations.changed"; 4]);
}

#[tokio::test]
async fn a_change_that_is_sent_again_is_saved_and_announced_once() {
    let mut counter = Counter::open().await;
    counter.take(carla('a')).await;
    counter.announced();
    let later = with(unchanged(1), "time", json!("21:00"));
    let (_, saved) = counter.send("PUT", FIRST, later.clone()).await;
    assert_eq!(counter.send("PUT", FIRST, later).await, (200, saved));
    assert_eq!(counter.announced(), ["reservations.changed"]);
}

#[tokio::test]
async fn what_changes_nothing_is_not_announced() {
    let mut counter = Counter::open().await;
    let taken = counter.take(carla('a')).await;
    counter.announced();
    assert_eq!(counter.send("PUT", FIRST, unchanged(1)).await, (200, taken.clone()));
    assert_eq!(counter.send("POST", STATUS, json!({ "to": "booked" })).await, (200, taken));
    assert_eq!(counter.announced(), [""; 0]);
}

/// Sends it, and checks that it is refused like that, not announced, and that the
/// day stays as it was.
async fn assert_refused(counter: &mut Counter, (method, path, body): (&str, &str, Value), expected: (u16, &str)) {
    let before = counter.get(DAY).await;
    counter.announced();
    let (status, code, _) = refusal(counter.send(method, path, body.clone()).await);
    assert_eq!((status, code.as_str()), expected, "{method} {path} {body}");
    assert_eq!((counter.get(DAY).await, counter.announced()), (before, vec![]));
}

#[tokio::test]
async fn each_refusal_to_take_one_has_its_status_and_code() {
    let mut counter = Counter::open().await;
    counter.take(carla('a')).await;
    for (field, value, expected) in REFUSED_TO_TAKE {
        let body = with(carla('b'), field, value.parse().unwrap());
        assert_refused(&mut counter, ("POST", RESERVATIONS, body), *expected).await;
    }
    assert_refused(&mut counter, ("POST", RESERVATIONS, with(carla('a'), "people", json!(2))), (409, "reservation_key_used")).await;
}

#[tokio::test]
async fn each_refusal_to_change_or_move_one_has_its_status_and_code() {
    let mut counter = Counter::open().await;
    counter.take(carla('a')).await;
    assert_refused(&mut counter, ("PUT", FIRST, with(unchanged(2), "people", json!(2))), (409, "reservation_changed")).await;
    assert_refused(&mut counter, ("PUT", "/api/reservations/999", unchanged(1)), (404, "reservation_not_found")).await;
    for (path, body, expected) in REFUSED_TO_MOVE {
        assert_refused(&mut counter, ("POST", path, body.parse().unwrap()), *expected).await;
    }
}

#[tokio::test]
async fn a_refusal_carries_what_the_window_needs() {
    let counter = Counter::open().await;
    let taken = counter.take(carla('a')).await;
    let data = async |body: Value| refusal(counter.send("POST", RESERVATIONS, body).await).2;
    assert_eq!(data(with(carla('b'), "tableIds", json!([2, 3]))).await, json!({ "tables": [{ "id": 2, "name": "Mesa 4", "seats": 6 }] }));
    assert_eq!(data(with(carla('a'), "people", json!(2))).await, json!({ "reservation": taken }));
    assert_eq!(data(with(carla('b'), "time", json!("17:00"))).await["hours"]["dinner"]["starts"], "18:00");
    let from_another_version = with(unchanged(2), "people", json!(2));
    assert_eq!(refusal(counter.send("PUT", FIRST, from_another_version).await).2, json!({ "reservation": taken }));
}

#[tokio::test]
async fn an_undo_that_is_too_late_and_a_change_after_arriving_say_so() {
    let counter = Counter::open().await;
    counter.take(carla('a')).await;
    counter.time.set("2026-12-26T20:00:00");
    counter.send("POST", STATUS, json!({ "to": "arrived" })).await;
    assert_eq!(refusal(counter.send("PUT", FIRST, unchanged(1)).await).1, "reservation_not_editable");
    counter.time.set("2026-12-26T20:00:31");
    assert_eq!(refusal(counter.send("POST", UNDO, json!({ "from": "arrived" })).await).1, "reservation_undo_expired");
}

async fn assert_needs_a_user(counter: &Counter, (method, path): (&str, &str), body: Value) {
    let refused = refusal(counter.nobody_sends(method, path, body).await);
    assert_eq!(refused, (403, "session_required".into(), Value::Null), "{path}");
}

#[tokio::test]
async fn every_change_needs_a_current_user() {
    let mut counter = Counter::open().await;
    counter.take(carla('a')).await;
    counter.announced();
    assert_needs_a_user(&counter, ("POST", RESERVATIONS), carla('b')).await;
    assert_needs_a_user(&counter, ("PUT", FIRST), unchanged(1)).await;
    assert_needs_a_user(&counter, ("POST", STATUS), json!({ "to": "cancelled" })).await;
    assert_needs_a_user(&counter, ("POST", UNDO), json!({ "from": "arrived" })).await;
    assert_eq!(counter.announced(), [""; 0]);
}

#[tokio::test]
async fn searching_needs_no_user_and_a_text() {
    let counter = Counter::open().await;
    let taken = counter.take(carla('a')).await;
    assert_eq!(counter.get("/api/reservations/search?text=712").await, json!({ "reservations": [taken], "more": false }));
    for path in ["/api/reservations/search?text=", "/api/reservations/search", "/api/reservations?day=2026-02-30"] {
        let (status, code, _) = refusal(counter.nobody_sends("GET", path, json!({})).await);
        assert_eq!((status, code.as_str()), (400, "bad_request"), "{path}");
    }
}

#[tokio::test]
async fn a_table_that_is_reserved_can_not_be_hidden() {
    let counter = Counter::open().await;
    counter.take(carla('a')).await;
    let hidden = counter.as_manager("PATCH", "/api/tables/2", json!({ "active": false }));
    assert_eq!(refusal(hidden.await), (409, "table_has_reservations".into(), json!({ "day": "2026-12-26" })));
}
