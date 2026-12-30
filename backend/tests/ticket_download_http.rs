//! tickets spec: downloading the PDF of a ticket, for whoever can't choose a
//! place on this laptop. Over real HTTP.

mod common;

use common::desk::{Desk, code};
use common::*;
use serde_json::{Value, json};

/// Downloads it as *Ana*.
async fn download(desk: &Desk, order: i64) -> RawAnswer {
    let path = format!("/api/orders/{order}/ticket/pdf/download");
    let headers = &[("X-Session", desk.session.as_str())];
    raw_request(&desk.running, Asked { method: "POST", path: &path, body: None, headers }).await
}

fn refusal(answer: &RawAnswer) -> (u16, Value) {
    (answer.status, serde_json::from_slice(&answer.body).unwrap())
}

#[tokio::test]
async fn a_downloaded_pdf_is_the_same_file_as_a_saved_one() {
    let desk = Desk::open().await;
    let id = desk.register(1).await;
    let saved = desk.send(&format!("/api/orders/{id}/ticket/pdf"), json!({ "path": desk.place("a.pdf") })).await;
    assert_eq!(saved.0, 201);
    let answer = download(&desk, id).await;
    assert_eq!(answer.status, 200);
    assert!(answer.head.to_lowercase().contains("content-type: application/pdf"), "{}", answer.head);
    assert_eq!(answer.body, std::fs::read(desk.place("a.pdf")).unwrap());
}

#[tokio::test]
async fn a_download_is_recorded_like_a_saved_pdf_and_not_announced() {
    let mut desk = Desk::open().await;
    let id = desk.register(1).await;
    desk.announced();
    download(&desk, id).await;
    let who = "SELECT employee_id FROM order_events WHERE kind = 'pdf_saved'";
    let by = desk.running.db.call(move |conn| conn.query_row(who, [], |row| row.get::<_, i64>(0))).await.unwrap();
    assert_eq!(by, 2);
    assert_eq!(desk.recorded("pdf_saved").await, 1);
    assert_eq!(desk.announced(), [""; 0]);
    assert_eq!(desk.world.files(), [""; 0]);
}

#[tokio::test]
async fn nobody_downloads_a_pdf_without_being_the_current_user() {
    let desk = Desk::open().await;
    let path = format!("/api/orders/{}/ticket/pdf/download", desk.register(1).await);
    let answer = request_with(&desk.running, "POST", &path, None, &[]).await;
    assert_eq!(code(&answer), (403, "session_required"));
    assert_eq!(desk.recorded("pdf_saved").await, 0);
}

#[tokio::test]
async fn an_unknown_order_has_nothing_to_download() {
    let desk = Desk::open().await;
    assert_eq!(code(&refusal(&download(&desk, 999).await)), (404, "order_not_found"));
    assert_eq!(desk.recorded("pdf_saved").await, 0);
}
