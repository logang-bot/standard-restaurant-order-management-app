//! The `/api/orders` endpoints over real HTTP, marking a dish sold out from
//! the order view, and what each of them announces. The rules themselves are
//! tested in `orders.rs`.

mod common;

use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

use backend::events::Event;
use backend::{Config, Running, start};
use common::*;
use serde_json::{Value, json};
use tokio::sync::broadcast::Receiver;

const ORDERS: &str = "/api/orders";
const SETTINGS: &str = "/api/orders/settings";

const SILPANCHO: i64 = 1;
const API: i64 = 2;
const CHAIRO: i64 = 3;

/// The backend with *Silpancho* at Bs 35,00, *Api* at Bs 6,50 and *Chairo* at
/// Bs 18,00, the manager *Marcelo* (1) and the receptionist *Ana* (2), who is
/// signed in.
struct Counter {
    world: World,
    time: SetTime,
    running: Running,
    session: String,
    events: Receiver<Arc<Event>>,
}

impl Counter {
    async fn open() -> Self {
        let world = World::new();
        let time = SetTime::new("2026-12-26T12:00:00");
        let running = start(Config { clock: time.clock(), ..world.config() }).await.unwrap();
        let create = async |path: &str, body: Value| {
            let (status, answer) = request(&running, "POST", path, Some(body)).await;
            assert_eq!(status, 201, "{answer}");
        };
        create("/api/menu/categories", json!({ "name": "Platos", "color": "red" })).await;
        for (name, price) in [("Silpancho", 3500), ("Api", 650), ("Chairo", 1800)] {
            create("/api/menu/items", json!({ "name": name, "categoryId": 1, "priceCentavos": price })).await;
        }
        create("/api/employees", json!({ "name": "Marcelo", "role": "manager", "pin": "1111" })).await;
        create("/api/employees", json!({ "name": "Ana", "role": "receptionist" })).await;
        let session = running.access.sign_in(2, None, None).await.unwrap().token;
        let events = running.events.subscribe().1;
        Self { world, time, running, session, events }
    }

    /// A request as *Ana*, without manager access.
    async fn send(&self, method: &str, path: &str, body: Value) -> (u16, Value) {
        request_with(&self.running, method, path, Some(body), &[("X-Session", &self.session)]).await
    }

    async fn register(&self, body: Value) -> Value {
        let (status, order) = self.send("POST", ORDERS, body).await;
        assert_eq!(status, 201, "{order}");
        order
    }

    async fn list(&self) -> Value {
        let (status, body) = request_with(&self.running, "GET", ORDERS, None, &[]).await;
        assert_eq!(status, 200, "without a current user");
        body
    }

    /// The kinds of the events since the last time.
    fn announced(&mut self) -> Vec<String> {
        std::iter::from_fn(|| self.events.try_recv().ok()).map(|event| event.kind.clone()).collect()
    }
}

/// A request to register one dish, with a key of its own.
fn order(customer: &str, item: i64, quantity: i64) -> Value {
    static KEYS: AtomicUsize = AtomicUsize::new(1);
    let price = [0, 3500, 650, 1800][item as usize];
    json!({
        "idempotencyKey": format!("{:032x}", KEYS.fetch_add(1, Ordering::Relaxed)),
        "customerName": customer,
        "service": "dine_in",
        "lines": [{ "itemId": item, "quantity": quantity, "note": "" }],
        "totalCentavos": price * quantity,
    })
}

/// The request that edits `order` without changing anything.
fn edit(order: &Value) -> Value {
    let lines: Vec<Value> = order["lines"]
        .as_array()
        .unwrap()
        .iter()
        .map(|line| json!({ "itemId": line["itemId"], "quantity": line["quantity"], "note": line["note"] }))
        .collect();
    json!({
        "version": order["version"],
        "customerName": order["customerName"],
        "service": order["service"],
        "lines": lines,
        "totalCentavos": order["totalCentavos"],
    })
}

fn with(mut body: Value, field: &str, value: Value) -> Value {
    body[field] = value;
    body
}

fn code(body: &Value) -> &str {
    body["error"]["code"].as_str().unwrap_or("none")
}

fn path(order: &Value) -> String {
    format!("{ORDERS}/{}", order["id"])
}

// --- 4.1 routes and event ---

#[tokio::test]
async fn an_order_is_registered_once_edited_and_undone() {
    let mut counter = Counter::open().await;
    let request = order("Carla", SILPANCHO, 2);
    let (status, first) = counter.send("POST", ORDERS, request.clone()).await;
    assert_eq!(status, 201, "{first}");
    assert_eq!((&first["number"], &first["createdBy"]), (&json!(1), &json!({ "id": 2, "name": "Ana" })));
    assert_eq!(counter.announced(), ["orders.changed"]);
    assert_eq!(
        counter.list().await,
        json!({ "businessDay": "2026-12-26", "duplicateMinutes": 15, "queueOrder": "ready_first", "orders": [first] })
    );

    assert_eq!(counter.send("POST", ORDERS, request).await, (200, first.clone()), "the same request again");
    assert_eq!(counter.send("PUT", &path(&first), edit(&first)).await, (200, first.clone()), "no changes");
    assert_eq!(counter.announced(), [""; 0]);

    let changes = with(edit(&first), "service", json!("takeaway"));
    let (status, edited) = counter.send("PUT", &path(&first), changes.clone()).await;
    assert_eq!((status, &edited["service"], &edited["version"]), (200, &json!("takeaway"), &json!(2)));
    assert_eq!(counter.announced(), ["orders.changed"]);
    assert_eq!(counter.send("PUT", &path(&first), changes).await, (200, edited.clone()), "the same changes again");
    assert_eq!(counter.announced(), [""; 0]);

    let second = counter.register(order("Luz", API, 1)).await;
    counter.announced();
    let undo = format!("{}/undo", path(&second));
    let (status, undone) = counter.send("POST", &undo, json!({})).await;
    assert_eq!((status, &undone["status"], &undone["undone"]), (200, &json!("cancelled"), &json!(true)));
    assert_eq!(counter.announced(), ["orders.changed"]);
    assert_eq!(counter.send("POST", &undo, json!({})).await, (200, undone.clone()), "undone again");
    assert_eq!(counter.announced(), [""; 0]);
    assert_eq!(counter.list().await["orders"], json!([undone, edited]));
}

#[tokio::test]
async fn each_refusal_has_its_status_code_and_data_and_is_not_announced() {
    let mut counter = Counter::open().await;
    let request = order("Carla", SILPANCHO, 2);
    let carla = counter.register(request.clone()).await;
    let edited = {
        let luz = counter.register(order("Luz", API, 1)).await;
        counter.send("PUT", &path(&luz), with(edit(&luz), "service", json!("takeaway"))).await.1
    };
    let moved = counter.register(order("Rosa", API, 2)).await;
    let (status, _) = counter.send("POST", &format!("{}/status", path(&moved)), json!({ "to": "preparing" })).await;
    assert_eq!(status, 200);
    let sold_out = format!("/api/menu/items/{CHAIRO}/sold-out");
    assert_eq!(counter.send("PUT", &sold_out, json!({ "soldOut": true })).await.0, 200);
    counter.announced();

    let post = |body: Value| ("POST", ORDERS.to_owned(), body);
    let put = |order: &Value, body: Value| ("PUT", path(order), body);
    let undo = |order: &Value| ("POST", format!("{}/undo", path(order)), json!({}));
    let unknown = json!({ "id": 999 });
    for ((method, path, body), status, expected, data) in [
        (post(json!({})), 400, "bad_request", None),
        (post(order("", API, 1)), 400, "bad_request", None),
        (post(with(order("Ñata", API, 5), "service", json!("delivery"))), 400, "bad_request", None),
        (post(order("carla", API, 5)), 409, "order_duplicate", Some(json!({ "order": carla, "match": "customer" }))),
        (post(order("Ñata", SILPANCHO, 2)), 409, "order_duplicate", Some(json!({ "order": carla, "match": "items" }))),
        (post(with(request, "customerName", json!("Karla"))), 409, "order_key_used", Some(json!({ "order": carla }))),
        (post(order("Ñata", CHAIRO, 1)), 409, "order_item_unavailable", None),
        (post(with(order("Ñata", API, 5), "totalCentavos", json!(1))), 409, "order_total_changed", None),
        (post(with(order("Ñata", API, 5), "lines", json!([{ "itemId": 999, "quantity": 1 }]))), 404, "menu_entry_not_found", None),
        (put(&moved, edit(&moved)), 409, "order_not_editable", None),
        (put(&edited, with(with(edit(&edited), "version", json!(1)), "customerName", json!("Lucía"))), 409, "order_changed", None),
        (put(&unknown, edit(&carla)), 404, "order_not_found", None),
        (put(&carla, json!({})), 400, "bad_request", None),
        (undo(&moved), 409, "order_not_editable", None),
        (undo(&unknown), 404, "order_not_found", None),
        (("PUT", format!("{ORDERS}/x"), edit(&carla)), 400, "bad_request", None),
    ] {
        let (found, answer) = counter.send(method, &path, body.clone()).await;
        assert_eq!((found, code(&answer)), (status, expected), "{method} {path} {body}");
        assert_eq!(answer["error"].get("data").cloned(), data, "{method} {path} {body}");
    }
    counter.time.set("2026-12-26T12:00:31");
    let (status, answer) = counter.send("POST", &format!("{}/undo", path(&carla)), json!({})).await;
    assert_eq!((status, code(&answer)), (409, "order_undo_expired"));

    assert_eq!(counter.announced(), [""; 0]);
    assert_eq!(counter.list().await["orders"].as_array().unwrap().len(), 3);
}

#[tokio::test]
async fn changing_orders_and_sold_out_needs_a_current_user() {
    let mut counter = Counter::open().await;
    let carla = counter.register(order("Carla", SILPANCHO, 1)).await;
    let before = (counter.list().await, request(&counter.running, "GET", "/api/menu", None).await);
    counter.announced();
    for (method, path, body) in [
        ("POST", ORDERS.to_owned(), order("Luz", API, 1)),
        ("PUT", path(&carla), with(edit(&carla), "customerName", json!("Luz"))),
        ("POST", format!("{}/undo", path(&carla)), json!({})),
        ("POST", format!("{}/status", path(&carla)), json!({ "to": "preparing" })),
        ("POST", format!("{}/status/undo", path(&carla)), json!({ "from": "preparing" })),
        ("POST", format!("{}/cancel", path(&carla)), json!({ "reason": "El cliente se fue" })),
        ("PUT", format!("/api/menu/items/{API}/sold-out"), json!({ "soldOut": true })),
    ] {
        // Not even with manager access.
        let (status, answer) = request(&counter.running, method, &path, Some(body)).await;
        assert_eq!((status, code(&answer)), (403, "session_required"), "{method} {path}");
    }
    assert_eq!((counter.list().await, request(&counter.running, "GET", "/api/menu", None).await), before);
    assert_eq!(counter.announced(), [""; 0]);
}

// --- order-queue 2.3 moving, cancelling and searching ---

#[tokio::test]
async fn an_order_is_moved_moved_back_and_cancelled() {
    let mut counter = Counter::open().await;
    let carla = counter.register(order("Carla", SILPANCHO, 1)).await;
    let (to, back, cancel) =
        (format!("{}/status", path(&carla)), format!("{}/status/undo", path(&carla)), format!("{}/cancel", path(&carla)));
    counter.announced();

    let preparing = with(carla.clone(), "status", json!("preparing"));
    for (path, body, expected) in [
        (&to, json!({ "to": "preparing" }), preparing),
        (&back, json!({ "from": "preparing" }), carla.clone()),
        (&cancel, json!({ "reason": " El cliente se fue " }), {
            let cancelled = with(carla.clone(), "status", json!("cancelled"));
            let cancelled = with(cancelled, "cancelReason", json!("El cliente se fue"));
            with(cancelled, "finishedAt", carla["createdAt"].clone())
        }),
    ] {
        assert_eq!(counter.send("POST", path, body.clone()).await, (200, expected.clone()), "{path}");
        assert_eq!(counter.announced(), ["orders.changed"], "{path}");
        assert_eq!(counter.send("POST", path, body).await, (200, expected.clone()), "{path} again");
        assert_eq!(counter.announced(), [""; 0], "{path} again");
        assert_eq!(counter.list().await["orders"], json!([expected]));
    }
}

#[tokio::test]
async fn each_refusal_of_a_move_or_a_cancellation_has_its_code_and_is_not_announced() {
    let mut counter = Counter::open().await;
    let new = counter.register(order("Carla", SILPANCHO, 1)).await;
    let moved = counter.register(order("Luz", API, 1)).await;
    let cancelled = counter.register(order("Rosa", CHAIRO, 1)).await;
    let post = |order: &Value, action: &str, body: Value| (format!("{}/{action}", path(order)), body);
    for (path, body) in [
        post(&moved, "status", json!({ "to": "preparing" })),
        post(&cancelled, "cancel", json!({ "reason": "Pedido repetido" })),
    ] {
        assert_eq!(counter.send("POST", &path, body).await.0, 200);
    }
    counter.announced();
    let before = counter.list().await;
    counter.time.set("2026-12-26T12:00:31");

    let unknown = json!({ "id": 999 });
    let reason = || json!({ "reason": "El cliente se fue" });
    for ((path, body), status, expected) in [
        (post(&new, "status", json!({ "to": "ready" })), 409, "order_status_changed"),
        (post(&new, "status", json!({ "to": "new" })), 400, "bad_request"),
        (post(&new, "status", json!({ "to": "cancelled" })), 400, "bad_request"),
        (post(&new, "status", json!({ "to": "eaten" })), 400, "bad_request"),
        (post(&new, "status", json!({})), 400, "bad_request"),
        (post(&new, "status", json!({ "to": "preparing", "from": "new" })), 400, "bad_request"),
        (post(&unknown, "status", json!({ "to": "preparing" })), 404, "order_not_found"),
        (post(&new, "status/undo", json!({ "from": "preparing" })), 409, "order_status_changed"),
        (post(&moved, "status/undo", json!({ "from": "preparing" })), 409, "order_undo_expired"),
        (post(&moved, "status/undo", json!({})), 400, "bad_request"),
        (post(&unknown, "status/undo", json!({ "from": "preparing" })), 404, "order_not_found"),
        (post(&new, "cancel", json!({})), 400, "bad_request"),
        (post(&new, "cancel", json!({ "reason": null })), 400, "bad_request"),
        (post(&new, "cancel", json!({ "reason": "  " })), 400, "bad_request"),
        (post(&new, "cancel", json!({ "reason": "x".repeat(81) })), 400, "bad_request"),
        (post(&cancelled, "cancel", reason()), 409, "order_status_changed"),
        (post(&unknown, "cancel", reason()), 404, "order_not_found"),
        ((format!("{ORDERS}/x/status"), json!({ "to": "preparing" })), 400, "bad_request"),
    ] {
        let (found, answer) = counter.send("POST", &path, body.clone()).await;
        assert_eq!((found, code(&answer)), (status, expected), "{path} {body}");
        assert_eq!(answer["error"].get("data"), None, "{path} {body}");
    }
    assert_eq!(counter.announced(), [""; 0]);
    assert_eq!(counter.list().await, before);
}

#[tokio::test]
async fn a_search_needs_text_and_no_current_user() {
    let mut counter = Counter::open().await;
    let elena = counter.register(order("Doña Elena", SILPANCHO, 1)).await;
    let carla = counter.register(order("Carla 1", API, 1)).await;
    counter.announced();
    let search = async |query: &str| {
        request_with(&counter.running, "GET", &format!("{ORDERS}/search{query}"), None, &[]).await
    };
    for (query, orders) in [
        ("?text=elena", json!([elena])),
        ("?text=do%C3%B1a%20e", json!([elena])),
        ("?text=1", json!([elena, carla])),
        ("?text=%231", json!([elena])),
        ("?text=marta", json!([])),
    ] {
        assert_eq!(search(query).await, (200, json!({ "orders": orders, "more": false })), "{query}");
    }
    for query in ["", "?text=", "?text=%20", "?q=elena", "?text=a&text=b", "?text=a&day=x"] {
        let (status, answer) = search(query).await;
        assert_eq!((status, code(&answer)), (400, "bad_request"), "{query:?}");
    }
    assert_eq!(counter.announced(), [""; 0]);
}

#[tokio::test]
async fn an_order_of_any_day_is_read_by_its_id_without_a_current_user() {
    let counter = Counter::open().await;
    let carla = counter.register(order("Carla", SILPANCHO, 1)).await;
    counter.time.set("2026-12-28T12:00:00");
    assert_eq!(counter.list().await["orders"], json!([]));

    let read = async |id: &str| request_with(&counter.running, "GET", &format!("{ORDERS}/{id}"), None, &[]).await;
    assert_eq!(read("1").await, (200, carla));
    for (id, status, expected) in [("999", 404, "order_not_found"), ("x", 400, "bad_request")] {
        let (found, answer) = read(id).await;
        assert_eq!((found, code(&answer)), (status, expected), "{id}");
    }
}

// --- 4.2 the duplicate window, and order-queue 2.3 the queue order ---

#[tokio::test]
async fn the_check_and_the_list_follow_the_duplicate_window() {
    let mut counter = Counter::open().await;
    let put = async |counter: &Counter, minutes: Value| {
        request(&counter.running, "PUT", SETTINGS, Some(json!({ "duplicateMinutes": minutes }))).await
    };
    counter.time.set("2026-12-27T03:58:00");
    counter.register(order("Carla", SILPANCHO, 1)).await;
    counter.announced();
    counter.time.set("2026-12-27T04:10:00");
    assert_eq!(code(&counter.send("POST", ORDERS, order("Carla", API, 1)).await.1), "order_duplicate");
    assert_eq!(counter.list().await["orders"].as_array().unwrap().len(), 1);

    assert_eq!(put(&counter, json!(10)).await, (204, Value::Null));
    assert_eq!(counter.announced(), ["orders.changed"]);
    let list = counter.list().await;
    assert_eq!((&list["duplicateMinutes"], &list["orders"]), (&json!(10), &json!([])));
    counter.register(order("Carla", API, 1)).await;

    counter.announced();
    for minutes in [1, 60, 20] {
        assert_eq!(put(&counter, json!(minutes)).await.0, 204, "{minutes}");
    }
    counter.announced();
    for wrong in [json!(0), json!(61), json!(-1), json!(1.5), json!("7"), Value::Null] {
        let (status, answer) = put(&counter, wrong.clone()).await;
        assert_eq!((status, code(&answer)), (400, "bad_request"), "{wrong}");
    }
    let (status, answer) = counter.send("PUT", SETTINGS, json!({ "duplicateMinutes": 5 })).await;
    assert_eq!((status, code(&answer)), (403, "manage_locked"), "a current user is not enough");
    assert_eq!(counter.announced(), [""; 0]);
    assert_eq!(counter.list().await["duplicateMinutes"], 20);
}

#[tokio::test]
async fn each_setting_is_saved_without_changing_the_other() {
    let mut counter = Counter::open().await;
    let put = async |counter: &Counter, body: Value| request(&counter.running, "PUT", SETTINGS, Some(body)).await;
    counter.announced();
    for (body, minutes, order) in [
        (json!({ "queueOrder": "new_first" }), 15, "new_first"),
        (json!({ "duplicateMinutes": 20 }), 20, "new_first"),
        (json!({ "queueOrder": "ready_first" }), 20, "ready_first"),
        (json!({ "duplicateMinutes": 5, "queueOrder": "new_first" }), 5, "new_first"),
    ] {
        assert_eq!(put(&counter, body.clone()).await, (204, Value::Null), "{body}");
        assert_eq!(counter.announced(), ["orders.changed"], "{body}");
        let list = counter.list().await;
        assert_eq!((&list["duplicateMinutes"], &list["queueOrder"]), (&json!(minutes), &json!(order)), "{body}");
    }
    for wrong in [
        json!({}),
        json!({ "queueOrder": null }),
        json!({ "queueOrder": "newest_first" }),
        json!({ "queueOrder": "ready_first", "duplicateMinutes": 0 }),
        json!({ "queueOrder": "ready_first", "duplicateMinutes": null }),
        json!({ "queueOrder": "ready_first", "other": 1 }),
    ] {
        let (status, answer) = put(&counter, wrong.clone()).await;
        assert_eq!((status, code(&answer)), (400, "bad_request"), "{wrong}");
    }
    let (status, answer) = counter.send("PUT", SETTINGS, json!({ "queueOrder": "ready_first" })).await;
    assert_eq!((status, code(&answer)), (403, "manage_locked"), "a current user is not enough");
    assert_eq!(counter.announced(), [""; 0]);
    let list = counter.list().await;
    assert_eq!((&list["duplicateMinutes"], &list["queueOrder"]), (&json!(5), &json!("new_first")));
}

#[tokio::test]
async fn a_restore_brings_back_the_duplicate_window_and_the_queue_order_of_the_backup() {
    let counter = Counter::open().await;
    let set = async |minutes: i64, order: &str| {
        let body = json!({ "duplicateMinutes": minutes, "queueOrder": order });
        assert_eq!(request(&counter.running, "PUT", SETTINGS, Some(body)).await.0, 204);
    };
    counter.running.backups.save_settings(counter.world.folder(), Some(30)).await.unwrap();
    set(10, "new_first").await;
    let backup = counter.running.backups.take_backup().await.unwrap();
    set(40, "ready_first").await;
    counter.running.backups.restore(&backup.name).await.unwrap();
    counter.world.wait_for_restart(1).await;
    let restarted = counter.world.start().await;
    let (_, list) = request_with(&restarted, "GET", ORDERS, None, &[]).await;
    assert_eq!((&list["duplicateMinutes"], &list["queueOrder"]), (&json!(10), &json!("new_first")));
}

// --- 4.3 sold out from the order view ---

#[tokio::test]
async fn a_receptionist_marks_a_dish_sold_out_and_available_and_nothing_else() {
    let mut counter = Counter::open().await;
    let item = format!("/api/menu/items/{CHAIRO}");
    let sold_out = format!("{item}/sold-out");
    let before = request(&counter.running, "GET", "/api/menu", None).await.1;
    for value in [true, false] {
        let (status, answer) = counter.send("PUT", &sold_out, json!({ "soldOut": value })).await;
        assert_eq!((status, &answer["id"]), (200, &json!(CHAIRO)), "{answer}");
        let mut expected = before.clone();
        expected["items"][2]["soldOut"] = json!(value);
        assert_eq!(answer["menu"], expected);
        assert_eq!(counter.announced(), ["menu.changed"]);
    }

    for body in [json!({ "soldOut": true, "priceCentavos": 1 }), json!({}), json!({ "soldOut": null })] {
        let (status, answer) = counter.send("PUT", &sold_out, body.clone()).await;
        assert_eq!((status, code(&answer)), (400, "bad_request"), "{body}");
    }
    let (status, answer) = counter.send("PUT", "/api/menu/items/999/sold-out", json!({ "soldOut": true })).await;
    assert_eq!((status, code(&answer)), (404, "menu_entry_not_found"));
    let (status, answer) = counter.send("PATCH", &item, json!({ "soldOut": true })).await;
    assert_eq!((status, code(&answer)), (403, "manage_locked"));
    assert_eq!(request(&counter.running, "GET", "/api/menu", None).await.1, before);
    assert_eq!(counter.announced(), [""; 0]);
}
