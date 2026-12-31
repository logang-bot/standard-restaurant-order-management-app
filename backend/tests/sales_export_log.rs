//! sales spec: each exported file leaves a line in the log. The log is one for
//! all these tests, so each one exports days of its own.

mod common;

use std::sync::LazyLock;

use backend::Running;
use common::captured::{Captured, has_word};
use common::desk::Desk;
use common::*;
use serde_json::{Value, json};

const EXPORT: &str = "/api/sales/export";
const DOWNLOAD: &str = "/api/sales/export/download";
static LOG: LazyLock<Captured> = LazyLock::new(Captured::everything);

/// A desk with the log on, and *Marcelo*'s access. *Ana* is the current user.
async fn logged_desk() -> (Desk, String) {
    LazyLock::force(&LOG);
    let desk = Desk::open().await;
    let pin = Some(json!({ "pin": "1111" }));
    let (_, manage) = request_with(&desk.running, "POST", "/api/manage", pin, &[]).await;
    (desk, manage["token"].as_str().unwrap().to_owned())
}

/// The status of a request as *Ana*, with that access.
async fn send(desk: &Desk, manage: &str, (path, body): (&str, Value)) -> u16 {
    let headers = &[("X-Session", desk.session.as_str()), ("X-Manage", manage)];
    raw_request(&desk.running, Asked { method: "POST", path, body: Some(body), headers }).await.status
}

fn from(day: &str) -> Value {
    json!({ "from": day, "to": "2026-12-20" })
}

fn from_to_place(day: &str, path: std::path::PathBuf) -> Value {
    json!({ "from": day, "to": "2026-12-20", "path": path })
}

/// The lines about exports from that day on.
fn exports_from(day: &str) -> Vec<String> {
    let text = LOG.text();
    let lines = text.lines().filter(|line| line.contains("sales exported") && line.contains(&format!("from={day}")));
    lines.map(str::to_owned).collect()
}

#[tokio::test]
async fn a_saved_and_a_downloaded_file_leave_the_same_line() {
    let (desk, manage) = logged_desk().await;
    let saved = (EXPORT, from_to_place("2026-12-01", desk.place("a.xlsx")));
    assert_eq!(send(&desk, &manage, saved).await, 201);
    assert_eq!(send(&desk, &manage, (DOWNLOAD, from("2026-12-01"))).await, 200);
    let lines = exports_from("2026-12-01");
    assert_eq!((lines.len(), &lines[0]), (2, &lines[1]));
    for part in ["INFO", "manager=Marcelo", "manager_id=1", "from=2026-12-01", "to=2026-12-20"] {
        assert!(lines[0].contains(part), "{part} in {}", lines[0]);
    }
    assert!(!lines[0].contains("Ana"), "{}", lines[0]);
}

#[tokio::test]
async fn what_was_not_made_leaves_none() {
    let (desk, manage) = logged_desk().await;
    let missing = from_to_place("2026-12-02", desk.place("missing").join("a.xlsx"));
    assert_eq!(send(&desk, &manage, (EXPORT, missing)).await, 409);
    assert_eq!(send(&desk, &manage, (EXPORT, from_to_place("2026-12-02", "a.xlsx".into()))).await, 400);
    assert_eq!(send(&desk, "", (DOWNLOAD, from("2026-12-02"))).await, 403);
    assert_eq!(exports_from("2026-12-02"), [""; 0]);
}

/// 37 *Silpanchos* add up to Bs 1.295,00.
#[tokio::test]
async fn nothing_in_the_log_says_how_much_who_bought_or_where_it_is() {
    let (desk, manage) = logged_desk().await;
    desk.register(37).await;
    std::fs::create_dir(desk.place("De Zenobia")).unwrap();
    for (name, status) in [("De Zenobia/eustaquio.xlsx", 201), ("De Zenobia/missing/eustaquio.xlsx", 409)] {
        assert_eq!(send(&desk, &manage, (EXPORT, from_to_place("2026-12-03", desk.place(name)))).await, status);
    }
    let log = LOG.text();
    for secret in ["Zenobia", "eustaquio", "Cliente 37", "129500", "1295"] {
        assert!(!has_word(&log, secret), "{secret} is in the log");
    }
}

/// An access that needed no PIN.
async fn without_a_manager(running: &Running) -> String {
    running.access.open_manage(None).await.unwrap()
}

#[tokio::test]
async fn before_there_is_a_manager_it_says_nobody() {
    LazyLock::force(&LOG);
    let world = World::new();
    let running = world.start().await;
    let manage = without_a_manager(&running).await;
    let days = Some(json!({ "from": "2020-02-03", "to": "2020-02-04" }));
    let headers = &[("X-Manage", manage.as_str())];
    let answer = raw_request(&running, Asked { method: "POST", path: DOWNLOAD, body: days, headers }).await;
    assert_eq!(answer.status, 200);
    assert!(exports_from("2020-02-03")[0].contains("manager=nobody"), "{:?}", exports_from("2020-02-03"));
}
