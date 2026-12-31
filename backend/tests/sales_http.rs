//! `/api/sales` over real HTTP: its answer, its periods and its refusals.
//! What is added up is tested in the other `sales_` files, and who can read it
//! in `sales_access.rs`.

mod common;

use common::desk::{Desk, code};
use common::request_with;
use serde_json::{Value, json};

const SALES: &str = "/api/sales";

/// A desk, and *Marcelo*'s access.
async fn managed() -> (Desk, String) {
    let desk = Desk::open().await;
    let (_, manage) = request_with(&desk.running, "POST", "/api/manage", Some(json!({ "pin": "1111" })), &[]).await;
    (desk, manage["token"].as_str().unwrap().to_owned())
}

async fn read(desk: &Desk, manage: &str, query: &str) -> (u16, Value) {
    request_with(&desk.running, "GET", &format!("{SALES}{query}"), None, &[("X-Manage", manage)]).await
}

/// The first and last day of an answer, and its orders.
async fn days(desk: &Desk, manage: &str, query: &str) -> (Value, Value, Value) {
    let (status, body) = read(desk, manage, query).await;
    assert_eq!(status, 200, "{query}: {body}");
    (body["from"].clone(), body["to"].clone(), body["orders"].clone())
}

/// 1 *Silpancho* on the 19th at one, 2 on the 20th at noon, and an order of
/// that day that was cancelled.
async fn sell_on_two_days(desk: &Desk) {
    desk.time.set("2026-12-19T13:00:00");
    desk.register(1).await;
    desk.time.set("2026-12-20T12:41:00");
    desk.register(2).await;
    let cancelled = desk.register(3).await;
    let reason = json!({ "reason": "El cliente se fue" });
    assert_eq!(desk.send(&format!("/api/orders/{cancelled}/cancel"), reason).await.0, 200);
}

const BOTH_DAYS: &str = r#"{
    "today": "2026-12-20", "from": "2026-12-19", "to": "2026-12-20",
    "orders": 2, "totalCentavos": 10500, "averageCentavos": 5250,
    "services": {
        "dineIn": { "orders": 2, "totalCentavos": 10500 },
        "takeaway": { "orders": 0, "totalCentavos": 0 }
    },
    "timeline": { "unit": "day", "bars": [
        { "from": "2026-12-19", "to": "2026-12-19", "orders": 1, "totalCentavos": 3500 },
        { "from": "2026-12-20", "to": "2026-12-20", "orders": 1, "totalCentavos": 7000 }
    ] },
    "hours": [
        { "hour": 12, "orders": 1, "totalCentavos": 7000 },
        { "hour": 13, "orders": 1, "totalCentavos": 3500 }
    ],
    "categories": [{ "id": 1, "name": "Platos", "color": "red", "quantity": 3, "totalCentavos": 10500 }],
    "dishes": [{ "id": 1, "name": "Silpancho", "categoryId": 1, "quantity": 3, "totalCentavos": 10500 }],
    "cancelled": { "orders": 1, "reasons": [{ "reason": "El cliente se fue", "orders": 1 }], "others": 0 }
}"#;

#[tokio::test]
async fn the_answer_has_every_part() {
    let (desk, manage) = managed().await;
    sell_on_two_days(&desk).await;
    assert_eq!(read(&desk, &manage, "?from=2026-12-19&to=2026-12-20").await, (200, BOTH_DAYS.parse().unwrap()));
}

#[tokio::test]
async fn a_day_without_orders_has_nulls_and_empty_lists() {
    let (desk, manage) = managed().await;
    let undone = desk.register(1).await;
    assert_eq!(desk.send(&format!("/api/orders/{undone}/undo"), json!({})).await.0, 200);
    let (_, body) = read(&desk, &manage, "").await;
    assert_eq!((&body["orders"], &body["totalCentavos"]), (&json!(0), &json!(0)));
    assert_eq!((&body["averageCentavos"], &body["timeline"]), (&Value::Null, &Value::Null));
    for list in ["hours", "categories", "dishes"] {
        assert_eq!(body[list], json!([]), "{list}");
    }
    assert_eq!(body["cancelled"], json!({ "orders": 1, "reasons": [{ "reason": null, "orders": 1 }], "others": 0 }));
}

#[tokio::test]
async fn without_a_period_it_is_the_business_day() {
    let (desk, manage) = managed().await;
    desk.register(1).await;
    for (now, day, orders) in [("2026-12-21T02:00:00", "2026-12-20", 1), ("2026-12-21T04:00:00", "2026-12-21", 0)] {
        desk.time.set(now);
        let (_, body) = read(&desk, &manage, "").await;
        let found = (&body["today"], &body["from"], &body["to"], &body["orders"]);
        assert_eq!(found, (&json!(day), &json!(day), &json!(day), &json!(orders)), "at {now}");
    }
}

/// What is asked for on the 20th, the days that it means, and their orders.
const PERIODS: [(&str, &str, &str, i64); 6] = [
    ("?period=today", "2026-12-20", "2026-12-20", 1),
    ("?period=yesterday", "2026-12-19", "2026-12-19", 1),
    ("?period=this_week", "2026-12-14", "2026-12-20", 3),
    ("?period=this_month", "2026-12-01", "2026-12-20", 3),
    ("?period=last_month", "2026-11-01", "2026-11-30", 1),
    ("?from=2026-11-30&to=2026-12-14", "2026-11-30", "2026-12-14", 2),
];

#[tokio::test]
async fn each_named_period_and_a_range() {
    let (desk, manage) = managed().await;
    for (n, day) in (1..).zip(["2026-11-30", "2026-12-14", "2026-12-19", "2026-12-20"]) {
        desk.time.set(&format!("{day}T12:00:00"));
        desk.register(n).await;
    }
    for (query, from, to, orders) in PERIODS {
        assert_eq!(days(&desk, &manage, query).await, (json!(from), json!(to), json!(orders)), "{query}");
    }
}

/// None of them is a period at two in the morning of the 21st, when the
/// business day is still the 20th.
const NO_PERIOD: [&str; 8] = [
    "?from=2026-02-30&to=2026-12-01",
    "?period=ayer",
    "?from=2026-12-20&to=2026-12-10",
    "?from=2026-12-01&to=2026-12-21",
    "?from=2026-12-01",
    "?to=2026-12-01",
    "?period=today&from=2026-12-01&to=2026-12-02",
    "?day=2026-12-01",
];

#[tokio::test]
async fn what_makes_no_period_is_a_bad_request() {
    let (desk, manage) = managed().await;
    desk.time.set("2026-12-21T02:00:00");
    for query in NO_PERIOD {
        let answer = read(&desk, &manage, query).await;
        assert_eq!(code(&answer), (400, "bad_request"), "{query}");
        assert!(answer.1.get("totalCentavos").is_none(), "{query}");
    }
    assert_eq!(days(&desk, &manage, "?from=2026-12-01&to=2026-12-20").await.1, "2026-12-20");
}

#[tokio::test]
async fn reading_announces_and_records_nothing() {
    let (mut desk, manage) = managed().await;
    desk.register(1).await;
    desk.announced();
    let history = desk.history().await;
    for query in ["", "?period=this_month"] {
        assert_eq!(read(&desk, &manage, query).await.0, 200);
    }
    assert_eq!((desk.announced(), desk.history().await), (vec![], history));
}
