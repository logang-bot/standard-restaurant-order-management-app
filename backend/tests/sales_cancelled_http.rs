//! `/api/sales/cancelled` over real HTTP.

mod common;

use backend::secrets::Pin;
use common::desk::{Desk, code};
use common::request_with;
use serde_json::{Value, json};

const CANCELLED: &str = "/api/sales/cancelled";
const TODAY: &str = "?from=2026-12-20&to=2026-12-20";

async fn read(desk: &Desk, manage: &str, query: &str) -> (u16, Value) {
    request_with(&desk.running, "GET", &format!("{CANCELLED}{query}"), None, &[("X-Manage", manage)]).await
}

async fn open_manage(desk: &Desk, body: Value) -> String {
    let (_, manage) = request_with(&desk.running, "POST", "/api/manage", Some(body), &[]).await;
    manage["token"].as_str().unwrap().to_owned()
}

/// A desk with *Marcelo*'s access and three orders, two of them cancelled.
async fn with_two_cancelled() -> (Desk, String) {
    let desk = Desk::open().await;
    for n in 1..=3 {
        desk.register(n).await;
    }
    for order in [1, 3] {
        let reason = json!({ "reason": format!("Motivo {order}") });
        assert_eq!(desk.send(&format!("/api/orders/{order}/cancel"), reason).await.0, 200);
    }
    let manage = open_manage(&desk, json!({ "pin": "1111" })).await;
    (desk, manage)
}

fn row(n: i64) -> Value {
    json!({
        "id": n, "businessDay": "2026-12-20", "number": n, "customerName": format!("Cliente {n}"),
        "reason": format!("Motivo {n}"), "cancelledBy": "Ana",
    })
}

#[tokio::test]
async fn the_newest_go_first_and_the_next_page_after_the_last_one() {
    let (desk, manage) = with_two_cancelled().await;
    let all = json!({ "orders": [row(3), row(1)], "more": false });
    assert_eq!(read(&desk, &manage, TODAY).await, (200, all));
    let after_the_third = json!({ "orders": [row(1)], "more": false });
    assert_eq!(read(&desk, &manage, &format!("{TODAY}&before=3")).await, (200, after_the_third));
}

const REFUSED: [&str; 7] = [
    "",
    "?from=2026-12-20",
    "?to=2026-12-20",
    "?period=today",
    "?from=2026-12-20&to=2026-12-19",
    "?from=2026-12-20&to=2026-12-21",
    "?from=2026-12-20&to=2026-12-20&before=x",
];

#[tokio::test]
async fn it_needs_both_days_and_that_they_make_a_period() {
    let (desk, manage) = with_two_cancelled().await;
    for query in REFUSED {
        assert_eq!(code(&read(&desk, &manage, query).await), (400, "bad_request"), "{query}");
    }
}

#[tokio::test]
async fn it_is_refused_as_the_sales_are() {
    let (desk, _) = with_two_cancelled().await;
    let without = read(&desk, "", TODAY).await;
    assert_eq!((code(&without), without.1.get("orders")), ((403, "manage_locked"), None));

    desk.running.access.save_pin_free(true, 5, Pin::parse("1111")).await.unwrap();
    let without_pin = open_manage(&desk, json!({})).await;
    let refused = read(&desk, &without_pin, TODAY).await;
    assert_eq!((code(&refused), refused.1.get("orders")), ((403, "pin_required"), None));
    let manage = open_manage(&desk, json!({ "pin": "1111" })).await;
    assert_eq!(read(&desk, &manage, TODAY).await.0, 200);
}
