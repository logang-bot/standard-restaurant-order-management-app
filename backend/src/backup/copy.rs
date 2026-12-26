//! Taking one backup: a consistent copy of the live database into a local
//! temporary file, then a copy to the folder under a temporary name, renamed
//! when complete.
//!
//! The database lock is only needed for the first part, so a slow USB stick
//! never holds up the app.

use std::fs::{self, File};
use std::io;
use std::path::{Path, PathBuf};

use chrono::{DateTime, Local, Utc};
use rusqlite::Connection;
use rusqlite::backup::{Backup, StepResult};

use super::list::{self, BackupInfo};
use super::names::{self, PARTIAL_SUFFIX};
use super::{BackupError, Options};
use crate::settings::{self, CopyDetails, CopyKind};

const TEMP_DIR: &str = "backup-tmp";
const TEMP_FILE: &str = "copy.db";

pub struct Copier<'a> {
    options: &'a Options,
    folder: &'a Path,
    temp_dir: PathBuf,
}

/// A finished local copy, not yet in the backup folder.
pub struct Snapshot {
    taken_at: DateTime<Utc>,
}

impl<'a> Copier<'a> {
    /// Checks the folder and removes what an earlier crash left behind.
    pub fn begin(options: &'a Options, folder: &'a Path) -> Result<Self, BackupError> {
        if !folder.is_dir() {
            return Err(BackupError::FolderUnavailable);
        }
        let copier = Self {
            options,
            folder,
            temp_dir: options.data_dir.join(TEMP_DIR),
        };
        copier.remove_temp_dir();
        remove_partial_files(folder, options.prefix);
        fs::create_dir_all(&copier.temp_dir).map_err(failed)?;
        Ok(copier)
    }

    /// Copies the live database. The caller holds the database lock.
    pub fn snapshot(
        &self,
        live: &Connection,
        kind: CopyKind,
        restoring_taken_at: Option<DateTime<Utc>>,
    ) -> Result<Snapshot, BackupError> {
        let taken_at = settings::now();
        let mut copy = Connection::open(self.temp_file()).map_err(failed)?;
        let step = Backup::new(live, &mut copy).and_then(|backup| backup.step(-1));
        match step.map_err(failed)? {
            StepResult::Done => {}
            other => return Err(BackupError::Failed(format!("copy ended with {other:?}"))),
        }
        let details = CopyDetails {
            taken_at,
            kind,
            restoring_taken_at,
            source_empty: holds_no_restaurant_data(&copy).map_err(failed)?,
        };
        settings::set_copy_details(&copy, &details).map_err(failed)?;
        // A WAL database creates files next to itself even when only read.
        copy.query_row("PRAGMA journal_mode = DELETE", [], |_| Ok(())).map_err(failed)?;
        let check: String = copy
            .query_row("PRAGMA quick_check", [], |row| row.get(0))
            .map_err(failed)?;
        if check != "ok" {
            return Err(BackupError::Failed(format!("the copy is damaged: {check}")));
        }
        copy.close().map_err(|(_, err)| failed(err))?;
        Ok(Snapshot { taken_at })
    }

    /// Moves the copy into the backup folder under its final name.
    pub fn finish(self, snapshot: Snapshot) -> Result<BackupInfo, BackupError> {
        let local = snapshot.taken_at.with_timezone(&Local).naive_local();
        let name = (1..)
            .map(|copy| names::build(self.options.prefix, local, copy))
            .find(|name| !self.folder.join(name).exists())
            .expect("some suffix is free");
        let partial = self.folder.join(format!("{name}{PARTIAL_SUFFIX}"));
        let target = self.folder.join(&name);

        let copied = (self.options.copy_file.0)(&self.temp_file(), &partial)
            .and_then(|()| fs::rename(&partial, &target));
        if let Err(err) = copied {
            let _ = fs::remove_file(&partial);
            if !self.folder.is_dir() {
                return Err(BackupError::FolderUnavailable);
            }
            return Err(failed(err));
        }
        sync_folder(self.folder);
        Ok(list::read(self.folder, self.options.prefix, &name)
            .ok_or_else(|| BackupError::Failed("the new backup can't be found".into()))?)
    }

    fn temp_file(&self) -> PathBuf {
        self.temp_dir.join(TEMP_FILE)
    }

    fn remove_temp_dir(&self) {
        match fs::remove_dir_all(&self.temp_dir) {
            Err(err) if err.kind() != io::ErrorKind::NotFound => {
                tracing::warn!(error = %err, "temporary backup files not removed");
            }
            _ => {}
        }
    }
}

impl Drop for Copier<'_> {
    fn drop(&mut self) {
        self.remove_temp_dir();
    }
}

fn failed(err: impl std::fmt::Display) -> BackupError {
    BackupError::Failed(err.to_string())
}

/// No rows in any table except the settings.
pub(crate) fn holds_no_restaurant_data(conn: &Connection) -> rusqlite::Result<bool> {
    let tables: Vec<String> = conn
        .prepare(
            "SELECT name FROM sqlite_schema
             WHERE type = 'table' AND name <> 'settings' AND name NOT LIKE 'sqlite!_%' ESCAPE '!'",
        )?
        .query_map([], |row| row.get(0))?
        .collect::<rusqlite::Result<_>>()?;
    for table in tables {
        let quoted = table.replace('"', "\"\"");
        let sql = format!("SELECT EXISTS (SELECT 1 FROM \"{quoted}\")");
        if conn.query_row(&sql, [], |row| row.get(0))? {
            return Ok(false);
        }
    }
    Ok(true)
}

/// Removes this build's unfinished files; nobody else's.
fn remove_partial_files(folder: &Path, prefix: &str) {
    let Ok(entries) = fs::read_dir(folder) else {
        return;
    };
    for entry in entries.flatten() {
        let name = entry.file_name();
        let unfinished = name
            .to_str()
            .and_then(|name| name.strip_suffix(PARTIAL_SUFFIX))
            .is_some_and(|name| names::parse(prefix, name).is_some());
        if unfinished {
            let _ = fs::remove_file(entry.path());
        }
    }
}

/// Copies a file and waits until the drive has it.
pub fn copy_and_sync(from: &Path, to: &Path) -> io::Result<()> {
    let mut source = File::open(from)?;
    let mut target = File::create(to)?;
    io::copy(&mut source, &mut target)?;
    target.sync_all()
}

/// Makes a rename inside `folder` durable, where the OS supports it.
pub fn sync_folder(folder: &Path) {
    #[cfg(unix)]
    if let Err(err) = File::open(folder).and_then(|dir| dir.sync_all()) {
        tracing::debug!(error = %err, "folder not synced");
    }
    #[cfg(not(unix))]
    let _ = folder;
}
