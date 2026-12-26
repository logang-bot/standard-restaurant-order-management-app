//! restaurant-settings spec: the restaurant's name over real HTTP, and
//! `restaurant.changed`.

mod common;

use backend::Running;
use common::*;
use serde_json::{Value, json};

const PATH: &str = "/api/restaurant";

async fn get(running: &Running) -> Value {
    let (status, body) = request_with(running, "GET", PATH, None, &[]).await;
    assert_eq!(status, 200);
    body
}

async fn put(running: &Running, body: Value) -> (u16, Value) {
    request(running, "PUT", PATH, Some(body)).await
}

#[tokio::test]
async fn the_name_is_saved_trimmed_and_kept_after_a_refusal() {
    let world = World::new();
    let running = world.start().await;
    assert_eq!(get(&running).await, json!({ "name": null, "hasData": false }));

    let (_, mut events) = running.events.subscribe();
    let saved = json!({ "name": "Pensión Doña Rosa", "hasData": false });
    assert_eq!(put(&running, json!({ "name": "  Pensión Doña Rosa  " })).await, (200, saved.clone()));
    assert_eq!(get(&running).await, saved);
    let event = events.try_recv().unwrap();
    assert_eq!((event.kind.as_str(), &event.data), ("restaurant.changed", &json!({})));

    for wrong in [
        json!({ "name": "" }),
        json!({ "name": "  " }),
        json!({ "name": "a".repeat(61) }),
        json!({ "name": null }),
        json!({ "name": 7 }),
        json!({}),
        json!({ "name": "Sabor", "nombre": "Sabor" }),
    ] {
        let (status, body) = put(&running, wrong.clone()).await;
        assert_eq!((status, &body["error"]["code"]), (400, &json!("bad_request")), "{wrong}");
    }
    let (status, body) = request_with(&running, "PUT", PATH, Some(json!({ "name": "Sabor" })), &[]).await;
    assert_eq!((status, &body["error"]["code"]), (403, &json!("manage_locked")));
    assert_eq!(get(&running).await, saved);
    assert!(events.try_recv().is_err(), "a refused change is not announced");
}

#[tokio::test]
async fn a_name_and_a_folder_are_not_data() {
    let world = World::new();
    let running = world.start_configured().await;
    put(&running, json!({ "name": "Sabor" })).await;
    assert_eq!(get(&running).await["hasData"], false);
    assert!(running.backups.take_backup().await.unwrap().source_empty);

    let category = json!({ "name": "Sopas", "color": "red" });
    assert_eq!(request(&running, "POST", "/api/menu/categories", Some(category)).await.0, 201);
    assert_eq!(get(&running).await["hasData"], true);
}

#[tokio::test]
async fn an_employee_is_data() {
    let world = World::new();
    let running = world.start().await;
    let marcelo = json!({ "name": "Marcelo", "role": "manager", "pin": "1111" });
    assert_eq!(request(&running, "POST", "/api/employees", Some(marcelo)).await.0, 201);
    assert_eq!(get(&running).await, json!({ "name": null, "hasData": true }));
}

#[tokio::test]
async fn a_restore_brings_back_the_name_of_the_backup() {
    let world = World::new();
    let running = world.start_configured().await;
    put(&running, json!({ "name": "Sabor" })).await;
    let backup = running.backups.take_backup().await.unwrap();
    put(&running, json!({ "name": "Otro" })).await;
    running.backups.restore(&backup.name).await.unwrap();
    world.wait_for_restart(1).await;
    assert_eq!(get(&world.start().await).await["name"], "Sabor");
}
