//! sales, access-control and pin-free-mode specs: exporting the sales, over real
//! HTTP. What the file says is tested in the other `sales_export_` files.

mod common;

use backend::secrets::Pin;
use common::desk::{Desk, code};
use common::xlsx::{Cell, ExcelFile, ORDERS, SUMMARY, number, text};
use common::*;
use serde_json::{Value, json};

const EXPORT: &str = "/api/sales/export";
const DOWNLOAD: &str = "/api/sales/export/download";
const EXCEL: &str = "content-type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/// The access of whoever opens Administrar like that.
async fn open_manage(desk: &Desk, body: Value) -> String {
    let (_, manage) = request_with(&desk.running, "POST", "/api/manage", Some(body), &[]).await;
    manage["token"].as_str().unwrap().to_owned()
}

/// A desk with an order of the 20th, and *Marcelo*'s access.
async fn managed() -> (Desk, String) {
    let desk = Desk::open().await;
    desk.register(1).await;
    let manage = open_manage(&desk, json!({ "pin": "1111" })).await;
    (desk, manage)
}

async fn send(desk: &Desk, manage: &str, (path, body): (&str, Value)) -> RawAnswer {
    let headers = &[("X-Manage", manage)];
    raw_request(&desk.running, Asked { method: "POST", path, body: Some(body), headers }).await
}

/// Exports the 20th to a file with that name.
async fn export(desk: &Desk, manage: &str, name: &str) -> (u16, Value) {
    read(send(desk, manage, (EXPORT, to_place(json!(desk.place(name))))).await)
}

fn to_place(path: Value) -> Value {
    json!({ "from": "2026-12-20", "to": "2026-12-20", "path": path })
}

fn the_20th() -> Value {
    json!({ "from": "2026-12-20", "to": "2026-12-20" })
}

fn read(answer: RawAnswer) -> (u16, Value) {
    (answer.status, serde_json::from_slice(&answer.body).unwrap())
}

fn file(desk: &Desk, name: &str) -> ExcelFile {
    ExcelFile::new(std::fs::read(desk.place(name)).unwrap())
}

#[tokio::test]
async fn it_is_saved_where_it_was_asked_with_its_ending() {
    let (desk, manage) = managed().await;
    for (typed, name) in [("ventas-2026-12-20.xlsx", "ventas-2026-12-20.xlsx"), ("diciembre", "diciembre.xlsx")] {
        assert_eq!(export(&desk, &manage, typed).await, (201, json!({ "file": name })));
        assert_eq!(file(&desk, name).sheets(), [SUMMARY, ORDERS]);
    }
    assert_eq!(desk.world.files(), ["diciembre.xlsx", "ventas-2026-12-20.xlsx"]);
}

#[tokio::test]
async fn it_has_the_orders_of_those_days() {
    let (desk, manage) = managed().await;
    desk.time.set("2026-12-21T12:00:00");
    desk.register(2).await;
    export(&desk, &manage, "a.xlsx").await;
    let rows = file(&desk, "a.xlsx").rows(ORDERS);
    assert_eq!((rows.len(), &rows[1][5]), (2, &number(35)));
    let both = json!({ "from": "2026-12-20", "to": "2026-12-21" });
    let rows = ExcelFile::new(send(&desk, &manage, (DOWNLOAD, both)).await.body).rows(ORDERS);
    assert_eq!((rows.len(), &rows[2][5]), (3, &number(70)));
}

#[tokio::test]
async fn a_downloaded_file_is_the_same_as_a_saved_one() {
    let (desk, manage) = managed().await;
    export(&desk, &manage, "a.xlsx").await;
    let answer = send(&desk, &manage, (DOWNLOAD, the_20th())).await;
    assert_eq!(answer.status, 200);
    assert!(answer.head.to_lowercase().contains(EXCEL), "{}", answer.head);
    assert!(answer.body == std::fs::read(desk.place("a.xlsx")).unwrap(), "the same bytes");
    assert_eq!(desk.world.files(), ["a.xlsx"], "a download leaves nothing on the laptop");
}

#[tokio::test]
async fn an_export_is_not_announced_nor_in_the_history_of_the_orders() {
    let (mut desk, manage) = managed().await;
    desk.announced();
    let history = desk.history().await;
    assert_eq!(export(&desk, &manage, "a.xlsx").await.0, 201);
    assert_eq!(send(&desk, &manage, (DOWNLOAD, the_20th())).await.status, 200);
    assert_eq!((desk.announced(), desk.history().await), (vec![], history));
}

#[tokio::test]
async fn a_file_that_can_not_be_written_is_refused_and_leaves_the_folder_as_it_was() {
    let (desk, manage) = managed().await;
    std::fs::write(desk.place("diciembre.xlsx"), "old").unwrap();
    for name in ["missing/a.xlsx", "diciembre"] {
        assert_eq!(code(&export(&desk, &manage, name).await), (409, "sales_export_failed"), "{name}");
    }
    assert_eq!(desk.world.files(), ["diciembre.xlsx"]);
    assert_eq!(std::fs::read_to_string(desk.place("diciembre.xlsx")).unwrap(), "old");
    assert_eq!(export(&desk, &manage, "diciembre.xlsx").await.0, 201, "it can be tried again");
}

#[tokio::test]
async fn what_is_not_a_place_of_this_laptop_is_a_bad_request() {
    let (desk, manage) = managed().await;
    for path in [json!(null), json!(""), json!("a.xlsx"), json!("./a.xlsx"), json!("/")] {
        let answer = read(send(&desk, &manage, (EXPORT, to_place(path.clone()))).await);
        assert_eq!(code(&answer), (400, "bad_request"), "{path}");
    }
    let without = read(send(&desk, &manage, (EXPORT, the_20th())).await);
    assert_eq!(code(&without), (400, "bad_request"));
}

/// None of them is a period at two in the morning of the 21st, when the
/// business day is still the 20th.
const NO_PERIOD: [&str; 8] = [
    r#"{ "from": "2026-12-20", "to": "2026-12-10" }"#,
    r#"{ "from": "2026-12-01", "to": "2026-12-21" }"#,
    r#"{ "from": "2026-02-30", "to": "2026-12-01" }"#,
    r#"{ "from": "2026-12-01" }"#,
    r#"{ "to": "2026-12-01" }"#,
    r#"{ "from": null, "to": "2026-12-01" }"#,
    r#"{ "period": "today" }"#,
    r#"{ "from": "2026-12-01", "to": "2026-12-02", "period": "today" }"#,
];

#[tokio::test]
async fn days_that_make_no_period_are_a_bad_request_without_any_file() {
    let (desk, manage) = managed().await;
    desk.time.set("2026-12-21T02:00:00");
    for days in NO_PERIOD {
        let mut body: Value = days.parse().unwrap();
        assert_eq!(code(&read(send(&desk, &manage, (DOWNLOAD, body.clone())).await)), (400, "bad_request"), "{days}");
        body["path"] = json!(desk.place("a.xlsx"));
        assert_eq!(code(&read(send(&desk, &manage, (EXPORT, body)).await)), (400, "bad_request"), "{days}");
    }
    assert_eq!(desk.world.files(), [""; 0]);
    assert_eq!(export(&desk, &manage, "a.xlsx").await.0, 201, "the 20th is still today");
}

/// Both routes refuse that access, without any file or amount.
async fn both_refuse(desk: &Desk, manage: &str, expected: (u16, &str)) {
    for request in [(EXPORT, to_place(json!(desk.place("a.xlsx")))), (DOWNLOAD, the_20th())] {
        let answer = read(send(desk, manage, request).await);
        assert_eq!(code(&answer), expected);
        assert_eq!(answer.1.as_object().unwrap().len(), 1, "{}", answer.1);
    }
    assert_eq!(desk.world.files(), [""; 0]);
}

#[tokio::test]
async fn it_needs_what_reading_the_sales_needs() {
    let (desk, manage) = managed().await;
    both_refuse(&desk, "", (403, "manage_locked")).await;
    desk.running.access.close_manage(&manage);
    both_refuse(&desk, &manage, (403, "manage_locked")).await;

    desk.running.access.save_pin_free(true, 5, Pin::parse("1111")).await.unwrap();
    let without_pin = open_manage(&desk, json!({})).await;
    both_refuse(&desk, &without_pin, (403, "pin_required")).await;
    let with_pin = open_manage(&desk, json!({ "pin": "1111" })).await;
    assert_eq!(export(&desk, &with_pin, "a.xlsx").await.0, 201);
}

#[tokio::test]
async fn it_says_which_restaurant_it_is_of() {
    let (desk, manage) = managed().await;
    let named = Some(json!({ "name": "Sabor" }));
    assert_eq!(request_with(&desk.running, "PUT", "/api/restaurant", named, &[("X-Manage", &manage)]).await.0, 200);
    export(&desk, &manage, "a.xlsx").await;
    assert_eq!(file(&desk, "a.xlsx").rows(SUMMARY)[0], [text("Sabor"), Cell::Empty, Cell::Empty, Cell::Empty]);
}
