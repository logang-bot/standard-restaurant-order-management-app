//! Who can read the sales: a manager, and always with a PIN.

mod common;

use backend::Running;
use backend::secrets::Pin;
use common::desk::{Desk, code};
use common::request_with;
use serde_json::{Value, json};

const SALES: &str = "/api/sales";
const PIN_FREE: &str = "/api/access/pin-free";
const LOCKED: (u16, &str) = (403, "manage_locked");
const NEEDS_PIN: (u16, &str) = (403, "pin_required");

async fn open_manage(running: &Running, pin: Option<&str>) -> (u16, Value) {
    let body = pin.map_or(json!({}), |pin| json!({ "pin": pin }));
    request_with(running, "POST", "/api/manage", Some(body), &[]).await
}

/// The access that a PIN gives, or no PIN.
async fn access(running: &Running, pin: Option<&str>) -> String {
    let (status, body) = open_manage(running, pin).await;
    assert_eq!(status, 200, "{body}");
    body["token"].as_str().unwrap().to_owned()
}

/// The status and the code. A refusal has no amounts.
async fn read(running: &Running, manage: &str) -> (u16, String) {
    let answer = request_with(running, "GET", SALES, None, &[("X-Manage", manage)]).await;
    assert_eq!(answer.1.get("totalCentavos").is_some(), answer.0 == 200, "{}", answer.1);
    let (status, code) = code(&answer);
    (status, code.to_owned())
}

fn refused((status, code): (u16, &str)) -> (u16, String) {
    (status, code.to_owned())
}

fn given() -> (u16, String) {
    (200, "none".to_owned())
}

/// With *Marcelo*'s access and PIN.
async fn put_pin_free(running: &Running, manage: &str, (on, minutes): (bool, u32)) {
    let headers = [("X-Manage", manage), ("X-Manager-Pin", "1111")];
    let body = json!({ "on": on, "hideAfterMinutes": minutes });
    assert_eq!(request_with(running, "PUT", PIN_FREE, Some(body), &headers).await.0, 200);
}

/// The desk in the PIN-free mode, with another manager, *Rosa* (3, PIN 2222),
/// and a PIN for *Ana*: 3333.
async fn pin_free() -> Desk {
    let desk = Desk::open().await;
    let access = &desk.running.access;
    let pin = |text| Pin::parse(text);
    access.create_employee("Rosa".into(), backend::employees::Role::Manager, pin("2222"), None).await.unwrap();
    let new_pin = backend::access::Changes { pin: Some(pin("3333")), ..Default::default() };
    access.update_employee(2, new_pin, None).await.unwrap();
    access.save_pin_free(true, 5, pin("1111")).await.unwrap();
    desk
}

#[tokio::test]
async fn the_sales_need_the_current_manager_access() {
    let desk = Desk::open().await;
    assert_eq!(read(&desk.running, "").await, refused(LOCKED));
    let manage = access(&desk.running, Some("1111")).await;
    assert_eq!(read(&desk.running, &manage).await, given());
    assert_eq!(request_with(&desk.running, "DELETE", "/api/manage", None, &[("X-Manage", &manage)]).await.0, 204);
    assert_eq!(read(&desk.running, &manage).await, refused(LOCKED));
}

#[tokio::test]
async fn a_receptionist_reads_everything_else() {
    let desk = Desk::open().await;
    let session = [("X-Session", desk.session.as_str())];
    assert_eq!(code(&request_with(&desk.running, "GET", SALES, None, &session).await), LOCKED);
    for path in ["/api/menu", "/api/orders", "/api/reservations", "/api/tickets"] {
        assert_eq!(request_with(&desk.running, "GET", path, None, &session).await.0, 200, "{path}");
    }
}

#[tokio::test]
async fn in_the_pin_free_mode_they_need_a_managers_pin() {
    let desk = pin_free().await;
    let running = &desk.running;
    assert_eq!(read(running, "").await, refused(NEEDS_PIN));
    let without_pin = access(running, None).await;
    assert_eq!(read(running, &without_pin).await, refused(NEEDS_PIN));
    let manage = access(running, Some("2222")).await;
    for _ in 0..2 {
        assert_eq!(read(running, &manage).await, given(), "for as long as the access lasts");
    }
}

#[tokio::test]
async fn a_pin_that_is_not_a_managers_does_not_open_them() {
    let desk = pin_free().await;
    let without_pin = access(&desk.running, None).await;
    for wrong in ["3333", "0000"] {
        assert_eq!(code(&open_manage(&desk.running, Some(wrong)).await), (403, "pin_wrong"));
        assert_eq!(read(&desk.running, &without_pin).await, refused(NEEDS_PIN));
    }
}

#[tokio::test]
async fn that_pin_ends_with_the_access_or_with_its_manager() {
    let desk = pin_free().await;
    let running = &desk.running;
    let manage = access(running, Some("2222")).await;
    running.access.close_manage(&manage);
    assert_eq!(read(running, &manage).await, refused(NEEDS_PIN));

    let manage = access(running, Some("2222")).await;
    let off = backend::access::Changes { active: Some(false), ..Default::default() };
    running.access.update_employee(3, off, Pin::parse("1111")).await.unwrap();
    assert_eq!(read(running, &manage).await, refused(NEEDS_PIN));
}

#[tokio::test]
async fn turning_the_mode_on_ends_the_access_from_before() {
    let desk = Desk::open().await;
    let running = &desk.running;
    let manage = access(running, Some("1111")).await;
    assert_eq!(read(running, &manage).await, given());
    put_pin_free(running, &manage, (true, 5)).await;
    assert_eq!(read(running, &manage).await, refused(NEEDS_PIN));

    let manage = access(running, Some("1111")).await;
    put_pin_free(running, &manage, (true, 10)).await;
    assert_eq!(read(running, &manage).await, given(), "only its minutes changed");
}

#[tokio::test]
async fn without_the_mode_the_pin_of_administrar_is_enough_again() {
    let desk = pin_free().await;
    let running = &desk.running;
    let without_pin = access(running, None).await;
    put_pin_free(running, &without_pin, (false, 10)).await;
    assert_eq!(read(running, &without_pin).await, refused(LOCKED), "the mode is off");
    let manage = access(running, Some("1111")).await;
    assert_eq!(read(running, &manage).await, given());
}

#[tokio::test]
async fn the_pin_of_the_sales_allows_nothing_else() {
    let desk = pin_free().await;
    let manage = access(&desk.running, Some("1111")).await;
    assert_eq!(read(&desk.running, &manage).await, given());
    let new_code = request_with(&desk.running, "POST", "/api/access/recovery-code", None, &[("X-Manage", &manage)]).await;
    assert_eq!(code(&new_code), NEEDS_PIN);
}
