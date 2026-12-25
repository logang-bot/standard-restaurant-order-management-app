//! Restoring a backup, in two halves around an app restart.
//!
//! Before the restart, [`prepare`] checks the chosen backup, saves the
//! current data as an *Antes de restaurar* backup, and stages a copy in the
//! data folder. At the next startup, [`apply_pending_restore`] swaps it in
//! before anything opens the database, and [`finish_restore`] puts the backup
//! settings back after migrations.
//!
//! Renaming the staged copy to [`PENDING_FILE`] is the point of no return.
//! Every step of the swap can be repeated, so a crash halfway is finished by
//! the next startup.

use std::collections::BTreeMap;
use std::fs;
use std::io;
use std::path::Path;
use std::time::{Duration, Instant};

use chrono::{DateTime, Utc};
use rusqlite::Connection;
use serde::{Deserialize, Serialize};

use super::copy::{Copier, sync_folder};
use super::list::{self, BackupInfo};
use super::{BackupError, Inner};
use crate::db::{self, DbError, MIGRATIONS, migrations};
use crate::settings::{self, CopyKind, RestoreNotice};

pub const PENDING_FILE: &str = "pedidos.restore-pending.db";
/// The database a restore replaced.
pub const BEFORE_RESTORE_FILE: &str = "pedidos.before-restore.db";
const PENDING_PARTIAL: &str = "pedidos.restore-pending.db.partial";
const CARRYOVER_FILE: &str = "restore-carryover.json";
const CARRYOVER_STAGED: &str = "restore-carryover.json.staged";

/// How long startup waits for the previous process to let go of the files.
const RENAME_PATIENCE: Duration = Duration::from_secs(5);

/// What a restored database needs from the one it replaces.
#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Carryover {
    restored_taken_at: DateTime<Utc>,
    backup_settings: BTreeMap<String, String>,
}

/// Everything up to the restart. On success the database is closed; on
/// failure nothing has changed except, possibly, one more backup.
pub(super) fn prepare(inner: &Inner, name: &str) -> Result<(), BackupError> {
    let options = &inner.options;
    let folder = inner.folder()?.ok_or(BackupError::NotFound)?;
    let chosen = list::read(&folder, options.prefix, name).ok_or(BackupError::NotFound)?;
    check(&folder.join(name))?;

    let staged = options.db.lock_blocking(|slot| {
        let Some(conn) = slot else {
            return Err(Failure::Restore(DbError::Closed.to_string()));
        };
        // From here to the restart nothing else can write, so the safety
        // backup holds everything.
        checkpoint(conn).map_err(|e| Failure::Restore(e.to_string()))?;
        let safety = back_up_current(inner, conn, &folder, &chosen).map_err(Failure::Safety)?;
        settings::record_success(conn, settings::now())
            .map_err(|e| Failure::Restore(e.to_string()))?;
        let keep_days = settings::keep_days(conn).unwrap_or(settings::MAX_KEEP_DAYS);
        if let Err(err) = stage(inner, conn, &folder, &chosen) {
            for file in [CARRYOVER_STAGED, PENDING_PARTIAL] {
                let _ = fs::remove_file(options.data_dir.join(file));
            }
            return Err(Failure::Restore(err.to_string()));
        }
        // Closed before the restart: Windows can't rename an open file.
        if let Some(conn) = slot.take()
            && let Err((_, err)) = conn.close()
        {
            tracing::warn!(error = %err, "database not closed cleanly before the restart");
        }
        Ok((safety, keep_days))
    });

    match staged {
        Ok((safety, keep_days)) => {
            inner.delete_older_than(&folder, &safety.name, keep_days);
            tracing::info!(name, safety = %safety.name, "restore staged");
            Ok(())
        }
        Err(Failure::Safety(err)) => {
            inner.record_failure(&err);
            Err(BackupError::RestoreFailed(format!("safety backup: {err}")))
        }
        Err(Failure::Restore(reason)) => {
            inner.publish_status();
            Err(BackupError::RestoreFailed(reason))
        }
    }
}

enum Failure {
    /// The *Antes de restaurar* backup failed; recorded as a failed backup.
    Safety(BackupError),
    Restore(String),
}

/// The backup opens, is whole, and isn't from a newer app.
fn check(path: &Path) -> Result<(), BackupError> {
    let invalid = |err: rusqlite::Error| BackupError::Invalid(err.to_string());
    let conn = list::open_read_only(path).map_err(invalid)?;
    let result: String = conn
        .query_row("PRAGMA integrity_check", [], |row| row.get(0))
        .map_err(invalid)?;
    if result != "ok" {
        return Err(BackupError::Invalid(result));
    }
    let found = migrations::schema_version(&conn).map_err(invalid)?;
    let latest = migrations::latest_version(MIGRATIONS);
    if found == 0 {
        // SQLite sees an empty file as a valid, empty database.
        return Err(BackupError::Invalid("not a database made by this app".into()));
    }
    if found > latest {
        return Err(BackupError::TooNew { found, latest });
    }
    Ok(())
}

/// Moves everything from the WAL into the database file.
fn checkpoint(conn: &Connection) -> rusqlite::Result<()> {
    let busy: bool = conn.query_row("PRAGMA wal_checkpoint(TRUNCATE)", [], |row| row.get(0))?;
    if busy {
        return Err(rusqlite::Error::SqliteFailure(
            rusqlite::ffi::Error::new(rusqlite::ffi::SQLITE_BUSY),
            Some("the database is in use by another program".into()),
        ));
    }
    Ok(())
}

fn back_up_current(
    inner: &Inner,
    conn: &Connection,
    folder: &Path,
    chosen: &BackupInfo,
) -> Result<BackupInfo, BackupError> {
    let copier = Copier::begin(&inner.options, folder)?;
    let snapshot = copier.snapshot(conn, CopyKind::BeforeRestore, Some(chosen.taken_at))?;
    copier.finish(snapshot)
}

fn stage(
    inner: &Inner,
    conn: &Connection,
    folder: &Path,
    chosen: &BackupInfo,
) -> Result<(), Box<dyn std::error::Error>> {
    let data_dir = &inner.options.data_dir;
    let carryover = Carryover {
        restored_taken_at: chosen.taken_at,
        backup_settings: settings::export_backup_settings(conn)?,
    };
    let carryover_path = data_dir.join(CARRYOVER_STAGED);
    fs::write(&carryover_path, serde_json::to_vec(&carryover)?)?;
    fs::File::options().write(true).open(&carryover_path)?.sync_all()?;

    let partial = data_dir.join(PENDING_PARTIAL);
    (inner.options.copy_file.0)(&folder.join(&chosen.name), &partial)?;
    // The drive may have failed since the first check.
    check(&partial)?;
    fs::rename(&partial, data_dir.join(PENDING_FILE))?;
    sync_folder(data_dir);
    Ok(())
}

/// Swaps in a staged restore, keeping the replaced database as
/// [`BEFORE_RESTORE_FILE`]. Must run before the database is opened. Does
/// nothing when no restore is staged.
pub fn apply_pending_restore(data_dir: &Path) -> io::Result<()> {
    let live = db::db_path(data_dir);
    let pending = data_dir.join(PENDING_FILE);
    let staged_carryover = data_dir.join(CARRYOVER_STAGED);
    remove_if_present(&data_dir.join(PENDING_PARTIAL))?;
    if !pending.exists() {
        // A restore that stopped before its point of no return.
        return remove_if_present(&staged_carryover);
    }

    tracing::info!("finishing a restore");
    if staged_carryover.exists() {
        rename_patiently(&staged_carryover, &data_dir.join(CARRYOVER_FILE))?;
    }
    if live.exists() {
        flush_wal(data_dir, &live);
    }
    for suffix in ["-wal", "-shm"] {
        remove_if_present(&data_dir.join(format!("{}{suffix}", db::DB_FILE_NAME)))?;
    }
    if live.exists() {
        let before = data_dir.join(BEFORE_RESTORE_FILE);
        remove_if_present(&before)?;
        rename_patiently(&live, &before)?;
    }
    rename_patiently(&pending, &live)?;
    sync_folder(data_dir);
    Ok(())
}

/// The WAL is empty after a normal restore. If it isn't, its writes go into
/// the database file first, so the kept copy has them.
fn flush_wal(data_dir: &Path, live: &Path) {
    let wal = data_dir.join(format!("{}-wal", db::DB_FILE_NAME));
    if !fs::metadata(&wal).is_ok_and(|m| m.len() > 0) {
        return;
    }
    let flushed = Connection::open(live).and_then(|conn| checkpoint(&conn));
    if let Err(err) = flushed {
        tracing::warn!(error = %err, "last writes missing from the before-restore copy");
    }
}

/// After migrations: puts back the backup settings from before the restore
/// and leaves the restored-data notice. Does nothing without a carry-over.
pub fn finish_restore(conn: &mut Connection, data_dir: &Path) -> Result<(), DbError> {
    let path = data_dir.join(CARRYOVER_FILE);
    let bytes = match fs::read(&path) {
        Ok(bytes) => bytes,
        Err(err) if err.kind() == io::ErrorKind::NotFound => return Ok(()),
        Err(err) => return Err(DbError::Restore(err)),
    };
    match serde_json::from_slice::<Carryover>(&bytes) {
        Ok(carryover) => {
            let tx = conn.transaction()?;
            settings::replace_backup_settings(&tx, &carryover.backup_settings)?;
            settings::set_notice(
                &tx,
                &RestoreNotice {
                    restored_taken_at: carryover.restored_taken_at,
                    restored_at: settings::now(),
                },
            )?;
            tx.commit()?;
        }
        // The data is fine; losing the settings must not stop the app.
        Err(err) => tracing::error!(error = %err, "backup settings not carried over"),
    }
    fs::remove_file(&path).map_err(DbError::Restore)
}

fn remove_if_present(path: &Path) -> io::Result<()> {
    match fs::remove_file(path) {
        Err(err) if err.kind() != io::ErrorKind::NotFound => Err(err),
        _ => Ok(()),
    }
}

/// Renames, retrying for a while: right after a restart, the old process may
/// still be closing its files.
fn rename_patiently(from: &Path, to: &Path) -> io::Result<()> {
    let start = Instant::now();
    loop {
        match fs::rename(from, to) {
            Err(_) if start.elapsed() < RENAME_PATIENCE => {
                std::thread::sleep(Duration::from_millis(100));
            }
            result => return result,
        }
    }
}
