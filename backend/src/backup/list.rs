//! Finding the backups in the folder and reading what each says about itself.

use std::path::Path;

use chrono::{DateTime, Local, Utc};
use rusqlite::{Connection, OpenFlags};
use serde::Serialize;

use super::names;
use crate::settings::{self, CopyDetails, CopyKind};

/// One backup in the folder.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupInfo {
    pub name: String,
    /// Recorded inside the file, or taken from the name if unreadable.
    pub taken_at: DateTime<Utc>,
    pub size_bytes: u64,
    /// `None` when the details inside the file can't be read.
    pub kind: Option<CopyKind>,
    pub restoring_taken_at: Option<DateTime<Utc>>,
    pub source_empty: bool,
}

/// The backups in `folder` with this prefix, newest first. Empty when the
/// folder can't be read.
pub fn list(folder: &Path, prefix: &str) -> Vec<BackupInfo> {
    let Ok(entries) = std::fs::read_dir(folder) else {
        return Vec::new();
    };
    let mut backups: Vec<BackupInfo> = entries
        .flatten()
        .filter_map(|entry| read(folder, prefix, entry.file_name().to_str()?))
        .collect();
    backups.sort_by(|a, b| (b.taken_at, &b.name).cmp(&(a.taken_at, &a.name)));
    backups
}

/// One backup, or `None` if `name` isn't a backup file in the folder.
pub fn read(folder: &Path, prefix: &str, name: &str) -> Option<BackupInfo> {
    let named_time = names::parse(prefix, name)?;
    let path = folder.join(name);
    let metadata = std::fs::metadata(&path).ok().filter(|m| m.is_file())?;
    let details = match read_details(&path) {
        Ok(details) => details,
        Err(err) => {
            tracing::debug!(name, error = %err, "backup details can't be read");
            None
        }
    };
    let size_bytes = metadata.len();
    Some(match details {
        Some(details) => BackupInfo {
            name: name.to_owned(),
            taken_at: details.taken_at,
            size_bytes,
            kind: Some(details.kind),
            restoring_taken_at: details.restoring_taken_at,
            source_empty: details.source_empty,
        },
        None => BackupInfo {
            name: name.to_owned(),
            // A local time skipped by a clock change counts as UTC.
            taken_at: named_time
                .and_local_timezone(Local)
                .earliest()
                .map_or_else(|| named_time.and_utc(), |time| time.to_utc()),
            size_bytes,
            kind: None,
            restoring_taken_at: None,
            source_empty: false,
        },
    })
}

fn read_details(path: &Path) -> rusqlite::Result<Option<CopyDetails>> {
    settings::copy_details(&open_read_only(path)?)
}

/// Opens a backup without ever creating or changing it.
pub fn open_read_only(path: &Path) -> rusqlite::Result<Connection> {
    Connection::open_with_flags(
        path,
        OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX,
    )
}
