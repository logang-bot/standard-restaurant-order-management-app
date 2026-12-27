//! backups spec: taking, listing, retention, status, scheduler and the
//! backup at close.

mod common;

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, mpsc};
use std::time::{Duration, Instant};

use backend::backup::names::{DEV_PREFIX, RELEASE_PREFIX, parse};
use backend::backup::status::Warning;
use backend::backup::{BackupError, CopyFile};
use backend::db;
use backend::settings::{self, CopyKind};
use backend::{Config, start};
use common::*;
use rusqlite::Connection;

fn count_copy_keys(conn: &Connection) -> i64 {
    conn.query_row(
        "SELECT count(*) FROM settings WHERE key LIKE 'backup!_copy.%' ESCAPE '!'",
        [],
        |r| r.get(0),
    )
    .unwrap()
}

// --- 2.1 names on disk ---

#[tokio::test]
async fn backups_in_the_same_second_get_a_suffix_and_never_overwrite() {
    let world = World::new();
    let running = world.start_configured().await;
    let mut names = Vec::new();
    for _ in 0..4 {
        names.push(running.backups.take_backup().await.unwrap().name);
    }
    let unique: std::collections::HashSet<_> = names.iter().collect();
    assert_eq!(unique.len(), 4, "{names:?}");
    assert_eq!(world.files().len(), 4);
    assert!(names.iter().any(|name| name.ends_with("-2.db")), "{names:?}");
}

#[tokio::test]
async fn development_and_release_builds_share_a_folder_without_mixing() {
    let world = World::new();
    let release = world.start_configured().await;
    let release_name = release.backups.take_backup().await.unwrap().name;
    // Old enough for a release build to delete.
    world.put_backup("pedidos-2020-01-01_100000.db", "2020-01-01T14:00:00Z", CopyKind::Regular, &[1]);
    world.put_backup("pedidos-dev-2020-01-01_100000.db", "2020-01-01T14:00:00Z", CopyKind::Regular, &[1]);

    let dev = start(Config {
        backup_prefix: DEV_PREFIX,
        ..Config::new(world.path("dev-data"))
    })
    .await
    .unwrap();
    dev.backups.save_settings(world.folder(), Some(30)).await.unwrap();
    add_rows(&dev.db, &[1]).await;
    let dev_name = dev.backups.take_backup().await.unwrap().name;

    assert!(parse(DEV_PREFIX, &dev_name).is_some());
    assert!(parse(RELEASE_PREFIX, &release_name).is_some());
    let mut expected = vec!["pedidos-2020-01-01_100000.db".to_owned(), dev_name.clone(), release_name.clone()];
    expected.sort();
    assert_eq!(world.files(), expected, "each build only deletes its own old backups");

    let listed = |status: backend::backup::status::Status| -> Vec<String> {
        status.backups.unwrap().into_iter().map(|b| b.name).collect()
    };
    assert_eq!(listed(dev.backups.status().await.unwrap()), [dev_name]);
    assert_eq!(
        listed(release.backups.status().await.unwrap()),
        [release_name, "pedidos-2020-01-01_100000.db".into()]
    );
}

// --- 2.2 taking a backup ---

#[tokio::test]
async fn backup_is_a_whole_database_with_its_details() {
    let world = World::new();
    let running = world.start_configured().await;
    add_rows(&running.db, &[1, 2, 3]).await;

    let before = settings::now();
    let info = running.backups.take_backup().await.unwrap();
    let after = settings::now();

    assert_eq!(world.files(), [info.name.clone()], "only the finished file, no -wal, -shm or .partial");
    let conn = Connection::open(world.folder().join(&info.name)).unwrap();
    let check: String = conn.query_row("PRAGMA integrity_check", [], |r| r.get(0)).unwrap();
    assert_eq!(check, "ok");
    let mode: String = conn.query_row("PRAGMA journal_mode", [], |r| r.get(0)).unwrap();
    assert_eq!(mode, "delete", "reading a backup must not create files next to it");
    assert_eq!(rows(&conn), [1, 2, 3]);
    let details = settings::copy_details(&conn).unwrap().unwrap();
    assert_eq!(details.kind, CopyKind::Regular);
    assert!(details.taken_at >= before && details.taken_at <= after);
    assert!(!details.source_empty);

    let live_keys = running.db.call(|c| Ok(count_copy_keys(c))).await.unwrap();
    assert_eq!(live_keys, 0, "the details are only in the copy");
    assert!(!world.data_dir().join("backup-tmp").exists());
}

#[tokio::test]
async fn database_with_only_settings_counts_as_empty() {
    let world = World::new();
    let running = world.start_configured().await;
    assert!(running.backups.take_backup().await.unwrap().source_empty);
    running.db.call(|c| c.execute_batch("CREATE TABLE stand_in (n)")).await.unwrap();
    assert!(running.backups.take_backup().await.unwrap().source_empty, "a table without rows");
    add_rows(&running.db, &[1]).await;
    assert!(!running.backups.take_backup().await.unwrap().source_empty);
}

#[tokio::test]
async fn an_order_counts_as_data() {
    let world = World::new();
    let running = world.start_configured().await;
    running
        .db
        .call(|c| {
            // Only the order: what it refers to would already count.
            c.execute_batch(
                "PRAGMA foreign_keys = OFF;
                 INSERT INTO orders (idempotency_key, business_day, daily_number, customer_name, customer_key,
                                     service, total_centavos, created_by, created_at)
                 VALUES ('a', '2026-12-26', 1, 'Carla', 'carla', 'dine_in', 1800, 1, '2026-12-26T16:20:11.120Z');",
            )
        })
        .await
        .unwrap();
    assert!(!running.backups.take_backup().await.unwrap().source_empty);
}

#[tokio::test]
async fn an_employee_counts_as_data_and_the_pin_settings_do_not() {
    let world = World::new();
    let running = world.start_configured().await;
    running
        .db
        .call(|c| {
            settings::set_require_pin(c, true)?;
            settings::set_recovery_code_hash(c, "hash")
        })
        .await
        .unwrap();
    assert!(running.backups.take_backup().await.unwrap().source_empty);
    running
        .db
        .call(|c| c.execute_batch("INSERT INTO employees (name, name_key, role) VALUES ('Ana', 'ana', 'receptionist')"))
        .await
        .unwrap();
    assert!(!running.backups.take_backup().await.unwrap().source_empty);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn backup_while_another_task_keeps_writing() {
    let world = World::new();
    let running = world.start_configured().await;
    add_rows(&running.db, &[0]).await;
    let stop = Arc::new(AtomicBool::new(false));
    let writer = tokio::spawn({
        let (db, stop) = (running.db.clone(), Arc::clone(&stop));
        async move {
            let mut n = 0;
            while !stop.load(Ordering::SeqCst) {
                n += 1;
                // Two rows per transaction: a copy must never hold just one.
                db.call(move |c| {
                    let tx = c.transaction()?;
                    tx.execute("INSERT INTO stand_in VALUES (?1)", [n])?;
                    tx.execute("INSERT INTO stand_in VALUES (?1)", [-n])?;
                    tx.commit()
                })
                .await
                .unwrap();
            }
            n
        }
    });
    for _ in 0..5 {
        let info = running.backups.take_backup().await.unwrap();
        let conn = Connection::open(world.folder().join(info.name)).unwrap();
        let (sum, rows): (i64, i64) = conn
            .query_row("SELECT sum(n), count(*) FROM stand_in", [], |r| Ok((r.get(0)?, r.get(1)?)))
            .unwrap();
        assert_eq!((sum, rows % 2), (0, 1), "no half-applied transaction");
    }
    stop.store(true, Ordering::SeqCst);
    assert!(writer.await.unwrap() > 0);
}

#[tokio::test]
async fn missing_folder_fails_without_creating_it() {
    let world = World::new();
    let running = world.start_configured().await;
    std::fs::remove_dir_all(world.folder()).unwrap();
    let err = running.backups.take_backup().await.unwrap_err();
    assert_eq!(err.code(), "backup_folder_unavailable");
    assert!(!world.folder().exists());
}

#[cfg(unix)]
#[tokio::test]
async fn read_only_folder_fails_and_leaves_nothing() {
    use std::os::unix::fs::PermissionsExt;
    let world = World::new();
    let running = world.start_configured().await;
    let permissions = |mode| std::fs::set_permissions(world.folder(), std::fs::Permissions::from_mode(mode)).unwrap();
    permissions(0o555);
    let err = running.backups.take_backup().await.unwrap_err();
    let files = world.files();
    permissions(0o755);
    assert_eq!(err.code(), "backup_failed");
    assert!(files.is_empty(), "{files:?}");
}

#[tokio::test]
async fn interrupted_copy_leaves_no_final_file_and_deletes_nothing() {
    let world = World::new();
    world.put_backup("pedidos-2020-01-01_100000.db", "2020-01-01T14:00:00Z", CopyKind::Regular, &[1]);
    let mut config = world.config();
    config.copy_file = CopyFile::new(|_, to| {
        std::fs::write(to, b"half of a datab")?;
        Err(std::io::Error::other("the stick was pulled out"))
    });
    let running = start(config).await.unwrap();
    running.backups.save_settings(world.folder(), Some(30)).await.unwrap();

    let err = running.backups.take_backup().await.unwrap_err();

    assert_eq!(err.code(), "backup_failed");
    assert_eq!(world.files(), ["pedidos-2020-01-01_100000.db"], "a failed backup deletes nothing");
    add_rows(&running.db, &[1]).await; // the app keeps working
}

#[tokio::test]
async fn leftovers_of_a_crash_are_removed_by_the_next_backup() {
    let world = World::new();
    let running = world.start_configured().await;
    let leftover = "pedidos-2026-12-01_100000.db.partial";
    std::fs::write(world.folder().join(leftover), b"x").unwrap();
    std::fs::write(world.folder().join("fotos.zip.partial"), b"x").unwrap();
    std::fs::create_dir(world.data_dir().join("backup-tmp")).unwrap();
    std::fs::write(world.data_dir().join("backup-tmp").join("old.db"), b"x").unwrap();

    let name = running.backups.take_backup().await.unwrap().name;

    assert_eq!(world.files(), ["fotos.zip.partial".to_owned(), name]);
    assert!(!world.data_dir().join("backup-tmp").exists());
}

// --- 2.3 listing ---

#[tokio::test]
async fn listing_uses_the_recorded_time_and_falls_back_to_the_name() {
    let world = World::new();
    let running = world.start_configured().await;
    // Renamed: the name says January, the file says 20 December.
    world.put_backup("pedidos-2026-01-01_000000.db", "2026-12-20T18:30:00Z", CopyKind::BeforeRestore, &[1]);
    world.put_backup("pedidos-2026-12-10_100000.db", "2026-12-10T14:00:00Z", CopyKind::Regular, &[1]);
    std::fs::write(world.folder().join("pedidos-2026-12-15_120000.db"), b"not a database").unwrap();
    std::fs::write(world.folder().join("fotos.zip"), b"x").unwrap();
    std::fs::write(world.folder().join("pedidos-2026-12-25_143005 (1).db"), b"x").unwrap();
    std::fs::create_dir(world.folder().join("pedidos-2026-12-16_120000.db")).unwrap();

    let status = running.backups.status().await.unwrap();
    let backups = status.backups.unwrap();

    let names: Vec<&str> = backups.iter().map(|b| b.name.as_str()).collect();
    assert_eq!(
        names,
        ["pedidos-2026-01-01_000000.db", "pedidos-2026-12-15_120000.db", "pedidos-2026-12-10_100000.db"]
    );
    assert_eq!(backups[0].taken_at, at("2026-12-20T18:30:00Z"));
    assert_eq!(backups[0].kind, Some(CopyKind::BeforeRestore));
    assert!(backups[0].size_bytes > 0);
    let by_name = parse(RELEASE_PREFIX, "pedidos-2026-12-15_120000.db").unwrap();
    assert_eq!(backups[1].taken_at.with_timezone(&chrono::Local).naive_local(), by_name);
    assert_eq!(backups[1].kind, None, "details unknown");
}

// --- 2.4 retention on disk ---

#[tokio::test]
async fn successful_backup_deletes_only_old_backups() {
    let world = World::new();
    let running = world.start_configured().await;
    add_rows(&running.db, &[1]).await;
    world.put_backup("pedidos-2020-01-01_100000.db", "2020-01-01T14:00:00Z", CopyKind::Regular, &[1]);
    for other in ["fotos.zip", "pedidos-copia.db"] {
        std::fs::write(world.folder().join(other), b"x").unwrap();
    }
    let name = running.backups.take_backup().await.unwrap().name;
    let mut expected = vec!["fotos.zip".to_owned(), "pedidos-copia.db".to_owned(), name];
    expected.sort();
    assert_eq!(world.files(), expected);
}

#[tokio::test]
async fn backup_without_data_deletes_nothing_until_there_is_some() {
    let world = World::new();
    let old = world.put_daily_backups(90);
    let running = world.start_configured().await;
    let kept = || old.iter().filter(|name| world.files().contains(name)).count();

    assert!(running.backups.take_backup().await.unwrap().source_empty);
    assert_eq!(kept(), 90, "after a backup on demand");
    running.backup_on_exit(Duration::from_secs(15)).await;
    assert_eq!(kept(), 90, "after the one at close");
    assert_eq!(world.files().len(), 92);

    add_rows(&running.db, &[1]).await;
    running.backups.take_backup().await.unwrap();
    assert!((29..=31).contains(&kept()), "back to 30 days: {}", kept());
}

// --- 2.5 one at a time, recorded status ---

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn second_backup_is_refused_while_the_first_completes() {
    let world = World::new();
    let (started_tx, started_rx) = mpsc::channel();
    let (release_tx, release_rx) = mpsc::channel::<()>();
    let gate = std::sync::Mutex::new((started_tx, release_rx));
    let mut config = world.config();
    config.copy_file = CopyFile::new(move |from, to| {
        let gate = gate.lock().unwrap();
        gate.0.send(()).unwrap();
        gate.1.recv().unwrap();
        std::fs::copy(from, to).map(drop)
    });
    let running = start(config).await.unwrap();
    running.backups.save_settings(world.folder(), Some(30)).await.unwrap();

    let first = tokio::spawn({
        let backups = running.backups.clone();
        async move { backups.take_backup().await }
    });
    tokio::task::spawn_blocking(move || {
        started_rx.recv_timeout(Duration::from_secs(10)).expect("the first backup started");
    }).await.unwrap();

    let second = running.backups.take_backup().await.unwrap_err();
    assert!(matches!(second, BackupError::InProgress), "{second:?}");
    add_rows(&running.db, &[1]).await; // the slow folder does not hold the database

    release_tx.send(()).unwrap();
    first.await.unwrap().unwrap();
    assert_eq!(world.files().len(), 1);
}

#[tokio::test]
async fn success_and_failure_update_the_status() {
    let world = World::new();
    let running = world.start().await;
    let status = running.backups.status().await.unwrap();
    assert_eq!(status.warning, Warning::NoFolder);
    assert!(!status.folder_reachable);
    let err = running.backups.take_backup().await.unwrap_err();
    assert_eq!(err.code(), "backup_folder_unavailable");
    assert_eq!(running.backups.status().await.unwrap().last_error, None, "nothing was attempted");

    running.backups.save_settings(world.folder(), Some(30)).await.unwrap();
    assert_eq!(running.backups.status().await.unwrap().warning, Warning::Stale);

    let taken = running.backups.take_backup().await.unwrap();
    let status = running.backups.status().await.unwrap();
    assert!(status.last_success_at.unwrap() >= taken.taken_at);
    assert_eq!((status.last_error, status.warning), (None, Warning::None));
    assert!(status.folder_reachable);

    std::fs::remove_dir_all(world.folder()).unwrap();
    running.backups.take_backup().await.unwrap_err();
    let status = running.backups.status().await.unwrap();
    assert_eq!(status.last_error.unwrap().code, "backup_folder_unavailable");
    assert!(status.last_success_at.is_some(), "the last success is still known");
    assert!(!status.folder_reachable);
    assert_eq!(status.backups, Some(vec![]));

    std::fs::create_dir(world.folder()).unwrap();
    running.backups.take_backup().await.unwrap();
    assert_eq!(running.backups.status().await.unwrap().last_error, None);
}

#[tokio::test]
async fn changing_the_folder_leaves_the_old_one_alone() {
    let world = World::new();
    let running = world.start_configured().await;
    let first = running.backups.take_backup().await.unwrap().name;
    let other = world.path("B");
    std::fs::create_dir(&other).unwrap();
    running.backups.save_settings(other.clone(), Some(30)).await.unwrap();
    assert_eq!(running.backups.status().await.unwrap().backups, Some(vec![]));
    let second = running.backups.take_backup().await.unwrap().name;
    assert_eq!(world.files(), [first]);
    assert_eq!(files_in(&other), [second]);
}

// --- 4.1 scheduler ---

#[tokio::test]
async fn scheduler_backs_up_soon_after_start_and_retries_failures() {
    let world = World::new();
    drop(world.start_configured().await);
    let folder = world.folder();
    std::fs::remove_dir_all(&folder).unwrap();

    let running = start(Config {
        first_backup_check: Duration::from_millis(50),
        backup_check_interval: Duration::from_millis(100),
        ..world.config()
    })
    .await
    .unwrap();

    let mut failed = false;
    for _ in 0..100 {
        tokio::time::sleep(Duration::from_millis(25)).await;
        if running.backups.status().await.unwrap().last_error.is_some() {
            failed = true;
            break;
        }
    }
    assert!(failed, "the first check tried and recorded the failure");

    std::fs::create_dir(&folder).unwrap();
    wait_until("the retry", || files_in(&folder).iter().any(|f| f.ends_with(".db"))).await;
    tokio::time::sleep(Duration::from_millis(400)).await;
    assert_eq!(world.files().len(), 1, "not due again after a success");
}

#[tokio::test]
async fn scheduler_announces_a_backup_going_stale() {
    let world = World::new();
    let running = start(Config {
        first_backup_check: Duration::from_millis(300),
        backup_check_interval: Duration::from_millis(100),
        ..world.config()
    })
    .await
    .unwrap();
    running.backups.save_settings(world.folder(), Some(30)).await.unwrap();
    running.backups.take_backup().await.unwrap();
    let (_, mut events) = running.events.subscribe();
    // The folder goes away and time passes.
    std::fs::remove_dir_all(world.folder()).unwrap();
    running
        .db
        .call(|c| settings::record_success(c, settings::now() - chrono::Duration::hours(49)))
        .await
        .unwrap();
    let event = tokio::time::timeout(Duration::from_secs(5), events.recv()).await.unwrap().unwrap();
    assert_eq!(event.kind, "backups.status_changed");
    assert_eq!(event.data["warning"], "stale");
}

// --- 7.1 backup at close ---

#[tokio::test]
async fn closing_takes_a_backup() {
    let world = World::new();
    let running = world.start_configured().await;
    running.backup_on_exit(Duration::from_secs(15)).await;
    assert_eq!(world.files().len(), 1);
}

#[tokio::test]
async fn closing_without_a_folder_does_nothing() {
    let world = World::new();
    let running = world.start().await;
    running.backup_on_exit(Duration::from_secs(15)).await;
    assert_eq!(running.backups.status().await.unwrap().last_error, None);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn closing_never_waits_past_the_limit() {
    let world = World::new();
    let (release_tx, release_rx) = mpsc::channel::<()>();
    let release_rx = std::sync::Mutex::new(release_rx);
    let mut config = world.config();
    config.copy_file = CopyFile::new(move |_, _| {
        let _ = release_rx.lock().unwrap().recv();
        Err(std::io::Error::other("gave up"))
    });
    let running = start(config).await.unwrap();
    running.backups.save_settings(world.folder(), Some(30)).await.unwrap();

    let limit = Duration::from_millis(1500);
    let begun = Instant::now();
    running.backup_on_exit(limit).await;
    assert!(begun.elapsed() < limit + Duration::from_millis(300), "{:?}", begun.elapsed());

    let error = running.db.call(|c| settings::last_error(c)).await.unwrap().unwrap();
    assert_eq!(error.code, "backup_failed");
    drop(release_tx); // lets the stuck copy end, so the test runtime can stop

    // The next launch shows the failure.
    let conn = Connection::open(db::db_path(&world.data_dir())).unwrap();
    assert_eq!(settings::last_error(&conn).unwrap().unwrap().code, "backup_failed");
}
