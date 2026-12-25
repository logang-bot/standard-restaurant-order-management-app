//! The `/api/backups` endpoints over real HTTP, and the status event over a
//! real WebSocket.

mod common;

use std::sync::{Mutex, mpsc};
use std::time::Duration;

use backend::backup::CopyFile;
use backend::settings::CopyKind;
use backend::{Running, start};
use common::*;
use futures_util::StreamExt;
use serde_json::{Value, json};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio_tungstenite::tungstenite::Message;

const DEC_18: &str = "pedidos-2026-12-18_143000.db";
const DEC_18_AT: &str = "2026-12-18T18:30:00Z";

/// One request on its own connection.
async fn request(running: &Running, method: &str, path: &str, body: Option<Value>) -> (u16, Value) {
    let body = body.map(|b| b.to_string()).unwrap_or_default();
    let head = format!(
        "{method} {path} HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\
         Authorization: Bearer {}\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n",
        running.token,
        body.len()
    );
    let mut stream = tokio::net::TcpStream::connect(running.addr).await.unwrap();
    stream.write_all(head.as_bytes()).await.unwrap();
    stream.write_all(body.as_bytes()).await.unwrap();
    let mut response = Vec::new();
    stream.read_to_end(&mut response).await.unwrap();
    let response = String::from_utf8(response).unwrap();
    let (head, body) = response.split_once("\r\n\r\n").unwrap();
    let status = head.split(' ').nth(1).unwrap().parse().unwrap();
    (status, serde_json::from_str(body).unwrap_or(Value::Null))
}

/// The error code of a refused request. No error may reveal a path.
async fn refused(running: &Running, world: &World, method: &str, path: &str, body: Option<Value>) -> (u16, String) {
    let (status, body) = request(running, method, path, body).await;
    let text = body.to_string();
    for leak in [world.path("").to_str().unwrap(), "os error", "Copias", "No such file"] {
        assert!(!text.contains(leak), "leaks {leak:?}: {text}");
    }
    (status, body["error"]["code"].as_str().unwrap_or("<no code>").to_owned())
}

fn settings_body(folder: &std::path::Path, keep_days: Value) -> Option<Value> {
    Some(json!({ "folder": folder, "keepDays": keep_days }))
}

const SETTINGS: &str = "/api/backups/settings";

#[tokio::test]
async fn status_before_and_after_setting_a_folder() {
    let world = World::new();
    let running = world.start().await;
    let (status, body) = request(&running, "GET", "/api/backups", None).await;
    assert_eq!(status, 200);
    assert_eq!(
        body,
        json!({
            "folder": null, "keepDays": 30, "lastSuccessAt": null, "lastError": null,
            "warning": "no_folder", "folderReachable": false, "restoreNotice": null, "backups": []
        })
    );

    // The folder's name has a space and an accent.
    let (status, body) = request(&running, "PUT", SETTINGS, settings_body(&world.folder(), json!(90))).await;
    assert_eq!(status, 200);
    assert_eq!(body["folder"], world.folder().to_str().unwrap());
    assert_eq!((&body["keepDays"], &body["warning"]), (&json!(90), &json!("stale")));
    assert!(world.files().is_empty(), "the write test leaves nothing behind");
}

#[tokio::test]
async fn invalid_settings_are_refused_and_keep_the_previous_ones() {
    let world = World::new();
    let running = world.start_configured().await;
    for days in [json!(1), json!(366), json!(2.5), json!(-3), json!("30"), json!(null)] {
        let answer = refused(&running, &world, "PUT", SETTINGS, settings_body(&world.folder(), days.clone())).await;
        assert_eq!(answer, (400, "bad_request".into()), "{days}");
    }
    assert_eq!(
        refused(&running, &world, "PUT", SETTINGS, Some(json!({ "keepDays": 30 }))).await,
        (400, "bad_request".into())
    );
    let file = world.path("a-file");
    std::fs::write(&file, b"x").unwrap();
    for folder in [world.path("missing"), file, "relative/folder".into(), "".into()] {
        let answer = refused(&running, &world, "PUT", SETTINGS, settings_body(&folder, json!(60))).await;
        assert_eq!(answer, (400, "backup_folder_invalid".into()), "{}", folder.display());
    }
    let (_, body) = request(&running, "GET", "/api/backups", None).await;
    assert_eq!(body["folder"], world.folder().to_str().unwrap());
    assert_eq!(body["keepDays"], 30);

    for days in [2, 365] {
        let (status, _) = request(&running, "PUT", SETTINGS, settings_body(&world.folder(), json!(days))).await;
        assert_eq!(status, 200, "{days} is in range");
    }
}

#[cfg(unix)]
#[tokio::test]
async fn read_only_folder_is_invalid() {
    use std::os::unix::fs::PermissionsExt;
    let world = World::new();
    let running = world.start().await;
    let folder = world.path("read-only");
    std::fs::create_dir(&folder).unwrap();
    std::fs::set_permissions(&folder, std::fs::Permissions::from_mode(0o555)).unwrap();
    let answer = refused(&running, &world, "PUT", SETTINGS, settings_body(&folder, json!(30))).await;
    assert_eq!(answer, (400, "backup_folder_invalid".into()));
    assert!(files_in(&folder).is_empty());
}

#[tokio::test]
async fn backup_now_returns_the_backup_and_the_status() {
    let world = World::new();
    let running = world.start_configured().await;
    let (status, body) = request(&running, "POST", "/api/backups", None).await;
    assert_eq!(status, 201);
    assert_eq!(world.files(), [body["backup"]["name"].as_str().unwrap()]);
    assert_eq!(body["backup"]["kind"], "regular");
    assert_eq!(body["backup"]["sourceEmpty"], true);
    assert_eq!(body["backup"]["restoringTakenAt"], Value::Null);
    assert!(body["backup"]["sizeBytes"].as_u64().unwrap() > 0);
    assert_eq!(body["status"]["warning"], "none");
    assert_eq!(body["status"]["backups"][0], body["backup"]);
}

#[tokio::test]
async fn backup_now_errors() {
    let world = World::new();
    let running = world.start().await;
    let backup = || refused(&running, &world, "POST", "/api/backups", None);
    assert_eq!(backup().await, (409, "backup_folder_unavailable".into()), "no folder set");

    running.backups.save_settings(world.folder(), 30).await.unwrap();
    std::fs::remove_dir_all(world.folder()).unwrap();
    assert_eq!(backup().await, (409, "backup_folder_unavailable".into()), "unreachable");

    let (status, body) = request(&running, "GET", "/api/backups", None).await;
    assert_eq!(status, 200);
    assert_eq!((&body["folderReachable"], &body["backups"]), (&json!(false), &json!([])));
    assert_eq!(body["lastError"]["code"], "backup_folder_unavailable");
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn busy_and_failed_backups() {
    let world = World::new();
    world.put_backup(DEC_18, DEC_18_AT, CopyKind::Regular, &[1]);
    let (started_tx, started_rx) = mpsc::channel();
    let (release_tx, release_rx) = mpsc::channel::<()>();
    let gate = Mutex::new((started_tx, release_rx));
    let mut config = world.config();
    config.copy_file = CopyFile::new(move |_, _| {
        let gate = gate.lock().unwrap();
        let _ = gate.0.send(()); // nobody listens the second time
        let _ = gate.1.recv();
        Err(std::io::Error::other("disk full at /secret/path (os error 28)"))
    });
    let running = start(config).await.unwrap();
    running.backups.save_settings(world.folder(), 30).await.unwrap();

    let slow = async { refused(&running, &world, "POST", "/api/backups", None).await };
    let others = async {
        tokio::task::spawn_blocking(move || {
            started_rx.recv_timeout(Duration::from_secs(10)).expect("the first backup started");
        }).await.unwrap();
        let restore = format!("/api/backups/{DEC_18}/restore");
        for path in ["/api/backups", &restore] {
            let answer = refused(&running, &world, "POST", path, None).await;
            assert_eq!(answer, (409, "backup_in_progress".into()), "{path}");
        }
        release_tx.send(()).unwrap();
    };
    let (slow, ()) = tokio::join!(slow, others);
    assert_eq!(slow, (500, "backup_failed".into()));

    drop(release_tx);
    let answer = refused(&running, &world, "POST", &format!("/api/backups/{DEC_18}/restore"), None).await;
    assert_eq!(answer, (500, "restore_failed".into()));
}

#[tokio::test]
async fn restore_errors_and_success() {
    let world = World::new();
    world.put_backup(DEC_18, DEC_18_AT, CopyKind::Regular, &[1]);
    let damaged = "pedidos-2026-12-01_000000.db";
    std::fs::write(world.folder().join(damaged), b"not a database").unwrap();
    let newer = "pedidos-2026-12-02_000000.db";
    std::fs::copy(world.folder().join(DEC_18), world.folder().join(newer)).unwrap();
    rusqlite::Connection::open(world.folder().join(newer))
        .unwrap()
        .execute_batch("PRAGMA user_version = 99")
        .unwrap();
    let running = world.start_configured().await;

    for (name, status, code) in [
        ("pedidos-2026-11-11_111111.db", 404, "backup_not_found"),
        ("..%2Fpedidos.db", 404, "backup_not_found"),
        (damaged, 422, "backup_invalid"),
        (newer, 422, "backup_too_new"),
    ] {
        let answer = refused(&running, &world, "POST", &format!("/api/backups/{name}/restore"), None).await;
        assert_eq!(answer, (status, code.into()), "{name}");
    }

    let (status, _) = request(&running, "POST", &format!("/api/backups/{DEC_18}/restore"), None).await;
    assert_eq!(status, 202);
    world.wait_for_restart(1).await;

    let running = world.start().await;
    let (_, body) = request(&running, "GET", "/api/backups", None).await;
    assert_eq!(body["restoreNotice"], json!({ "restoredTakenAt": DEC_18_AT, "newest": null }));
    let dismiss = "/api/backups/restore-notice/dismiss";
    let (status, body) = request(&running, "POST", dismiss, None).await;
    assert_eq!((status, &body["restoreNotice"]), (200, &Value::Null));
    let (status, _) = request(&running, "POST", dismiss, None).await;
    assert_eq!(status, 200, "dismissing with no pending notice");
}

#[tokio::test]
async fn connected_client_hears_about_settings_and_backups() {
    let world = World::new();
    let running = world.start().await;
    let url = format!("ws://{}/api/events?token={}", running.addr, running.token);
    let (mut client, _) = tokio_tungstenite::connect_async(url).await.unwrap();
    let mut next = async || loop {
        let message = tokio::time::timeout(Duration::from_secs(5), client.next()).await;
        if let Message::Text(text) = message.unwrap().unwrap().unwrap() {
            return serde_json::from_str::<Value>(&text).unwrap();
        }
    };
    assert_eq!(next().await["type"], "hello");

    request(&running, "PUT", SETTINGS, settings_body(&world.folder(), json!(30))).await;
    let event = next().await;
    assert_eq!(event["type"], "backups.status_changed");
    assert_eq!(event["data"]["warning"], "stale");
    assert!(event["data"].get("backups").is_none(), "the list is not in the event");

    let (_, body) = request(&running, "POST", "/api/backups", None).await;
    let event = next().await;
    assert_eq!(event["type"], "backups.status_changed");
    assert_eq!(event["data"]["lastSuccessAt"], body["status"]["lastSuccessAt"]);
    assert!(event["data"]["lastSuccessAt"].is_string());
    assert_eq!(event["data"]["warning"], "none");

    std::fs::remove_dir_all(world.folder()).unwrap();
    request(&running, "POST", "/api/backups", None).await;
    assert_eq!(next().await["data"]["lastError"]["code"], "backup_folder_unavailable");
}
