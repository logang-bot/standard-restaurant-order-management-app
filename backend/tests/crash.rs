//! local-database spec, "Crash-safe write mode": a process killed in the middle
//! of a transaction leaves a database that opens cleanly and holds none of the
//! uncommitted changes.
//!
//! The test re-runs this same test binary as a child process (selected by an
//! environment variable) so the transaction really belongs to a process that
//! gets killed, like a power cut or crash.

use std::io::{BufRead, BufReader};
use std::process::{Command, Stdio};
use std::time::Duration;

use backend::db::{self, MIGRATIONS};

const CHILD_ENV: &str = "PEDIDOS_CRASH_CHILD_DATA_DIR";

/// Runs only as the child process; a no-op in a normal test run.
#[test]
fn crash_child_entry() {
    let Ok(data_dir) = std::env::var(CHILD_ENV) else {
        return;
    };
    let mut conn = db::open_and_migrate(data_dir.as_ref(), MIGRATIONS).unwrap();
    let tx = conn.transaction().unwrap();
    // Enough rows that SQLite spills uncommitted pages into the WAL file.
    for n in 0..20_000 {
        tx.execute("INSERT INTO items VALUES (?1, randomblob(200))", [n])
            .unwrap();
    }
    println!("READY");
    std::thread::sleep(Duration::from_secs(120));
    unreachable!("the parent kills this process");
}

#[test]
fn killed_transaction_leaves_no_trace() {
    let tmp = tempfile::tempdir().unwrap();
    {
        let conn = db::open_and_migrate(tmp.path(), MIGRATIONS).unwrap();
        conn.execute_batch(
            "CREATE TABLE items (n INTEGER, payload BLOB);
             INSERT INTO items VALUES (-1, NULL), (-2, NULL), (-3, NULL);",
        )
        .unwrap();
    }

    let mut child = Command::new(std::env::current_exe().unwrap())
        .args(["--exact", "crash_child_entry", "--nocapture", "--test-threads=1"])
        .env(CHILD_ENV, tmp.path())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .unwrap();
    let stdout = child.stdout.take().unwrap();
    let ready = BufReader::new(stdout)
        .lines()
        .map_while(Result::ok)
        .any(|line| line.contains("READY"));
    assert!(ready, "child never reached the open transaction");
    assert!(
        db::db_path(tmp.path()).with_extension("db-wal").exists(),
        "WAL file exists while the transaction is open"
    );

    child.kill().unwrap();
    child.wait().unwrap();

    let conn = db::open_and_migrate(tmp.path(), MIGRATIONS).unwrap();
    let integrity: String = conn
        .query_row("PRAGMA integrity_check", [], |r| r.get(0))
        .unwrap();
    assert_eq!(integrity, "ok");
    let count: i64 = conn
        .query_row("SELECT count(*) FROM items", [], |r| r.get(0))
        .unwrap();
    assert_eq!(count, 3, "only the committed rows remain");
}
