//! The `/api/tables` endpoints over real HTTP, and `tables.changed`. The rules
//! themselves are tested in `dining_tables.rs`.

mod common;

use backend::Running;
use common::*;
use serde_json::{Value, json};

const TABLES: &str = "/api/tables";

/// Requests that are refused once there are *Mesa 4* and *Terraza*, with the
/// status and the code of each refusal.
const REFUSED: &[(&str, &str, &str, (u16, &str))] = &[
    ("POST", TABLES, r#"{ "name": "TERRAZA", "seats": 2 }"#, (409, "table_name_taken")),
    ("PATCH", "/api/tables/1", r#"{ "name": "terraza" }"#, (409, "table_name_taken")),
    ("POST", TABLES, r#"{ "name": " ", "seats": 2 }"#, (400, "bad_request")),
    ("POST", TABLES, r#"{ "name": "Patio" }"#, (400, "bad_request")),
    ("POST", TABLES, r#"{ "name": "Patio", "seats": 2.5 }"#, (400, "bad_request")),
    ("POST", TABLES, r#"{ "name": "Patio", "seats": 51 }"#, (400, "bad_request")),
    ("PATCH", "/api/tables/1", r#"{ "color": "red" }"#, (400, "bad_request")),
    ("PATCH", "/api/tables/999", r#"{ "seats": 2 }"#, (404, "table_not_found")),
    ("POST", "/api/tables/999/move", r#"{ "beforeId": null }"#, (404, "table_not_found")),
    ("POST", "/api/tables/1/move", r#"{ "beforeId": 999 }"#, (400, "bad_request")),
    ("POST", "/api/tables/1/move", "{}", (400, "bad_request")),
];

async fn post(running: &Running, path: &str, body: Value) -> (u16, Value) {
    request(running, "POST", path, Some(body)).await
}

/// *Mesa 4* (1) and *Terraza* (2), of 6 seats.
async fn furnished() -> (World, Running) {
    let world = World::new();
    let running = world.start().await;
    for (id, name) in [(1, "Mesa 4"), (2, "Terraza")] {
        let answer = post(&running, TABLES, json!({ "name": name, "seats": 6 })).await;
        assert_eq!(answer, (201, json!({ "id": id })));
    }
    (world, running)
}

async fn tables(running: &Running) -> Value {
    let (status, body) = request_with(running, "GET", TABLES, None, &[]).await;
    assert_eq!(status, 200, "reading needs neither access nor a user");
    body
}

fn table(id: i64, name: &str, seats: i64, active: bool) -> Value {
    json!({ "id": id, "name": name, "seats": seats, "active": active })
}

#[tokio::test]
async fn tables_are_created_changed_moved_and_hidden() {
    let (_world, running) = furnished().await;
    let ok = |id: i64| (200, json!({ "id": id }));
    assert_eq!(request(&running, "PATCH", "/api/tables/1", Some(json!({ "seats": 4 }))).await, ok(1));
    assert_eq!(request(&running, "PATCH", "/api/tables/1", Some(json!({ "active": false }))).await, ok(1));
    assert_eq!(post(&running, "/api/tables/2/move", json!({ "beforeId": 1 })).await, ok(2));
    assert_eq!(tables(&running).await, json!({ "tables": [table(2, "Terraza", 6, true), table(1, "Mesa 4", 4, false)] }));
    assert_eq!(post(&running, "/api/tables/2/move", json!({ "beforeId": null })).await, ok(2));
    assert_eq!(tables(&running).await["tables"][1]["name"], "Terraza");
}

#[tokio::test]
async fn a_refusal_says_why_and_changes_nothing() {
    let (_world, running) = furnished().await;
    let before = tables(&running).await;
    for (method, path, body, (status, code)) in REFUSED {
        let (got, answer) = request(&running, method, path, Some(body.parse().unwrap())).await;
        assert_eq!((got, answer["error"]["code"].as_str()), (*status, Some(*code)), "{method} {path} {body}");
    }
    assert_eq!(tables(&running).await, before);
}

#[tokio::test]
async fn each_saved_change_is_announced_once() {
    let (_world, running) = furnished().await;
    let mut events = running.events.subscribe().1;
    post(&running, TABLES, json!({ "name": "Patio", "seats": 2 })).await;
    request(&running, "PATCH", "/api/tables/3", Some(json!({ "seats": 4 }))).await;
    post(&running, "/api/tables/3/move", json!({ "beforeId": 1 })).await;
    let announced: Vec<_> = std::iter::from_fn(|| events.try_recv().ok()).map(|event| (event.kind.clone(), event.data.clone())).collect();
    assert_eq!(announced, vec![("tables.changed".to_owned(), json!({})); 3]);
}

#[tokio::test]
async fn a_refusal_is_not_announced() {
    let (_world, running) = furnished().await;
    let mut events = running.events.subscribe().1;
    for (method, path, body, _) in REFUSED {
        request(&running, method, path, Some(body.parse().unwrap())).await;
    }
    assert!(events.try_recv().is_err());
}
