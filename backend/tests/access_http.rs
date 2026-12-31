//! The access and employee endpoints over real HTTP, what needs manager
//! access, and `access.changed` over a real WebSocket. The rules themselves
//! are tested in `access.rs` and `employees.rs`.

mod common;

use std::time::Duration;

use backend::secrets::Pin;
use backend::settings::{self, RestoreNotice};
use backend::{Config, Running, start};
use common::*;
use futures_util::StreamExt;
use serde_json::{Value, json};
use tokio_tungstenite::tungstenite::Message;

const EMPLOYEES: &str = "/api/employees";
const PIN_FREE: &str = "/api/access/pin-free";
const DISMISS: &str = "/api/backups/restore-notice/dismiss";

const NO_DINNER: &str = r#"{ "hours": {
    "lunch": { "open": true, "starts": "11:00", "ends": "16:00" },
    "dinner": { "open": false, "starts": "18:00", "ends": "23:00" }
} }"#;

/// Every route that needs manager access, with a body that is accepted. These
/// need nothing else in the PIN-free mode.
const FREE: &[(&str, &str, &str)] = &[
    ("POST", EMPLOYEES, r#"{ "name": "Luis", "role": "receptionist" }"#),
    ("PATCH", "/api/employees/1", r#"{ "name": "Marcelo Paz", "role": "manager", "active": true }"#),
    ("PATCH", "/api/employees/2", r#"{ "active": false }"#),
    ("PUT", "/api/access/settings", r#"{ "requirePin": false, "idleLockMinutes": null }"#),
    ("PUT", PIN_FREE, r#"{ "on": true, "hideAfterMinutes": 10 }"#),
    ("POST", "/api/menu/categories", r#"{ "name": "Bebidas", "color": "blue" }"#),
    ("PATCH", "/api/menu/categories/1", r#"{ "name": "Jugos" }"#),
    ("POST", "/api/menu/categories/1/move", r#"{ "beforeId": null }"#),
    ("POST", "/api/menu/items", r#"{ "name": "Api", "categoryId": 1, "priceCentavos": 500 }"#),
    ("PATCH", "/api/menu/items/1", r#"{ "priceCentavos": 600 }"#),
    ("POST", "/api/menu/items/1/move", r#"{ "beforeId": null }"#),
    ("POST", "/api/tables", r#"{ "name": "Mesa 1", "seats": 4 }"#),
    ("PATCH", "/api/tables/1", r#"{ "seats": 6 }"#),
    ("POST", "/api/tables/1/move", r#"{ "beforeId": null }"#),
    ("PUT", "/api/reservations/settings", NO_DINNER),
    ("PUT", "/api/restaurant", r#"{ "name": "Sabor" }"#),
    ("PUT", "/api/orders/settings", r#"{ "duplicateMinutes": 10 }"#),
    ("PUT", "/api/orders/settings", r#"{ "queueOrder": "new_first" }"#),
    ("POST", "/api/backups", "{}"),
];

/// And these need a manager's PIN: the sales once, in the access that reads
/// them, and the rest each time.
const NEEDS_PIN: &[(&str, &str, &str)] = &[
    ("POST", EMPLOYEES, r#"{ "name": "Rosa", "role": "manager", "pin": "2222" }"#),
    ("PATCH", "/api/employees/2", r#"{ "pin": "4444" }"#),
    ("PUT", PIN_FREE, r#"{ "on": false, "hideAfterMinutes": 5 }"#),
    ("POST", "/api/access/recovery-code", "{}"),
    ("PUT", "/api/backups/settings", r#"{ "folder": "/tmp", "keepDays": 2 }"#),
    ("POST", "/api/backups/pedidos-2026-12-18_143000.db/restore", "{}"),
    ("GET", "/api/sales", "{}"),
    ("GET", "/api/sales/cancelled", "{}"),
    ("POST", "/api/sales/export", "{}"),
    ("POST", "/api/sales/export/download", "{}"),
];

fn management() -> impl Iterator<Item = (&'static str, &'static str)> {
    FREE.iter().chain(NEEDS_PIN).map(|&(method, path, _)| (method, path))
}

fn code(body: &Value) -> &str {
    body["error"]["code"].as_str().unwrap_or("none")
}

/// Manager *Marcelo* (1, PIN 1111) and receptionist *Ana* (2, PIN 3333).
/// Also gives the recovery code.
async fn staffed(world: &World) -> (Running, String) {
    let config = Config { pin_lockout: Duration::from_secs(60), ..world.config() };
    let running = start(config).await.unwrap();
    let marcelo = json!({ "name": "Marcelo", "role": "manager", "pin": "1111" });
    let (status, body) = request(&running, "POST", EMPLOYEES, Some(marcelo)).await;
    assert_eq!(status, 201, "{body}");
    let recovery = body["recoveryCode"].as_str().unwrap().to_owned();
    let ana = json!({ "name": "Ana", "role": "receptionist", "pin": "3333" });
    let (status, body) = request(&running, "POST", EMPLOYEES, Some(ana)).await;
    assert_eq!((status, &body["id"], body.get("recoveryCode")), (201, &json!(2), None));
    (running, recovery)
}

async fn plain(running: &Running, method: &str, path: &str, body: Value) -> (u16, Value) {
    request_with(running, method, path, Some(body), &[]).await
}

async fn open_manage(running: &Running, pin: &str) -> String {
    let (status, body) = plain(running, "POST", "/api/manage", json!({ "pin": pin })).await;
    assert_eq!(status, 200, "{body}");
    body["token"].as_str().unwrap().to_owned()
}

async fn sign_in(running: &Running, id: i64) -> String {
    let (status, body) = plain(running, "POST", "/api/session", json!({ "employeeId": id })).await;
    assert_eq!((status, &body["employeeId"]), (200, &json!(id)));
    body["token"].as_str().unwrap().to_owned()
}

async fn all_locked(running: &Running, headers: &[(&str, &str)], when: &str) {
    for (method, path) in management() {
        // An empty object is a bad request everywhere it is read.
        let (status, body) = request_with(running, method, path, Some(json!({})), headers).await;
        assert_eq!((status, code(&body)), (403, "manage_locked"), "{method} {path} {when}");
    }
}

#[tokio::test]
async fn management_needs_the_current_manager_access() {
    let world = World::new();
    let running = world.start().await;
    all_locked(&running, &[], "without a manager").await;
    drop(running);

    let (running, _) = staffed(&world).await;
    all_locked(&running, &[], "without access").await;
    let session = sign_in(&running, 1).await;
    all_locked(&running, &[("X-Session", &session)], "as a manager without the PIN").await;

    let token = open_manage(&running, "1111").await;
    let manage = [("X-Manage", token.as_str())];
    for (method, path) in management() {
        let (_, body) = request_with(&running, method, path, Some(json!({})), &manage).await;
        assert_ne!(code(&body), "manage_locked", "{method} {path} with access");
    }
    let token = open_manage(&running, "1111").await;
    let manage = [("X-Manage", token.as_str())];
    assert_eq!(request_with(&running, "DELETE", "/api/manage", None, &manage).await.0, 204);
    all_locked(&running, &manage, "after closing").await;

    let token = open_manage(&running, "1111").await;
    let restarted = world.start().await;
    all_locked(&restarted, &[("X-Manage", &token)], "after a restart").await;
}

#[tokio::test]
async fn reading_needs_no_manager_access_and_shows_no_secrets() {
    let world = World::new();
    let (running, recovery) = staffed(&world).await;
    for path in ["/api/menu", "/api/backups", "/api/health"] {
        assert_eq!(request_with(&running, "GET", path, None, &[]).await.0, 200, "{path}");
    }
    let (status, body) = request_with(&running, "GET", "/api/access", None, &[]).await;
    assert_eq!(status, 200);
    assert_eq!(
        body,
        json!({
            "employees": [
                { "id": 2, "name": "Ana", "role": "receptionist", "active": true, "hasPin": true },
                { "id": 1, "name": "Marcelo", "role": "manager", "active": true, "hasPin": true },
            ],
            "hasManager": true,
            "requirePin": false,
            "idleLockMinutes": null,
            "pinFree": false,
            "hideAfterMinutes": 5,
        })
    );
    let (_, changed) = request(&running, "PATCH", "/api/employees/2", Some(json!({ "pin": "4444" }))).await;
    let text = format!("{body}{changed}");
    for secret in ["argon2", "1111", "4444", recovery.as_str()] {
        assert!(!text.contains(secret), "{secret} in {text}");
    }
}

#[tokio::test]
async fn sessions_start_and_end() {
    let world = World::new();
    let (running, recovery) = staffed(&world).await;
    sign_in(&running, 2).await;
    let session = |body: Value| plain(&running, "POST", "/api/session", body);
    let settings = json!({ "requirePin": true, "idleLockMinutes": 10 });
    let (status, body) = request(&running, "PUT", "/api/access/settings", Some(settings)).await;
    assert_eq!((status, &body["requirePin"], &body["idleLockMinutes"]), (200, &json!(true), &json!(10)));

    for (body, expected) in [
        (json!({ "employeeId": 2 }), (403, "pin_required")),
        (json!({ "employeeId": 2, "pin": "1111" }), (403, "pin_wrong")),
        (json!({ "employeeId": 2, "newPin": "5555" }), (400, "bad_request")),
        (json!({ "employeeId": 9, "pin": "1111" }), (404, "employee_not_found")),
        (json!({ "employeeId": 2, "pin": 3333 }), (400, "bad_request")),
        (json!({ "employeeId": 2, "clave": "3333" }), (400, "bad_request")),
    ] {
        let (status, answer) = session(body.clone()).await;
        assert_eq!((status, code(&answer)), expected, "{body}");
    }
    let (status, body) = session(json!({ "employeeId": 2, "pin": "3333" })).await;
    assert_eq!(status, 200);
    let token = body["token"].as_str().unwrap();
    assert!(running.access.current_user(token).await.unwrap().is_some());
    for _ in 0..2 {
        let (status, _) =
            request_with(&running, "DELETE", "/api/session", None, &[("X-Session", token)]).await;
        assert_eq!(status, 204);
    }
    assert!(running.access.current_user(token).await.unwrap().is_none());

    // Administrar and the recovery code.
    let (status, body) = plain(&running, "POST", "/api/manage", json!({})).await;
    assert_eq!((status, code(&body)), (403, "pin_required"));
    let recover = |code: &str, id: i64| {
        let body = json!({ "code": code, "employeeId": id, "newPin": "9999" });
        plain(&running, "POST", "/api/manage/recover", body)
    };
    let (status, body) = recover("AAAA-AAAA-AAAA", 1).await;
    assert_eq!((status, code(&body)), (403, "recovery_code_wrong"));
    let (status, body) = recover(&recovery, 2).await;
    assert_eq!((status, code(&body)), (404, "employee_not_found"));
    let (status, body) = recover(&recovery.to_lowercase().replace('-', ""), 1).await;
    assert_eq!(status, 200, "{body}");
    assert_ne!(body["recoveryCode"].as_str().unwrap(), recovery);
    let manage = [("X-Manage", body["token"].as_str().unwrap())];
    let (status, body) = request_with(&running, "POST", "/api/access/recovery-code", None, &manage).await;
    assert_eq!((status, body["recoveryCode"].as_str().unwrap().len()), (200, 14));

    for n in 1..=5 {
        let (status, body) = plain(&running, "POST", "/api/manage", json!({ "pin": "0000" })).await;
        let expected = if n < 5 { (403, "pin_wrong") } else { (429, "pin_locked") };
        assert_eq!((status, code(&body)), expected, "try {n}");
    }
}

#[tokio::test]
async fn employee_changes_and_refusals() {
    let world = World::new();
    let running = world.start().await;
    let ana = json!({ "name": "Ana", "role": "receptionist" });
    let (status, body) = request(&running, "POST", EMPLOYEES, Some(ana.clone())).await;
    assert_eq!((status, code(&body)), (409, "first_manager_needed"));
    drop(running);

    let (running, _) = staffed(&world).await;
    for (method, path, body, expected) in [
        ("POST", EMPLOYEES, ana, (409, "employee_name_taken")),
        ("POST", EMPLOYEES, json!({ "name": "Rosa", "role": "manager" }), (409, "manager_needs_pin")),
        ("POST", EMPLOYEES, json!({ "name": "Rosa", "role": "cook" }), (400, "bad_request")),
        ("POST", EMPLOYEES, json!({ "name": " ", "role": "receptionist" }), (400, "bad_request")),
        ("POST", EMPLOYEES, json!({ "name": "Rosa", "role": "receptionist", "pin": "123" }), (400, "bad_request")),
        ("PATCH", "/api/employees/1", json!({ "active": false }), (409, "last_manager")),
        ("PATCH", "/api/employees/1", json!({ "pin": null }), (409, "manager_needs_pin")),
        ("PATCH", "/api/employees/1", json!({ "id": 7 }), (400, "bad_request")),
        ("PATCH", "/api/employees/999", json!({ "name": "Nadie" }), (404, "employee_not_found")),
        ("DELETE", "/api/employees/2", json!({}), (404, "not_found")),
        ("GET", EMPLOYEES, json!({}), (404, "not_found")),
        ("PUT", "/api/access/settings", json!({ "requirePin": true, "idleLockMinutes": 0 }), (400, "bad_request")),
        ("PUT", "/api/access/settings", json!({ "requirePin": true, "idleLockMinutes": 61 }), (400, "bad_request")),
        ("PUT", "/api/access/settings", json!({ "requirePin": true, "idleLockMinutes": 1.5 }), (400, "bad_request")),
        ("PUT", "/api/access/settings", json!({ "requirePin": true }), (400, "bad_request")),
    ] {
        let (status, answer) = request(&running, method, path, Some(body.clone())).await;
        assert_eq!((status, code(&answer)), expected, "{method} {path} {body}");
    }

    // Leaving the PIN out keeps it; null removes it.
    let has_pin = async |body: Value| {
        let (status, body) = request(&running, "PATCH", "/api/employees/2", Some(body)).await;
        assert_eq!((status, &body["id"]), (200, &json!(2)));
        body["access"]["employees"][0]["hasPin"].as_bool().unwrap()
    };
    assert!(has_pin(json!({ "name": "Ana Quispe" })).await);
    assert!(!has_pin(json!({ "pin": null })).await);
    assert!(!has_pin(json!({ "name": "Ana" })).await);
    assert!(has_pin(json!({ "pin": "0042" })).await);
}

#[tokio::test]
async fn each_saved_change_is_announced_without_details() {
    let world = World::new();
    let (running, _) = staffed(&world).await;
    request(&running, "PATCH", "/api/employees/2", Some(json!({ "pin": null }))).await;
    let url = format!("ws://{}/api/events?token={}", running.addr, running.token);
    let (mut client, _) = tokio_tungstenite::connect_async(url).await.unwrap();
    let mut next = async || loop {
        let message = tokio::time::timeout(Duration::from_secs(5), client.next()).await;
        if let Message::Text(text) = message.unwrap().unwrap().unwrap() {
            return serde_json::from_str::<Value>(&text).unwrap();
        }
    };
    let seq = next().await["seq"].as_u64().unwrap();

    let refused = json!({ "active": false });
    assert_eq!(request(&running, "PATCH", "/api/employees/1", Some(refused)).await.0, 409);
    sign_in(&running, 2).await;
    assert_eq!(running.events.last_seq(), seq, "refusals and signing in publish nothing");

    let changes = [
        ("POST", EMPLOYEES, json!({ "name": "Luis", "role": "receptionist" })),
        ("PATCH", "/api/employees/2", json!({ "name": "Ana Quispe" })),
        ("PUT", "/api/access/settings", json!({ "requirePin": true, "idleLockMinutes": null })),
        // Creates Ana's PIN.
        ("POST", "/api/session", json!({ "employeeId": 2, "newPin": "3333" })),
    ];
    for (n, (method, path, body)) in (1..).zip(changes) {
        assert!(request(&running, method, path, Some(body)).await.0 < 300, "{path}");
        assert_eq!(next().await, json!({ "seq": seq + n, "type": "access.changed", "data": {} }), "{path}");
        assert_eq!(running.events.last_seq(), seq + n, "exactly one event");
    }

    // The PIN-free mode, on and off.
    let manage = open_manage(&running, "1111").await;
    let mut seq = running.events.last_seq();
    for on in [true, false] {
        let body = json!({ "on": on, "hideAfterMinutes": 5 });
        for (pin, saved) in [("0000", false), ("1111", true)] {
            let headers = [("X-Manage", manage.as_str()), ("X-Manager-Pin", pin)];
            let (status, answer) = request_with(&running, "PUT", PIN_FREE, Some(body.clone()), &headers).await;
            assert_eq!(status, if saved { 200 } else { 403 }, "{answer}");
            seq += u64::from(saved);
            assert_eq!(running.events.last_seq(), seq, "on {on}, PIN {pin}");
        }
        assert_eq!(next().await, json!({ "seq": seq, "type": "access.changed", "data": {} }));
    }
}

// --- pin-free-mode 1.3 ---

async fn put_pin_free(running: &Running, manage: &str, pin: Option<&str>, on: bool, minutes: Value) -> (u16, Value) {
    let mut headers = vec![("X-Manage", manage)];
    headers.extend(pin.map(|pin| ("X-Manager-Pin", pin)));
    let body = json!({ "on": on, "hideAfterMinutes": minutes });
    request_with(running, "PUT", PIN_FREE, Some(body), &headers).await
}

#[tokio::test]
async fn the_pin_free_mode_needs_a_managers_pin_to_turn_it_on_and_off() {
    let world = World::new();
    let (running, _) = staffed(&world).await;
    let ana = sign_in(&running, 2).await;
    let manage = open_manage(&running, "1111").await;
    running.access.save_settings(true, Some(10)).await.unwrap();

    for on in [true, false] {
        let before = running.access.data().await.unwrap();
        for (pin, expected) in [
            (None, (403, "pin_required")),
            (Some("0000"), (403, "pin_wrong")),
            (Some("3333"), (403, "pin_wrong")),
            (Some("111"), (400, "bad_request")),
        ] {
            let (status, body) = put_pin_free(&running, &manage, pin, on, json!(20)).await;
            assert_eq!((status, code(&body)), expected, "on {on}, PIN {pin:?}");
        }
        assert_eq!(running.access.data().await.unwrap(), before, "nothing saved");

        let (status, body) = put_pin_free(&running, &manage, Some("1111"), on, json!(20)).await;
        assert_eq!(status, 200, "{body}");
        let access = &body["access"];
        assert_eq!((&access["pinFree"], &access["hideAfterMinutes"]), (&json!(on), &json!(20)));
        assert_eq!(access["requirePin"], false, "off with the mode, and not back on after it");
        assert_eq!(access["idleLockMinutes"], 10);
        assert!(running.access.current_user(&ana).await.unwrap().is_some(), "the same current user");

        // Turning it off starts a new access for that manager.
        assert_eq!(body.get("token").is_some(), !on);
        if let Some(token) = body["token"].as_str() {
            running.access.require_manager(Some(token)).await.unwrap();
            assert!(running.access.require_manager(Some(&manage)).await.is_err(), "the previous one ended");
        }
    }
}

#[tokio::test]
async fn the_minutes_until_the_screen_hides_need_no_pin() {
    let world = World::new();
    let (running, _) = staffed(&world).await;
    let manage = open_manage(&running, "1111").await;
    let minutes = async || running.access.data().await.unwrap().hide_after_minutes;
    assert_eq!(put_pin_free(&running, &manage, Some("1111"), true, json!(5)).await.0, 200);

    for good in [1, 60, 10] {
        let (status, body) = put_pin_free(&running, &manage, None, true, json!(good)).await;
        assert_eq!((status, body.get("token")), (200, None), "{body}");
        assert_eq!(minutes().await, good);
    }
    for wrong in [json!(0), json!(61), json!(1.5), json!("7"), Value::Null] {
        let (status, body) = put_pin_free(&running, &manage, None, true, wrong.clone()).await;
        assert_eq!((status, code(&body)), (400, "bad_request"), "{wrong}");
    }
    for body in [json!({ "on": true }), json!({ "hideAfterMinutes": 5 })] {
        let headers = [("X-Manage", manage.as_str())];
        assert_eq!(request_with(&running, "PUT", PIN_FREE, Some(body), &headers).await.0, 400);
    }
    assert_eq!(minutes().await, 10);
}

#[tokio::test]
async fn the_pin_free_mode_is_not_turned_on_without_a_manager() {
    let world = World::new();
    let running = world.start().await;
    let put = |on: bool| request(&running, "PUT", PIN_FREE, Some(json!({ "on": on, "hideAfterMinutes": 5 })));
    let (status, body) = put(true).await;
    assert_eq!((status, code(&body)), (409, "first_manager_needed"));

    // Left on by an earlier manager: nobody's PIN could turn it off.
    running.db.call(|conn| settings::set_pin_free(conn, true)).await.unwrap();
    let (status, body) = put(false).await;
    assert_eq!((status, body.get("token")), (200, None), "{body}");
    assert!(!running.db.call(|conn| settings::pin_free(conn)).await.unwrap());
}

#[tokio::test]
async fn pin_login_is_not_turned_on_while_the_pin_free_mode_is() {
    let world = World::new();
    let running = world.start().await;
    running.db.call(|conn| settings::set_pin_free(conn, true)).await.unwrap();
    let put = |on: bool| {
        let body = json!({ "requirePin": on, "idleLockMinutes": 15 });
        request(&running, "PUT", "/api/access/settings", Some(body))
    };
    let (status, body) = put(true).await;
    assert_eq!((status, code(&body)), (400, "bad_request"), "also without a manager");
    assert_eq!(running.access.data().await.unwrap().idle_lock_minutes, None, "nothing saved");
    assert_eq!(put(false).await.0, 200);
}

/// Leaves a restored-data notice pending.
async fn put_notice(running: &Running) {
    let notice = RestoreNotice { restored_taken_at: settings::now(), restored_at: settings::now() };
    running.db.call(move |conn| settings::set_notice(conn, &notice)).await.unwrap();
}

async fn dismissed_by(running: &Running) -> Option<i64> {
    assert!(running.db.call(|conn| settings::notice(conn)).await.unwrap().is_none(), "dismissed");
    running.db.call(|conn| settings::notice_dismissed_by(conn)).await.unwrap()
}

#[tokio::test]
async fn only_managers_dismiss_the_restored_data_notice() {
    let world = World::new();
    let running = world.start().await;
    put_notice(&running).await;
    assert_eq!(request_with(&running, "POST", DISMISS, None, &[]).await.0, 200, "no manager yet");
    assert_eq!(dismissed_by(&running).await, None);
    drop(running);

    let (running, _) = staffed(&world).await;
    put_notice(&running).await;
    let ana = sign_in(&running, 2).await;
    for headers in [&[][..], &[("X-Session", ana.as_str())]] {
        let (status, body) = request_with(&running, "POST", DISMISS, None, headers).await;
        assert_eq!((status, code(&body)), (403, "manage_locked"));
    }
    assert!(running.db.call(|conn| settings::notice(conn)).await.unwrap().is_some());

    let manage = open_manage(&running, "1111").await;
    let headers = [("X-Session", ana.as_str()), ("X-Manage", manage.as_str())];
    assert_eq!(request_with(&running, "POST", DISMISS, None, &headers).await.0, 200);
    assert_eq!(dismissed_by(&running).await, Some(1));

    put_notice(&running).await;
    let marcelo = sign_in(&running, 1).await;
    assert_eq!(request_with(&running, "POST", DISMISS, None, &[("X-Session", &marcelo)]).await.0, 200);
    assert_eq!(dismissed_by(&running).await, Some(1));
}

// --- pin-free-mode 1.4 ---

#[tokio::test]
async fn nothing_is_locked_while_the_pin_free_mode_is_on() {
    let world = World::new();
    let (running, _) = staffed(&world).await;
    let manage = open_manage(&running, "1111").await;
    assert_eq!(put_pin_free(&running, &manage, Some("1111"), true, json!(5)).await.0, 200);
    for headers in [&[][..], &[("X-Manage", "from-an-earlier-launch")]] {
        for (method, path) in management() {
            let (_, body) = request_with(&running, method, path, Some(json!({})), headers).await;
            assert_ne!(code(&body), "manage_locked", "{method} {path} {headers:?}");
        }
    }
    assert_eq!(put_pin_free(&running, "", Some("1111"), false, json!(5)).await.0, 200);
    all_locked(&running, &[], "once it is off").await;
    all_locked(&running, &[("X-Manage", &manage)], "with the access from before").await;
}

// --- pin-free-mode 2.1 to 2.3: what still needs a PIN ---

/// [`staffed`], with a backup folder and the PIN-free mode on.
async fn pin_free(world: &World) -> (Running, String) {
    let (running, recovery) = staffed(world).await;
    running.backups.save_settings(world.folder(), Some(30)).await.unwrap();
    running.access.save_pin_free(true, 5, Pin::parse("1111")).await.unwrap();
    (running, recovery)
}

async fn with_pin(running: &Running, method: &str, path: &str, body: &Value, pin: Option<&str>) -> (u16, Value) {
    let headers: Vec<_> = pin.map(|pin| ("X-Manager-Pin", pin)).into_iter().collect();
    request_with(running, method, path, Some(body.clone()), &headers).await
}

/// A new management route has to be put in one of the two lists.
#[test]
fn every_management_route_is_in_one_of_the_lists() {
    let source = include_str!("../src/api/mod.rs");
    let (_, routes) = source.split_once("fn management_routes()").unwrap();
    let (routes, _) = routes.split_once("\n}").unwrap();
    let same = |template: &str, path: &str| {
        let (template, path): (Vec<_>, Vec<_>) = (template.split('/').collect(), path.split('/').collect());
        template.len() == path.len() && template.iter().zip(path).all(|(t, p)| t.starts_with('{') || *t == p)
    };
    let mut found = 0;
    for route in routes.split(".route(\"").skip(1) {
        let (template, handlers) = route.split_once('"').unwrap();
        for method in ["get", "post", "put", "patch", "delete"] {
            if handlers.contains(&format!("{method}(")) {
                found += 1;
                let listed = management().any(|(m, path)| m == method.to_uppercase() && same(template, path));
                assert!(listed, "{method} {template} is in neither list");
            }
        }
    }
    assert!(found >= 15, "the routes are read from the source: {found}");
}

#[tokio::test]
async fn only_the_protected_actions_need_a_pin_in_the_pin_free_mode() {
    let world = World::new();
    let (running, _) = pin_free(&world).await;
    for (method, path, body) in NEEDS_PIN {
        let (status, answer) = with_pin(&running, method, path, &body.parse().unwrap(), None).await;
        assert_eq!((status, code(&answer)), (403, "pin_required"), "{method} {path} {body}");
    }
    for (method, path, body) in FREE {
        let (status, answer) = with_pin(&running, method, path, &body.parse().unwrap(), None).await;
        assert!(status < 300, "{method} {path} {body}: {status} {answer}");
    }
}

#[tokio::test]
async fn backups_and_the_recovery_code_need_a_pin_each_time_in_the_pin_free_mode() {
    let world = World::new();
    let (running, recovery) = pin_free(&world).await;
    let backup = running.backups.take_backup().await.unwrap().name;
    let restore = format!("/api/backups/{backup}/restore");
    let other = world.path("Otra carpeta");
    std::fs::create_dir(&other).unwrap();
    let changed_at = || std::fs::metadata(&other).unwrap().modified().unwrap();
    let (other_before, files_before) = (changed_at(), world.files());
    let settings = json!({ "folder": other, "keepDays": 2 });
    let nothing = json!({});
    const NEW_CODE: &str = "/api/access/recovery-code";

    for (method, path, body) in
        [("POST", NEW_CODE, &nothing), ("PUT", "/api/backups/settings", &settings), ("POST", &restore, &nothing)]
    {
        for (pin, expected) in [
            (None, (403, "pin_required")),
            (Some("3333"), (403, "pin_wrong")),
            (Some("111"), (400, "bad_request")),
            (Some("11a1"), (400, "bad_request")),
        ] {
            let (status, answer) = with_pin(&running, method, path, body, pin).await;
            assert_eq!((status, code(&answer)), expected, "{method} {path}, PIN {pin:?}");
        }
    }
    let status = running.backups.status().await.unwrap();
    assert_eq!((status.folder.as_deref(), status.keep_days), (world.folder().to_str(), 30));
    assert_eq!(changed_at(), other_before, "not even a test file in the new folder");
    assert_eq!(world.files(), files_before, "no backup before a restore that was refused");
    assert_eq!(world.restart_count(), 0);
    // The old code still works. Using it gives a new one.
    let recover = |code: &str| {
        let body = json!({ "code": code, "employeeId": 1, "newPin": "1111" });
        plain(&running, "POST", "/api/manage/recover", body)
    };
    let (answer, body) = recover(&recovery).await;
    assert_eq!(answer, 200, "{body}");
    let recovery = body["recoveryCode"].as_str().unwrap().to_owned();

    let (status, body) = with_pin(&running, "POST", NEW_CODE, &nothing, Some("1111")).await;
    assert_eq!(status, 200, "{body}");
    assert_eq!(code(&recover(&recovery).await.1), "recovery_code_wrong");
    assert_eq!(code(&with_pin(&running, "POST", NEW_CODE, &nothing, None).await.1), "pin_required");

    let settings = json!({ "folder": world.folder(), "keepDays": 45 });
    let (status, body) = with_pin(&running, "PUT", "/api/backups/settings", &settings, Some("1111")).await;
    assert_eq!((status, &body["keepDays"]), (200, &json!(45)));

    let (status, body) = with_pin(&running, "POST", &restore, &nothing, Some("1111")).await;
    assert_eq!(status, 202, "{body}");
    world.wait_for_restart(1).await;
}

// --- pin-free-mode 2.4 ---

#[tokio::test]
async fn anyone_dismisses_the_restored_data_notice_in_the_pin_free_mode() {
    let world = World::new();
    let (running, _) = pin_free(&world).await;
    let ana = sign_in(&running, 2).await;
    let manage = open_manage(&running, "1111").await;
    let both = [("X-Session", ana.as_str()), ("X-Manage", manage.as_str())];
    for (headers, by) in [(&both[..1], Some(2)), (&[], None), (&both, Some(2))] {
        put_notice(&running).await;
        let (status, body) = request_with(&running, "POST", DISMISS, None, headers).await;
        assert_eq!(status, 200, "{body}");
        assert_eq!(dismissed_by(&running).await, by, "{headers:?}");
    }

    put_notice(&running).await;
    running.access.save_pin_free(false, 5, Pin::parse("1111")).await.unwrap();
    let (_, body) = request_with(&running, "POST", DISMISS, None, &both[..1]).await;
    assert_eq!(code(&body), "manage_locked");
}
