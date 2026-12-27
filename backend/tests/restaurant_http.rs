//! restaurant-settings spec: the restaurant's name and the ticket settings over
//! real HTTP, and `restaurant.changed`.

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

/// What nobody has set yet.
fn no_ticket() -> Value {
    json!({ "header": "", "footer": "", "paperMm": 80 })
}

async fn put(running: &Running, body: Value) -> (u16, Value) {
    request(running, "PUT", PATH, Some(body)).await
}

#[tokio::test]
async fn the_name_is_saved_trimmed_and_kept_after_a_refusal() {
    let world = World::new();
    let running = world.start().await;
    assert_eq!(get(&running).await, json!({ "name": null, "hasData": false, "ticket": no_ticket() }));

    let (_, mut events) = running.events.subscribe();
    let saved = json!({ "name": "Pensión Doña Rosa", "hasData": false, "ticket": no_ticket() });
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
    assert_eq!(get(&running).await, json!({ "name": null, "hasData": true, "ticket": no_ticket() }));
}

fn ticket(header: &str, footer: &str, paper_mm: u32) -> Value {
    json!({ "header": header, "footer": footer, "paperMm": paper_mm })
}

/// Sends `body` and checks what is saved afterwards.
async fn assert_saves(running: &Running, body: Value, (name, ticket): (&str, &Value)) {
    let expected = json!({ "name": name, "hasData": false, "ticket": ticket });
    assert_eq!(put(running, body.clone()).await, (200, expected.clone()), "{body}");
    assert_eq!(get(running).await, expected);
}

#[tokio::test]
async fn the_name_and_the_ticket_are_saved_apart_or_together() {
    let world = World::new();
    let running = world.start().await;
    let (first, second) = (ticket("Av. Arce 1234\nTel. 2 241 5566", "Gracias", 58), ticket("", "Vuelva pronto", 80));
    assert_saves(&running, json!({ "name": "Sabor" }), ("Sabor", &no_ticket())).await;
    assert_saves(&running, json!({ "ticket": first }), ("Sabor", &first)).await;
    assert_saves(&running, json!({ "name": "Rosa" }), ("Rosa", &first)).await;
    assert_saves(&running, json!({ "name": "Luz", "ticket": second }), ("Luz", &second)).await;
}

#[tokio::test]
async fn each_saved_change_is_announced_once() {
    let world = World::new();
    let running = world.start().await;
    let (_, mut events) = running.events.subscribe();
    for body in [json!({ "ticket": no_ticket() }), json!({ "name": "Luz", "ticket": no_ticket() })] {
        assert_eq!(put(&running, body).await.0, 200);
        assert_eq!(events.try_recv().unwrap().kind, "restaurant.changed");
        assert!(events.try_recv().is_err());
    }
}

#[tokio::test]
async fn ticket_settings_are_saved_without_the_spaces_around_them() {
    let world = World::new();
    let running = world.start().await;
    let typed = json!({ "header": " Av. Arce \r\n\r\nTel. 2 \n", "footer": "  ", "paperMm": 80 });
    let (_, body) = put(&running, json!({ "ticket": typed })).await;
    assert_eq!(body["ticket"], json!({ "header": "Av. Arce\n\nTel. 2", "footer": "", "paperMm": 80 }));
}

/// Bodies that break one rule each. The name in some of them is fine, and isn't
/// saved either.
fn wrong_tickets() -> Vec<Value> {
    let with = |field: &str, value: Value| {
        let mut body = json!({ "name": "Otro", "ticket": no_ticket() });
        body["ticket"][field] = value;
        body
    };
    WRONG_FIELDS.iter().map(|(field, value)| with(field, value())).chain(wrong_shapes()).collect()
}

const WRONG_FIELDS: [(&str, fn() -> Value); 8] = [
    ("header", || json!("ñ".repeat(201))),
    ("footer", || json!("1\n2\n3\n4\n5\n6")),
    ("header", || json!(null)),
    ("footer", || json!(null)),
    ("paperMm", || json!(76)),
    ("paperMm", || json!("80")),
    ("paperMm", || json!(null)),
    ("logo", || json!("x")),
];

fn wrong_shapes() -> [Value; 2] {
    [json!({ "ticket": { "header": "", "footer": "" } }), json!({ "ticket": null })]
}

#[tokio::test]
async fn any_other_ticket_setting_is_refused_and_nothing_is_saved() {
    let world = World::new();
    let running = world.start().await;
    let longest = ticket(&"ñ".repeat(200), "1\n2\n3\n4\n5", 58);
    assert_eq!(put(&running, json!({ "ticket": longest })).await.0, 200);
    for wrong in wrong_tickets() {
        let (status, body) = put(&running, wrong.clone()).await;
        assert_eq!((status, &body["error"]["code"]), (400, &json!("bad_request")), "{wrong}");
    }
    assert_eq!(get(&running).await, json!({ "name": null, "hasData": false, "ticket": longest }));
}

#[tokio::test]
async fn a_refused_ticket_is_not_announced() {
    let world = World::new();
    let running = world.start().await;
    let (_, mut events) = running.events.subscribe();
    let body = Some(json!({ "ticket": no_ticket() }));
    let (status, answer) = request_with(&running, "PUT", PATH, body, &[]).await;
    assert_eq!((status, &answer["error"]["code"]), (403, &json!("manage_locked")));
    assert_eq!(put(&running, json!({ "ticket": null })).await.0, 400);
    assert!(events.try_recv().is_err());
}

/// Creates the manager *Marcelo* and turns the PIN-free mode on.
async fn use_without_pin(running: &Running) {
    let marcelo = json!({ "name": "Marcelo", "role": "manager", "pin": "1111" });
    assert_eq!(request(running, "POST", "/api/employees", Some(marcelo)).await.0, 201);
    let pin = Some(json!({ "pin": "1111" }));
    let (_, manage) = request_with(running, "POST", "/api/manage", pin, &[]).await;
    let headers = [("X-Manager-Pin", "1111"), ("X-Manage", manage["token"].as_str().unwrap())];
    let on = Some(json!({ "on": true, "hideAfterMinutes": 5 }));
    assert_eq!(request_with(running, "PUT", "/api/access/pin-free", on, &headers).await.0, 200);
}

#[tokio::test]
async fn anyone_saves_them_in_the_pin_free_mode() {
    let world = World::new();
    let running = world.start().await;
    use_without_pin(&running).await;
    let chosen = ticket("", "Gracias", 58);
    let (status, saved) = request_with(&running, "PUT", PATH, Some(json!({ "ticket": chosen })), &[]).await;
    assert_eq!((status, &saved["ticket"]), (200, &chosen));
}

#[tokio::test]
async fn a_restore_brings_back_the_name_and_the_ticket_of_the_backup() {
    let world = World::new();
    let running = world.start_configured().await;
    let ticket = json!({ "header": "Av. Arce", "footer": "Gracias", "paperMm": 58 });
    put(&running, json!({ "name": "Sabor", "ticket": ticket })).await;
    let backup = running.backups.take_backup().await.unwrap();
    put(&running, json!({ "name": "Otro", "ticket": no_ticket() })).await;
    running.backups.restore(&backup.name).await.unwrap();
    world.wait_for_restart(1).await;
    let restored = get(&world.start().await).await;
    assert_eq!((&restored["name"], &restored["ticket"]), (&json!("Sabor"), &ticket));
}
