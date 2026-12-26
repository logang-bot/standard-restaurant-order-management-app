//! backups and local-database specs: restoring a backup, the swap at
//! startup, and the restored-data notice.

mod common;

use std::path::Path;

use backend::access::Changes;
use backend::backup::CopyFile;
use backend::backup::list::BackupInfo;
use backend::backup::status::Warning;
use backend::db::{self, MIGRATIONS};
use backend::employees::Role;
use backend::secrets::Pin;
use backend::settings::{self, CopyKind};
use backend::start;
use common::*;
use rusqlite::Connection;
use serde_json::json;

const PENDING: &str = "pedidos.restore-pending.db";
const BEFORE: &str = "pedidos.before-restore.db";
const CARRYOVER: &str = "restore-carryover.json";
const CARRYOVER_STAGED: &str = "restore-carryover.json.staged";

fn before_restore(backups: Vec<BackupInfo>) -> Vec<BackupInfo> {
    backups.into_iter().filter(|b| b.kind == Some(CopyKind::BeforeRestore)).collect()
}

/// Names and contents of the data folder's files. Leaves out `-shm`, SQLite's
/// lock index, which changes with every read.
fn snapshot(dir: &Path) -> Vec<(String, Vec<u8>)> {
    files_in(dir)
        .into_iter()
        .filter(|name| dir.join(name).is_file() && !name.ends_with("-shm"))
        .map(|name| (name.clone(), std::fs::read(dir.join(name)).unwrap()))
        .collect()
}

fn read_orders(path: &Path) -> Vec<i64> {
    orders(&Connection::open(path).unwrap())
}

// --- 5.1 validation ---

#[tokio::test]
async fn invalid_choices_are_refused_and_change_nothing() {
    let world = World::new();
    world.put_backup(&OLD, &OLD_AT, CopyKind::Regular, &(0..500).collect::<Vec<_>>());
    let whole = std::fs::read(world.folder().join(&*OLD)).unwrap();
    let write = |name: &str, bytes: &[u8]| std::fs::write(world.folder().join(name), bytes).unwrap();
    write("pedidos-2026-12-01_000001.db", &whole[..whole.len() / 2]);
    write("pedidos-2026-12-01_000002.db", b"this is not a database at all, just some text");
    write("pedidos-2026-12-01_000003.db", b"");
    write("fotos.zip", b"x");
    let newer = "pedidos-2026-12-01_000004.db";
    write(newer, &whole);
    Connection::open(world.folder().join(newer))
        .unwrap()
        .execute_batch("PRAGMA user_version = 99")
        .unwrap();

    let running = world.start_configured().await;
    add_orders(&running.db, &[7]).await;
    let files = world.files();
    let data = snapshot(&world.data_dir());

    for (name, code) in [
        ("pedidos-2026-11-11_111111.db", "backup_not_found"),
        ("../pedidos.db", "backup_not_found"),
        ("fotos.zip", "backup_not_found"),
        ("pedidos-2026-12-01_000001.db", "backup_invalid"),
        ("pedidos-2026-12-01_000002.db", "backup_invalid"),
        ("pedidos-2026-12-01_000003.db", "backup_invalid"),
        (newer, "backup_too_new"),
    ] {
        let err = running.backups.restore(name).await.unwrap_err();
        assert_eq!(err.code(), code, "{name}");
    }

    assert_eq!(world.files(), files);
    for (after, before) in snapshot(&world.data_dir()).iter().zip(&data) {
        assert!(after == before, "{} or {} changed", after.0, before.0);
    }
    assert_eq!(snapshot(&world.data_dir()).len(), data.len());
    assert_eq!(live_orders(&running.db).await, [7]);
    assert_eq!(world.restart_count(), 0);
}

// --- 5.2 the restore flow ---

#[tokio::test]
async fn restore_saves_the_current_data_stages_the_copy_and_restarts_once() {
    let world = World::new();
    world.put_backup(&OLD, &OLD_AT, CopyKind::Regular, &[1]);
    let running = world.start_configured().await;
    add_orders(&running.db, &[1, 2, 3]).await;
    let (_, mut events) = running.events.subscribe();

    running.backups.restore(&OLD).await.unwrap();
    world.wait_for_restart(1).await;

    assert_eq!(events.recv().await.unwrap().kind, "backups.restoring");
    let data = world.data_dir();
    assert_eq!(read_orders(&data.join(PENDING)), [1]);
    assert!(data.join(CARRYOVER_STAGED).is_file());
    let safety: Vec<String> = world.files().into_iter().filter(|f| *f != *OLD).collect();
    assert_eq!(safety.len(), 1);
    let conn = Connection::open(world.folder().join(&safety[0])).unwrap();
    assert_eq!(orders(&conn), [1, 2, 3]);
    let details = settings::copy_details(&conn).unwrap().unwrap();
    assert_eq!(details.kind, CopyKind::BeforeRestore);
    assert_eq!(details.restoring_taken_at, Some(at(&OLD_AT)));

    assert!(running.db.schema_version().await.is_err(), "the database is closed until the restart");
    running.backup_on_exit(std::time::Duration::from_secs(15)).await;
    assert_eq!(world.files().len(), 2, "no backup at close during a restore");
}

#[tokio::test]
async fn failing_safety_backup_refuses_the_restore() {
    let world = World::new();
    world.put_backup(&OLD, &OLD_AT, CopyKind::Regular, &[1]);
    let mut config = world.config();
    config.copy_file = CopyFile::new(|_, _| Err(std::io::Error::other("disk full")));
    let running = start(config).await.unwrap();
    running.backups.save_settings(world.folder(), Some(30)).await.unwrap();
    add_orders(&running.db, &[7]).await;

    let err = running.backups.restore(&OLD).await.unwrap_err();

    assert_eq!(err.code(), "restore_failed");
    let data = files_in(&world.data_dir());
    assert!(!data.iter().any(|f| f.contains("restore")), "{data:?}");
    assert_eq!(live_orders(&running.db).await, [7], "the app keeps working");
    tokio::time::sleep(std::time::Duration::from_millis(600)).await;
    assert_eq!(world.restart_count(), 0);
}

#[tokio::test]
async fn failure_while_staging_leaves_the_app_running() {
    let world = World::new();
    world.put_backup(&OLD, &OLD_AT, CopyKind::Regular, &[1]);
    let mut config = world.config();
    // The safety backup works; copying the chosen file to the laptop fails.
    config.copy_file = CopyFile::new(|from, to| {
        if to.to_string_lossy().contains("restore-pending") {
            return Err(std::io::Error::other("the stick was pulled out"));
        }
        std::fs::copy(from, to).map(drop)
    });
    let running = start(config).await.unwrap();
    running.backups.save_settings(world.folder(), Some(30)).await.unwrap();
    add_orders(&running.db, &[7]).await;

    assert_eq!(running.backups.restore(&OLD).await.unwrap_err().code(), "restore_failed");

    let data = files_in(&world.data_dir());
    assert!(!data.iter().any(|f| f.contains("restore")), "{data:?}");
    assert_eq!(live_orders(&running.db).await, [7]);
}

// --- 5.3 the swap at startup ---

#[tokio::test]
async fn restart_opens_the_restored_data_and_keeps_the_settings() {
    let world = World::new();
    world.put_backup(&OLD, &OLD_AT, CopyKind::Regular, &[1]);
    let running = world.start().await;
    running.backups.save_settings(world.folder(), Some(90)).await.unwrap();
    add_orders(&running.db, &[7, 8]).await;
    running.backups.restore(&OLD).await.unwrap();
    world.wait_for_restart(1).await;

    let running = world.start().await;

    assert_eq!(live_orders(&running.db).await, [1], "replaced, not merged");
    let data = world.data_dir();
    assert_eq!(read_orders(&data.join(BEFORE)), [7, 8]);
    for gone in [PENDING, CARRYOVER, CARRYOVER_STAGED] {
        assert!(!data.join(gone).exists(), "{gone}");
    }
    let status = running.backups.status().await.unwrap();
    assert_eq!(status.folder.as_deref(), world.folder().to_str());
    assert_eq!(status.keep_days, 90);
    assert_eq!(status.warning, Warning::None, "the safety backup counts as the last success");
    let safety = before_restore(status.backups.unwrap());
    assert!(status.last_success_at.unwrap() >= safety[0].taken_at);
}

#[tokio::test]
async fn crash_at_any_point_of_the_swap_is_finished_by_the_next_start() {
    // What an interrupted swap leaves behind, step by step.
    type Step = fn(&Path);
    let steps: [Step; 4] = [
        |d| std::fs::rename(d.join(CARRYOVER_STAGED), d.join(CARRYOVER)).unwrap(),
        |d| {
            let _ = std::fs::remove_file(d.join("pedidos.db-wal"));
            let _ = std::fs::remove_file(d.join("pedidos.db-shm"));
        },
        |d| std::fs::rename(d.join("pedidos.db"), d.join(BEFORE)).unwrap(),
        |d| std::fs::rename(d.join(PENDING), d.join("pedidos.db")).unwrap(),
    ];
    for done in 0..=steps.len() {
        let world = World::new();
        world.put_backup(&OLD, &OLD_AT, CopyKind::Regular, &[1]);
        let running = world.start_configured().await;
        add_orders(&running.db, &[7]).await;
        running.backups.restore(&OLD).await.unwrap();
        world.wait_for_restart(1).await;
        for step in &steps[..done] {
            step(&world.data_dir());
        }

        let running = world.start().await;

        assert_eq!(live_orders(&running.db).await, [1], "after step {done}");
        assert_eq!(read_orders(&world.data_dir().join(BEFORE)), [7], "after step {done}");
        let status = running.backups.status().await.unwrap();
        assert_eq!(status.folder.as_deref(), world.folder().to_str(), "after step {done}");
        assert_eq!(status.restore_notice.unwrap().restored_taken_at, at(&OLD_AT), "after step {done}");
    }
}

#[tokio::test]
async fn restore_that_never_reached_the_staged_copy_is_forgotten() {
    let world = World::new();
    let running = world.start_configured().await;
    add_orders(&running.db, &[7]).await;
    drop(running);
    let data = world.data_dir();
    std::fs::write(data.join(CARRYOVER_STAGED), "{}").unwrap();
    std::fs::write(data.join(format!("{PENDING}.partial")), "half").unwrap();

    let running = world.start().await;

    assert_eq!(live_orders(&running.db).await, [7]);
    assert_eq!(running.backups.status().await.unwrap().restore_notice, None);
    assert!(!data.join(CARRYOVER_STAGED).exists());
    assert!(!data.join(BEFORE).exists());
}

#[test]
fn writes_left_in_the_wal_reach_the_before_restore_copy() {
    let world = World::new();
    let data = world.data_dir();
    world.put_backup(&OLD, &OLD_AT, CopyKind::Regular, &[1]);
    // A copy of the files of an open database: its row is only in the WAL.
    let source = world.path("open");
    let conn = db::open_and_migrate(&source, MIGRATIONS).unwrap();
    insert_orders(&conn, &[7]);
    std::fs::create_dir(&data).unwrap();
    for name in ["pedidos.db", "pedidos.db-wal"] {
        std::fs::copy(source.join(name), data.join(name)).unwrap();
    }
    assert!(std::fs::metadata(data.join("pedidos.db-wal")).unwrap().len() > 0);
    std::fs::copy(world.folder().join(&*OLD), data.join(PENDING)).unwrap();

    let restored = db::open_and_migrate(&data, MIGRATIONS).unwrap();

    assert_eq!(orders(&restored), [1]);
    assert_eq!(read_orders(&data.join(BEFORE)), [7]);
}

#[tokio::test]
async fn backup_from_before_the_settings_table_is_migrated_and_keeps_the_folder() {
    let world = World::new();
    let old = world.path("old");
    let conn = db::open_and_migrate(&old, &MIGRATIONS[..1]).unwrap();
    insert_orders(&conn, &[5]);
    close_as_single_file(conn);
    std::fs::copy(db::db_path(&old), world.folder().join(&*OLD)).unwrap();

    let running = world.start_configured().await;
    running.backups.restore(&OLD).await.unwrap();
    world.wait_for_restart(1).await;
    let running = world.start().await;

    assert_eq!(live_orders(&running.db).await, [5]);
    assert_eq!(
        running.db.schema_version().await.unwrap(),
        db::migrations::latest_version(MIGRATIONS)
    );
    let status = running.backups.status().await.unwrap();
    assert_eq!(status.folder.as_deref(), world.folder().to_str());
    assert!(status.restore_notice.is_some());
}

#[test]
fn nothing_staged_leaves_every_file_untouched() {
    let world = World::new();
    let data = world.data_dir();
    close_as_single_file(db::open_and_migrate(&data, MIGRATIONS).unwrap());
    std::fs::write(data.join(BEFORE), b"an earlier one").unwrap();
    let before = snapshot(&data);
    backend::backup::restore::apply_pending_restore(&data).unwrap();
    assert_eq!(snapshot(&data), before);
}

#[tokio::test]
async fn same_backup_can_be_restored_twice() {
    let world = World::new();
    world.put_backup(&OLD, &OLD_AT, CopyKind::Regular, &[1]);
    let mut running = world.start_configured().await;
    for round in 1..=2 {
        add_orders(&running.db, &[7]).await;
        running.backups.restore(&OLD).await.unwrap();
        world.wait_for_restart(round).await;
        running = world.start().await;
        assert_eq!(live_orders(&running.db).await, [1], "round {round}");
    }
}

#[tokio::test]
async fn before_restore_backup_undoes_the_restore() {
    let world = World::new();
    world.put_backup(&OLD, &OLD_AT, CopyKind::Regular, &[1]);
    let running = world.start_configured().await;
    add_orders(&running.db, &[1, 2, 3]).await;
    running.backups.restore(&OLD).await.unwrap();
    world.wait_for_restart(1).await;
    let running = world.start().await;
    let safety = before_restore(running.backups.status().await.unwrap().backups.unwrap());

    running.backups.restore(&safety[0].name).await.unwrap();
    world.wait_for_restart(2).await;
    let running = world.start().await;

    assert_eq!(live_orders(&running.db).await, [1, 2, 3]);
    let notice = running.backups.status().await.unwrap().restore_notice.unwrap();
    assert_eq!(notice.restored_taken_at, safety[0].taken_at, "the notice names the new source");
}

// --- 5.4 the notice ---

#[tokio::test]
async fn notice_on_the_same_laptop_offers_the_before_restore_copy() {
    let world = World::new();
    world.put_backup(&OLD, &OLD_AT, CopyKind::Regular, &[1]);
    let running = world.start_configured().await;
    add_orders(&running.db, &[1, 2]).await;
    running.backups.restore(&OLD).await.unwrap();
    world.wait_for_restart(1).await;

    // Still there after opening the database a second time.
    drop(world.start().await);
    let status = world.start().await.backups.status().await.unwrap();

    let notice = status.restore_notice.unwrap();
    assert_eq!(notice.restored_taken_at, at(&OLD_AT));
    assert_eq!(notice.newest.unwrap().kind, CopyKind::BeforeRestore);
}

#[tokio::test]
async fn notice_on_a_new_laptop_offers_the_newest_regular_backup() {
    let world = World::new();
    world.put_backup(&OLD, &OLD_AT, CopyKind::Regular, &[1]);
    world.put_backup(&RECENT, &RECENT_AT, CopyKind::Regular, &[1, 2]);
    let running = world.start_configured().await; // no restaurant data
    running.backups.restore(&OLD).await.unwrap();
    world.wait_for_restart(1).await;
    let running = world.start().await;
    let newest = running.backups.status().await.unwrap().restore_notice.unwrap().newest.unwrap();
    assert_eq!((newest.name.as_str(), newest.taken_at), (RECENT.as_str(), at(&RECENT_AT)));
}

#[tokio::test]
async fn notice_without_a_newer_backup_and_its_dismissal() {
    let world = World::new();
    world.put_backup(&OLD, &OLD_AT, CopyKind::Regular, &[1]);
    let running = world.start_configured().await; // no restaurant data
    running.backups.restore(&OLD).await.unwrap();
    world.wait_for_restart(1).await;
    let running = world.start().await;
    let notice = running.backups.status().await.unwrap().restore_notice.unwrap();
    assert_eq!(notice.newest, None);

    let (_, mut events) = running.events.subscribe();
    let status = running.backups.dismiss_notice(None).await.unwrap();
    assert_eq!(status.restore_notice, None);
    let event = events.recv().await.unwrap();
    assert_eq!(event.kind, "backups.status_changed");
    assert!(event.data["restoreNotice"].is_null());
    assert_eq!(world.start().await.backups.status().await.unwrap().restore_notice, None);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn restore_finishes_and_restarts_even_if_the_request_is_dropped() {
    let world = World::new();
    world.put_backup(&OLD, &OLD_AT, CopyKind::Regular, &[1]);
    let (started_tx, started_rx) = std::sync::mpsc::channel();
    let started_tx = std::sync::Mutex::new(started_tx);
    let mut config = world.config();
    config.copy_file = CopyFile::new(move |from, to| {
        let _ = started_tx.lock().unwrap().send(());
        std::thread::sleep(std::time::Duration::from_millis(200));
        std::fs::copy(from, to).map(drop)
    });
    let running = start(config).await.unwrap();
    running.backups.save_settings(world.folder(), Some(30)).await.unwrap();

    let request = tokio::spawn({
        let backups = running.backups.clone();
        async move { backups.restore(&OLD).await }
    });
    tokio::task::spawn_blocking(move || {
        started_rx.recv_timeout(std::time::Duration::from_secs(10)).expect("the restore started");
    })
    .await
    .unwrap();
    request.abort();

    world.wait_for_restart(1).await;
}

// --- first-time-setup 1.1 ---

#[tokio::test]
async fn restoring_onto_an_empty_database_deletes_no_backup() {
    let world = World::new();
    let old = world.put_daily_backups(90);
    let running = world.start_configured().await; // no restaurant data
    running.backups.restore(old.last().unwrap()).await.unwrap();
    world.wait_for_restart(1).await;
    drop(world.start().await);
    let files = world.files();
    let missing: Vec<_> = old.iter().filter(|name| !files.contains(name)).collect();
    assert!(missing.is_empty(), "{missing:?}");
    assert_eq!(files.len(), 91, "and the copy from before the restore");
}

#[tokio::test]
async fn restoring_over_data_follows_the_days_to_keep() {
    let world = World::new();
    let old = world.put_daily_backups(90);
    let running = world.start_configured().await;
    add_orders(&running.db, &[7]).await;
    running.backups.restore(old.last().unwrap()).await.unwrap();
    world.wait_for_restart(1).await;
    let files = world.files();
    assert!(files.contains(old.last().unwrap()));
    assert!(!files.contains(&old[0]), "89 days old");
}

// --- first-time-setup 1.3 ---

/// The days to keep after restoring a backup made while they were `in_backup`
/// on a laptop where they are `here`. `None`: nobody ever set them.
async fn days_after_restoring(in_backup: Option<u32>, here: Option<u32>) -> u32 {
    let world = World::new();
    world.put_backup(&OLD, &OLD_AT, CopyKind::Regular, &[1]);
    if let Some(days) = in_backup {
        let conn = Connection::open(world.folder().join(&*OLD)).unwrap();
        settings::set_keep_days(&conn, days).unwrap();
    }
    let running = world.start().await;
    let folder = json!(world.folder());
    let body = match here {
        Some(days) => json!({ "folder": folder, "keepDays": days }),
        None => json!({ "folder": folder }),
    };
    let (status, _) = request(&running, "PUT", "/api/backups/settings", Some(body)).await;
    assert_eq!(status, 200);
    running.backups.restore(&OLD).await.unwrap();
    world.wait_for_restart(1).await;
    let status = world.start().await.backups.status().await.unwrap();
    assert_eq!(status.folder.as_deref(), world.folder().to_str());
    status.keep_days
}

#[tokio::test]
async fn days_to_keep_come_from_the_backup_unless_set_here() {
    assert_eq!(days_after_restoring(Some(90), None).await, 90);
    assert_eq!(days_after_restoring(Some(90), Some(60)).await, 60);
    assert_eq!(days_after_restoring(None, None).await, 30);
}

// --- employees-and-access 8.2 ---

#[tokio::test]
async fn employees_pins_and_the_recovery_code_come_back_with_the_backup() {
    let world = World::new();
    let running = world.start_configured().await;
    let pin = |text: &str| Pin::parse(text).unwrap();
    let first = running
        .access
        .create_employee("Marcelo".into(), Role::Manager, Some(pin("1111")), None)
        .await
        .unwrap();
    running.access.save_settings(true, Some(10)).await.unwrap();
    let before = running.access.data().await.unwrap();
    let backup = running.backups.take_backup().await.unwrap();

    running.access.update_employee(1, Changes { pin: Some(Some(pin("2222"))), ..Default::default() }, None).await.unwrap();
    running.access.create_employee("Ana".into(), Role::Receptionist, None, None).await.unwrap();
    running.access.save_settings(false, None).await.unwrap();
    let newer_code = running.access.new_recovery_code().await.unwrap();
    running.backups.save_settings(world.folder(), Some(90)).await.unwrap();
    running.backups.restore(&backup.name).await.unwrap();
    world.wait_for_restart(1).await;

    let running = world.start().await;
    assert_eq!(running.access.data().await.unwrap(), before);
    assert!(running.access.open_manage(Some(pin("2222"))).await.is_err());
    running.access.open_manage(Some(pin("1111"))).await.unwrap();
    assert!(running.access.recover(newer_code, 1, pin("9999")).await.is_err());
    running.access.recover(first.recovery_code.unwrap(), 1, pin("9999")).await.unwrap();
    assert_eq!(running.backups.status().await.unwrap().keep_days, 90, "the backup settings stay");
}

// --- pin-free-mode 1.1 ---

#[tokio::test]
async fn the_pin_free_mode_comes_back_with_the_backup() {
    let world = World::new();
    let running = world.start_configured().await;
    let marcelo = Some(Pin::parse("1111").unwrap());
    running.access.create_employee("Marcelo".into(), Role::Manager, marcelo, None).await.unwrap();
    let set = async |on: bool, minutes: u32| {
        let save = move |conn: &mut Connection| {
            settings::set_pin_free(conn, on)?;
            settings::set_hide_after_minutes(conn, minutes)
        };
        running.db.call(save).await.unwrap();
    };
    set(true, 10).await;
    let backup = running.backups.take_backup().await.unwrap();
    set(false, 20).await;
    running.backups.restore(&backup.name).await.unwrap();
    world.wait_for_restart(1).await;

    let data = world.start().await.access.data().await.unwrap();
    assert_eq!((data.pin_free, data.hide_after_minutes), (true, 10));
}
