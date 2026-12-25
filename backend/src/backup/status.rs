//! The backup status shared by the Backups screen, the header warning and
//! the restored-data notice.

use chrono::{DateTime, Duration, Utc};
use serde::Serialize;

use super::list::BackupInfo;
use crate::settings::{CopyKind, LastError};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Warning {
    None,
    /// No backup folder is set.
    NoFolder,
    /// No backup has succeeded in the last 48 hours.
    Stale,
}

/// The backup holding the newest data, offered by the notice.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NewestBackup {
    pub name: String,
    pub taken_at: DateTime<Utc>,
    pub kind: CopyKind,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NoticeStatus {
    pub restored_taken_at: DateTime<Utc>,
    pub newest: Option<NewestBackup>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    pub folder: Option<String>,
    pub keep_days: u32,
    pub last_success_at: Option<DateTime<Utc>>,
    pub last_error: Option<LastError>,
    pub warning: Warning,
    pub folder_reachable: bool,
    pub restore_notice: Option<NoticeStatus>,
    /// Left out of the live event; the screen loads it.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub backups: Option<Vec<BackupInfo>>,
}

pub fn warning(
    folder_set: bool,
    last_success: Option<DateTime<Utc>>,
    now: DateTime<Utc>,
) -> Warning {
    if !folder_set {
        Warning::NoFolder
    } else if last_success.is_none_or(|at| now - at > Duration::hours(48)) {
        Warning::Stale
    } else {
        Warning::None
    }
}

/// The last error, unless a backup has succeeded since.
pub fn current_error(
    last_error: Option<LastError>,
    last_success: Option<DateTime<Utc>>,
) -> Option<LastError> {
    last_error.filter(|error| last_success.is_none_or(|at| error.at > at))
}

/// The readable backup with the latest time after `restored_taken_at`,
/// ignoring copies of a database without restaurant data.
pub fn newest_after(
    backups: &[BackupInfo],
    restored_taken_at: DateTime<Utc>,
) -> Option<NewestBackup> {
    backups
        .iter()
        .filter(|b| b.taken_at > restored_taken_at && !b.source_empty)
        .filter_map(|b| b.kind.map(|kind| (b, kind)))
        .max_by_key(|(b, _)| b.taken_at)
        .map(|(b, kind)| NewestBackup {
            name: b.name.clone(),
            taken_at: b.taken_at,
            kind,
        })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at(text: &str) -> DateTime<Utc> {
        text.parse().unwrap()
    }

    #[test]
    fn warning_rule() {
        let now = at("2026-12-25T18:00:00Z");
        let ago = |hours| Some(now - Duration::hours(hours));
        assert_eq!(warning(false, None, now), Warning::NoFolder);
        assert_eq!(warning(false, ago(1), now), Warning::NoFolder);
        assert_eq!(warning(true, None, now), Warning::Stale, "never succeeded");
        assert_eq!(warning(true, ago(47), now), Warning::None);
        assert_eq!(warning(true, ago(49), now), Warning::Stale);
    }

    #[test]
    fn error_is_shown_only_when_newer_than_the_last_success() {
        let error = LastError { at: at("2026-12-25T10:00:00Z"), code: "backup_failed".into() };
        let show = |success| current_error(Some(error.clone()), success);
        assert_eq!(show(None), Some(error.clone()));
        assert_eq!(show(Some(at("2026-12-25T09:00:00Z"))), Some(error.clone()));
        assert_eq!(show(Some(at("2026-12-25T11:00:00Z"))), None);
        assert_eq!(current_error(None, None), None);
    }

    fn backup(name: &str, taken: &str, kind: Option<CopyKind>, source_empty: bool) -> BackupInfo {
        BackupInfo {
            name: name.into(),
            taken_at: at(taken),
            size_bytes: 1,
            kind,
            restoring_taken_at: None,
            source_empty,
        }
    }

    #[test]
    fn newest_skips_older_empty_and_unreadable_backups() {
        let restored = at("2026-12-18T18:30:00Z");
        let regular = Some(CopyKind::Regular);
        let mut backups = vec![
            backup("older", "2026-12-17T00:00:00Z", regular, false),
            backup("restored", "2026-12-18T18:30:00Z", regular, false),
            backup("empty", "2026-12-25T00:00:00Z", Some(CopyKind::BeforeRestore), true),
            backup("damaged", "2026-12-26T00:00:00Z", None, false),
        ];
        assert_eq!(newest_after(&backups, restored), None);

        backups.push(backup("newer", "2026-12-24T22:05:00Z", regular, false));
        backups.push(backup("new", "2026-12-20T22:05:00Z", regular, false));
        assert_eq!(newest_after(&backups, restored).unwrap().name, "newer");
    }
}
