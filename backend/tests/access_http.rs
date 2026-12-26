//! The access and employee endpoints over real HTTP, what needs manager
//! access, and `access.changed` over a real WebSocket. The rules themselves
//! are tested in `access.rs` and `employees.rs`.

mod common;

use std::time::Duration;

use backend::settings::{self, RestoreNotice};
use backend::{Config, Running, start};
use common::*;
use futures_util::StreamExt;
use serde_json::{Value, json};
use tokio_tungstenite::tungstenite::Message;

const EMPLOYEES: &str = "/api/employees";
const DISMISS: &str = "/api/backups/restore-notice/dismiss";

/// Every route that needs manager access.
const MANAGEMENT: &[(&str, &str)] = &[
    ("POST", EMPLOYEES),
    ("PATCH", "/api/employees/1"),
    ("PUT", "/api/access/settings"),
    ("POST", "/api/access/recovery-code"),
    ("POST", "/api/menu/categories"),
    ("PATCH", "/api/menu/categories/1"),
    ("POST", "/api/menu/categories/1/move"),
    ("POST", "/api/menu/items"),
    ("PATCH", "/api/menu/items/1"),
    ("POST", "/api/menu/items/1/move"),
    ("POST", "/api/backups"),
    ("PUT", "/api/backups/settings"),
    ("PUT", "/api/restaurant"),
    ("POST", "/api/backups/pedidos-2026-12-18_143000.db/restore"),
];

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
    for (method, path) in MANAGEMENT {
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
    for (method, path) in MANAGEMENT {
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
