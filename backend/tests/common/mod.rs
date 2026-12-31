//! Helpers shared by the integration tests.
#![allow(dead_code)]

pub mod captured;
pub mod counter;
pub mod desk;
pub mod reservations;
pub mod sales;
pub mod summary;
pub mod xlsx;

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, LazyLock, Mutex};
use std::time::Duration;

use backend::backup::names::{self, RELEASE_PREFIX};
use backend::db::{self, Db, MIGRATIONS};
use backend::settings::{self, CopyDetails, CopyKind};
use backend::{Clock, Config, Restart, Running, start};
use chrono::{DateTime, Local, NaiveDateTime, SecondsFormat, Utc};
use rusqlite::Connection;
use serde_json::Value;
use tokio::io::{AsyncReadExt, AsyncWriteExt};

// Two backups made days ago: their names, and when they were taken. Relative to
// today, because a restore deletes the ones older than the days to keep.
pub static OLD: LazyLock<String> = LazyLock::new(|| backup_name(at(&OLD_AT)));
pub static OLD_AT: LazyLock<String> = LazyLock::new(|| days_ago(8));
pub static RECENT: LazyLock<String> = LazyLock::new(|| backup_name(at(&RECENT_AT)));
pub static RECENT_AT: LazyLock<String> = LazyLock::new(|| days_ago(1));

fn days_ago(days: i64) -> String {
    (settings::now() - chrono::Duration::days(days)).to_rfc3339_opts(SecondsFormat::Secs, true)
}

fn backup_name(taken_at: DateTime<Utc>) -> String {
    names::build(RELEASE_PREFIX, taken_at.with_timezone(&Local).naive_local(), 1)
}

pub fn at(text: &str) -> DateTime<Utc> {
    text.parse().unwrap()
}

/// A local time that only changes when a test sets it.
#[derive(Clone)]
pub struct SetTime(Arc<Mutex<NaiveDateTime>>);

impl SetTime {
    pub fn new(local: &str) -> Self {
        Self(Arc::new(Mutex::new(local.parse().unwrap())))
    }

    pub fn set(&self, local: &str) {
        *self.0.lock().unwrap() = local.parse().unwrap();
    }

    pub fn clock(&self) -> Clock {
        let time = Arc::clone(&self.0);
        Clock::new(move || *time.lock().unwrap())
    }
}

/// A data folder and a backup folder, and the configuration to start the
/// backend on them.
pub struct World {
    tmp: tempfile::TempDir,
    pub restarts: Arc<AtomicUsize>,
}

impl World {
    pub fn new() -> Self {
        let world = Self {
            tmp: tempfile::tempdir().unwrap(),
            restarts: Arc::default(),
        };
        std::fs::create_dir(world.folder()).unwrap();
        world
    }

    pub fn data_dir(&self) -> PathBuf {
        self.tmp.path().join("data")
    }

    pub fn folder(&self) -> PathBuf {
        self.tmp.path().join("Copias José")
    }

    pub fn path(&self, name: &str) -> PathBuf {
        self.tmp.path().join(name)
    }

    /// Like the installed app, but restarts are only counted and the
    /// scheduler stays out of the way.
    pub fn config(&self) -> Config {
        let restarts = Arc::clone(&self.restarts);
        Config {
            backup_prefix: RELEASE_PREFIX,
            first_backup_check: Duration::from_secs(3600),
            restart: Restart::new(move || {
                restarts.fetch_add(1, Ordering::SeqCst);
            }),
            ..Config::new(self.data_dir())
        }
    }

    pub async fn start(&self) -> Running {
        start(self.config()).await.unwrap()
    }

    /// Starts with the backup folder already set.
    pub async fn start_configured(&self) -> Running {
        let running = self.start().await;
        running.backups.save_settings(self.folder(), Some(30)).await.unwrap();
        running
    }

    pub fn restart_count(&self) -> usize {
        self.restarts.load(Ordering::SeqCst)
    }

    pub async fn wait_for_restart(&self, count: usize) {
        wait_until("the restart callback", || self.restart_count() >= count).await;
        assert_eq!(self.restart_count(), count);
    }

    /// Every file name in the backup folder, sorted.
    pub fn files(&self) -> Vec<String> {
        files_in(&self.folder())
    }

    /// Writes a backup file holding `rows`.
    pub fn put_backup(&self, name: &str, taken_at: &str, kind: CopyKind, rows: &[i64]) {
        let tmp = tempfile::tempdir().unwrap();
        let conn = db::open_and_migrate(tmp.path(), MIGRATIONS).unwrap();
        insert_rows(&conn, rows);
        settings::set_copy_details(
            &conn,
            &CopyDetails {
                taken_at: at(taken_at),
                kind,
                restoring_taken_at: None,
                source_empty: rows.is_empty(),
            },
        )
        .unwrap();
        close_as_single_file(conn);
        std::fs::copy(db::db_path(tmp.path()), self.folder().join(name)).unwrap();
    }

    /// Writes one backup with data for each of the last `days` days, the
    /// newest an hour old. Gives the names, sorted.
    pub fn put_daily_backups(&self, days: i64) -> Vec<String> {
        let newest = settings::now() - chrono::Duration::hours(1);
        let mut names: Vec<String> = (0..days)
            .map(|day| {
                let taken_at = newest - chrono::Duration::days(day);
                let name = backup_name(taken_at);
                self.put_backup(&name, &taken_at.to_rfc3339(), CopyKind::Regular, &[1]);
                name
            })
            .collect();
        names.sort();
        names
    }
}

pub fn files_in(folder: &Path) -> Vec<String> {
    let mut names: Vec<String> = std::fs::read_dir(folder)
        .unwrap()
        .map(|entry| entry.unwrap().file_name().into_string().unwrap())
        .collect();
    names.sort();
    names
}

pub fn close_as_single_file(conn: Connection) {
    conn.query_row("PRAGMA journal_mode = DELETE", [], |_| Ok(())).unwrap();
    conn.close().unwrap();
}

/// Stand-in for restaurant data, so that tests about copying and restoring
/// don't depend on what the real tables need.
pub fn insert_rows(conn: &Connection, rows: &[i64]) {
    conn.execute_batch("CREATE TABLE IF NOT EXISTS stand_in (n INTEGER)").unwrap();
    for n in rows {
        conn.execute("INSERT INTO stand_in VALUES (?1)", [n]).unwrap();
    }
}

pub fn rows(conn: &Connection) -> Vec<i64> {
    conn.prepare("SELECT n FROM stand_in ORDER BY rowid")
        .unwrap()
        .query_map([], |r| r.get(0))
        .unwrap()
        .map(Result::unwrap)
        .collect()
}

pub async fn add_rows(db: &Db, new: &'static [i64]) {
    db.call(move |conn| {
        insert_rows(conn, new);
        Ok(())
    })
    .await
    .unwrap();
}

pub async fn live_rows(db: &Db) -> Vec<i64> {
    db.call(|conn| Ok(rows(conn))).await.unwrap()
}

pub async fn wait_until(what: &str, mut condition: impl FnMut() -> bool) {
    for _ in 0..200 {
        if condition() {
            return;
        }
        tokio::time::sleep(Duration::from_millis(25)).await;
    }
    panic!("timed out waiting for {what}");
}

/// Manager access for a backend without a manager, opened once per launch: a
/// second one would end the first.
async fn manage_token(running: &Running) -> String {
    static OPENED: Mutex<BTreeMap<String, String>> = Mutex::new(BTreeMap::new());
    if let Some(token) = OPENED.lock().unwrap().get(&running.token) {
        return token.clone();
    }
    let token = running.access.open_manage(None).await.unwrap();
    OPENED.lock().unwrap().entry(running.token.clone()).or_insert(token).clone()
}

/// One request with manager access, on its own connection.
pub async fn request(running: &Running, method: &str, path: &str, body: Option<Value>) -> (u16, Value) {
    let manage = manage_token(running).await;
    request_with(running, method, path, body, &[("X-Manage", &manage)]).await
}

/// One request with only the app token and `headers`.
pub async fn request_with(
    running: &Running,
    method: &str,
    path: &str,
    body: Option<Value>,
    headers: &[(&str, &str)],
) -> (u16, Value) {
    let answer = raw_request(running, Asked { method, path, body, headers }).await;
    (answer.status, serde_json::from_slice(&answer.body).unwrap_or(Value::Null))
}

pub struct Asked<'a> {
    pub method: &'a str,
    pub path: &'a str,
    pub body: Option<Value>,
    pub headers: &'a [(&'a str, &'a str)],
}

/// What came back, whatever it is.
pub struct RawAnswer {
    pub status: u16,
    /// The status line and the headers.
    pub head: String,
    pub body: Vec<u8>,
}

/// The same request, for an answer that isn't JSON.
pub async fn raw_request(running: &Running, asked: Asked<'_>) -> RawAnswer {
    let mut stream = tokio::net::TcpStream::connect(running.addr).await.unwrap();
    stream.write_all(http_text(running, asked).as_bytes()).await.unwrap();
    let mut response = Vec::new();
    stream.read_to_end(&mut response).await.unwrap();
    let end = response.windows(4).position(|bytes| bytes == b"\r\n\r\n").unwrap();
    let head = String::from_utf8(response[..end].to_vec()).unwrap();
    let status = head.split(' ').nth(1).unwrap().parse().unwrap();
    RawAnswer { status, head, body: response[end + 4..].to_vec() }
}

fn http_text(running: &Running, Asked { method, path, body, headers }: Asked<'_>) -> String {
    let body = body.map(|b| b.to_string()).unwrap_or_default();
    let headers: String = headers.iter().map(|(name, value)| format!("{name}: {value}\r\n")).collect();
    let (token, length) = (&running.token, body.len());
    format!(
        "{method} {path} HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\
         {headers}Authorization: Bearer {token}\r\nContent-Type: application/json\r\nContent-Length: {length}\r\n\r\n{body}"
    )
}
