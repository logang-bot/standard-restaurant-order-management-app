//! The `/api/menu` endpoints over real HTTP, and `menu.changed` over a real
//! WebSocket. The rules themselves are tested in `menu.rs`.

mod common;

use std::time::Duration;

use backend::{Config, Running, start};
use common::*;
use futures_util::StreamExt;
use serde_json::{Value, json};
use tokio_tungstenite::tungstenite::Message;

const CATEGORIES: &str = "/api/menu/categories";
const ITEMS: &str = "/api/menu/items";

async fn started() -> (World, Running) {
    let world = World::new();
    let config = Config { clock: SetTime::new("2026-12-21T02:00:00").clock(), ..world.config() };
    let running = start(config).await.unwrap();
    (world, running)
}

/// Categories 1 *Platos* and 2 *Sopas*; items 1 *Silpancho* and 2 *Pique* in
/// *Platos*, 3 *Chairo* in *Sopas*.
async fn started_with_menu() -> (World, Running) {
    let (world, running) = started().await;
    for (name, color) in [("Platos", "red"), ("Sopas", "mustard")] {
        let body = json!({ "name": name, "color": color });
        assert_eq!(request(&running, "POST", CATEGORIES, Some(body)).await.0, 201);
    }
    for (name, category) in [("Silpancho", 1), ("Pique", 1), ("Chairo", 2)] {
        let body = json!({ "name": name, "categoryId": category, "priceCentavos": 3500 });
        assert_eq!(request(&running, "POST", ITEMS, Some(body)).await.0, 201);
    }
    (world, running)
}

async fn menu(running: &Running) -> Value {
    let (status, body) = request(running, "GET", "/api/menu", None).await;
    assert_eq!(status, 200);
    body
}

fn names(list: &Value) -> Vec<&str> {
    list.as_array().unwrap().iter().map(|entry| entry["name"].as_str().unwrap()).collect()
}

#[tokio::test]
async fn a_new_database_has_an_empty_menu() {
    let (_world, running) = started().await;
    assert_eq!(
        menu(&running).await,
        json!({ "businessDay": "2026-12-20", "categories": [], "items": [] })
    );
}

#[tokio::test]
async fn categories_are_created_changed_and_moved() {
    let (_world, running) = started_with_menu().await;
    let (status, body) =
        request(&running, "POST", CATEGORIES, Some(json!({ "name": "Postres", "color": "pink" }))).await;
    assert_eq!((status, &body["id"]), (201, &json!(3)));
    assert_eq!(names(&body["menu"]["categories"]), ["Platos", "Sopas", "Postres"]);

    let changes = json!({ "name": "Dulces", "color": "purple", "active": false });
    let (status, body) = request(&running, "PATCH", "/api/menu/categories/3", Some(changes)).await;
    assert_eq!((status, &body["id"]), (200, &json!(3)));
    assert_eq!(
        body["menu"]["categories"][2],
        json!({ "id": 3, "name": "Dulces", "color": "purple", "active": false })
    );

    let path = "/api/menu/categories/3/move";
    let (status, body) = request(&running, "POST", path, Some(json!({ "beforeId": 1 }))).await;
    assert_eq!((status, &body["id"]), (200, &json!(3)));
    assert_eq!(names(&body["menu"]["categories"]), ["Dulces", "Platos", "Sopas"]);
    let (_, body) = request(&running, "POST", path, Some(json!({ "beforeId": null }))).await;
    assert_eq!(names(&body["menu"]["categories"]), ["Platos", "Sopas", "Dulces"]);
    assert_eq!(menu(&running).await, body["menu"]);
}

#[tokio::test]
async fn items_are_created_changed_and_moved() {
    let (_world, running) = started_with_menu().await;
    let new = json!({
        "name": "Majadito", "categoryId": 1, "priceCentavos": 3000, "description": "Con huevo.",
        "shortName": "Maj.", "popular": true, "soldOut": true,
    });
    let (status, body) = request(&running, "POST", ITEMS, Some(new)).await;
    assert_eq!((status, &body["id"]), (201, &json!(4)));
    assert_eq!(
        body["menu"]["items"][2],
        json!({
            "id": 4, "categoryId": 1, "name": "Majadito", "priceCentavos": 3000,
            "description": "Con huevo.", "shortName": "Maj.", "popular": true, "soldOut": true,
            "active": true,
        })
    );

    let changes = json!({ "soldOut": false, "active": false });
    let (status, body) = request(&running, "PATCH", "/api/menu/items/4", Some(changes)).await;
    assert_eq!((status, &body["id"]), (200, &json!(4)));
    let item = &body["menu"]["items"][2];
    assert_eq!((&item["soldOut"], &item["active"], &item["popular"]), (&json!(false), &json!(false), &json!(true)));

    let path = "/api/menu/items/4/move";
    let (status, body) = request(&running, "POST", path, Some(json!({ "beforeId": 2 }))).await;
    assert_eq!(status, 200);
    assert_eq!(names(&body["menu"]["items"]), ["Silpancho", "Majadito", "Pique", "Chairo"]);
    let (_, body) = request(&running, "POST", path, Some(json!({ "beforeId": null }))).await;
    assert_eq!(names(&body["menu"]["items"]), ["Silpancho", "Pique", "Majadito", "Chairo"]);
    assert_eq!(menu(&running).await, body["menu"]);
}

#[tokio::test]
async fn refusals_have_their_code_and_status_and_change_nothing() {
    let (_world, running) = started_with_menu().await;
    let hidden = json!({ "name": "Desayunos", "color": "blue" });
    request(&running, "POST", CATEGORIES, Some(hidden)).await;
    request(&running, "PATCH", "/api/menu/categories/3", Some(json!({ "active": false }))).await;
    let before = menu(&running).await;

    let item = |name: &str, category: i64, price: Value| {
        json!({ "name": name, "categoryId": category, "priceCentavos": price })
    };
    let cases = [
        ("POST", CATEGORIES, json!({ "name": "PLATOS", "color": "red" }), 409, "category_name_taken"),
        ("PATCH", "/api/menu/categories/2", json!({ "name": "platos" }), 409, "category_name_taken"),
        ("PATCH", "/api/menu/categories/1", json!({ "active": false }), 409, "category_has_visible_items"),
        ("PATCH", "/api/menu/categories/9", json!({ "active": false }), 404, "menu_entry_not_found"),
        ("POST", "/api/menu/categories/9/move", json!({ "beforeId": null }), 404, "menu_entry_not_found"),
        ("POST", ITEMS, item("silpancho", 1, json!(100)), 409, "item_name_taken"),
        ("POST", ITEMS, item("Api", 3, json!(100)), 409, "category_hidden"),
        ("POST", ITEMS, item("Api", 9, json!(100)), 404, "menu_entry_not_found"),
        ("PATCH", "/api/menu/items/2", json!({ "name": "Silpancho" }), 409, "item_name_taken"),
        ("PATCH", "/api/menu/items/2", json!({ "categoryId": 3 }), 409, "category_hidden"),
        ("PATCH", "/api/menu/items/999", json!({ "popular": true }), 404, "menu_entry_not_found"),
        ("POST", "/api/menu/items/999/move", json!({ "beforeId": null }), 404, "menu_entry_not_found"),
        // Out of range, or not what the endpoint takes.
        ("POST", CATEGORIES, json!({ "name": " ", "color": "red" }), 400, "bad_request"),
        ("POST", CATEGORIES, json!({ "name": "Postres", "color": "teal" }), 400, "bad_request"),
        ("POST", CATEGORIES, json!({ "name": "Postres" }), 400, "bad_request"),
        ("POST", CATEGORIES, json!({ "name": "Postres", "color": "red", "icon": "x" }), 400, "bad_request"),
        ("PATCH", "/api/menu/categories/1", json!({ "colour": "red" }), 400, "bad_request"),
        ("PATCH", "/api/menu/categories/abc", json!({ "color": "red" }), 400, "bad_request"),
        ("POST", ITEMS, item("Api", 1, json!(0)), 400, "bad_request"),
        ("POST", ITEMS, item("Api", 1, json!(12.5)), 400, "bad_request"),
        ("PATCH", "/api/menu/items/1", json!({ "price": 100 }), 400, "bad_request"),
        ("POST", "/api/menu/items/1/move", json!({}), 400, "bad_request"),
        ("POST", "/api/menu/items/1/move", json!({ "beforeId": 3 }), 400, "bad_request"),
        ("POST", "/api/menu/items/1/move", json!({ "beforeId": 2, "afterId": 1 }), 400, "bad_request"),
        ("POST", "/api/menu/categories/1/move", json!({}), 400, "bad_request"),
        ("POST", "/api/menu/categories/1/move", json!({ "beforeId": 9 }), 400, "bad_request"),
    ];
    for (method, path, body, status, code) in cases {
        let (got, answer) = request(&running, method, path, Some(body.clone())).await;
        assert_eq!((got, answer["error"]["code"].as_str()), (status, Some(code)), "{method} {path} {body}");
    }
    assert_eq!(menu(&running).await, before);
}

#[tokio::test]
async fn nothing_can_be_deleted() {
    let (_world, running) = started_with_menu().await;
    let before = menu(&running).await;
    for path in ["/api/menu", "/api/menu/items/1", "/api/menu/categories/1", ITEMS, CATEGORIES] {
        let (status, body) = request(&running, "DELETE", path, None).await;
        assert_eq!((status, body["error"]["code"].as_str()), (404, Some("not_found")), "{path}");
    }
    assert_eq!(menu(&running).await, before);
}

#[tokio::test]
async fn every_endpoint_needs_the_token() {
    let (_world, running) = started_with_menu().await;
    let stranger = Running { token: "wrong".into(), ..running.clone() };
    for (method, path) in [
        ("GET", "/api/menu"),
        ("POST", CATEGORIES),
        ("PATCH", "/api/menu/categories/1"),
        ("POST", "/api/menu/categories/1/move"),
        ("POST", ITEMS),
        ("PATCH", "/api/menu/items/1"),
        ("POST", "/api/menu/items/1/move"),
    ] {
        let (status, body) = request(&stranger, method, path, Some(json!({}))).await;
        assert_eq!((status, body["error"]["code"].as_str()), (401, Some("unauthorized")), "{path}");
    }
}

#[tokio::test]
async fn each_saved_change_is_announced_once_and_a_refused_one_is_not() {
    let (_world, running) = started_with_menu().await;
    let url = format!("ws://{}/api/events?token={}", running.addr, running.token);
    let (mut client, _) = tokio_tungstenite::connect_async(url).await.unwrap();
    let mut next = async || loop {
        let message = tokio::time::timeout(Duration::from_secs(5), client.next()).await;
        if let Message::Text(text) = message.unwrap().unwrap().unwrap() {
            return serde_json::from_str::<Value>(&text).unwrap();
        }
    };
    let hello = next().await;
    let seq = hello["seq"].as_u64().unwrap();

    let refused = json!({ "name": "Pique" });
    assert_eq!(request(&running, "PATCH", "/api/menu/items/1", Some(refused)).await.0, 409);
    assert_eq!(running.events.last_seq(), seq, "a refused change publishes nothing");

    let changes = [
        ("POST", CATEGORIES, json!({ "name": "Postres", "color": "pink" })),
        ("PATCH", "/api/menu/categories/3", json!({ "color": "blue" })),
        ("POST", "/api/menu/categories/3/move", json!({ "beforeId": 1 })),
        ("POST", ITEMS, json!({ "name": "Flan", "categoryId": 3, "priceCentavos": 900 })),
        ("PATCH", "/api/menu/items/1", json!({ "priceCentavos": 3600 })),
        ("POST", "/api/menu/items/1/move", json!({ "beforeId": null })),
    ];
    for (n, (method, path, body)) in (1..).zip(changes) {
        assert!(request(&running, method, path, Some(body)).await.0 < 300, "{path}");
        let expected = json!({ "seq": seq + n, "type": "menu.changed", "data": {} });
        assert_eq!(next().await, expected, "{path}");
        assert_eq!(running.events.last_seq(), seq + n, "exactly one event");
    }
}
