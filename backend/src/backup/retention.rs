//! Which backups to delete after a successful one.

use std::collections::{HashMap, HashSet};

use chrono::{DateTime, Duration, NaiveDate, TimeZone, Utc};

use super::list::BackupInfo;
use crate::settings::CopyKind;

/// Every backup this recent is kept.
const KEEP_ALL_HOURS: i64 = 48;

/// The names of the backups to delete. Calendar days are those of `zone`
/// (the laptop's local time).
pub fn select_to_delete<Z: TimeZone>(
    backups: &[BackupInfo],
    keep_days: u32,
    now: DateTime<Utc>,
    zone: &Z,
    just_written: &str,
) -> Vec<String> {
    let day = |backup: &BackupInfo| backup.taken_at.with_timezone(zone).date_naive();
    let is_regular = |backup: &BackupInfo| backup.kind == Some(CopyKind::Regular);

    // An empty copy never takes the place of one with data.
    let mut latest_of_day: HashMap<NaiveDate, &BackupInfo> = HashMap::new();
    for backup in backups.iter().filter(|b| is_regular(b) && !b.source_empty) {
        latest_of_day
            .entry(day(backup))
            .and_modify(|latest| {
                if (backup.taken_at, &backup.name) > (latest.taken_at, &latest.name) {
                    *latest = backup;
                }
            })
            .or_insert(backup);
    }
    let latest: HashSet<&str> = latest_of_day.values().map(|b| b.name.as_str()).collect();

    let all_kept_from = now - Duration::hours(KEEP_ALL_HOURS);
    let oldest_kept = now - Duration::days(keep_days.into());
    backups
        .iter()
        .filter(|backup| {
            let keep = backup.name == just_written
                || backup.taken_at >= all_kept_from
                || (backup.taken_at >= oldest_kept
                    && (!is_regular(backup) || latest.contains(backup.name.as_str())));
            !keep
        })
        .map(|backup| backup.name.clone())
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::{Days, FixedOffset};

    /// Bolivia, UTC-4.
    fn zone() -> FixedOffset {
        FixedOffset::west_opt(4 * 3600).unwrap()
    }

    fn local(text: &str) -> DateTime<Utc> {
        format!("{text}:00-04:00").replace(' ', "T").parse().unwrap()
    }

    fn backup(taken: &str, kind: Option<CopyKind>) -> BackupInfo {
        BackupInfo {
            name: taken.to_owned(),
            taken_at: local(taken),
            size_bytes: 1,
            kind,
            restoring_taken_at: None,
            source_empty: false,
        }
    }

    fn regular(taken: &str) -> BackupInfo {
        backup(taken, Some(CopyKind::Regular))
    }

    fn deleted(backups: &[BackupInfo], keep_days: u32, now: &str) -> Vec<String> {
        select_to_delete(backups, keep_days, local(now), &zone(), now)
    }

    #[test]
    fn five_backups_a_day_for_forty_days_keep_a_month() {
        let now = local("2026-12-25 22:00");
        let mut backups = Vec::new();
        for day in 0..40u64 {
            for hour in [10, 12, 15, 18, 22] {
                let date = now.with_timezone(&zone()).date_naive() - Days::new(day);
                backups.push(regular(&format!("{date} {hour}:00")));
            }
        }
        let gone: HashSet<String> = deleted(&backups, 30, "2026-12-25 22:00").into_iter().collect();
        let kept: Vec<&BackupInfo> = backups.iter().filter(|b| !gone.contains(&b.name)).collect();

        let recent = kept.iter().filter(|b| now - b.taken_at <= Duration::hours(48)).count();
        assert_eq!(recent, 11, "all of the last 48 h: 5 + 5 + the 22:00 one two days ago");
        let mut older: Vec<&str> = kept
            .iter()
            .filter(|b| now - b.taken_at > Duration::hours(48))
            .map(|b| b.name.as_str())
            .collect();
        older.sort();
        assert_eq!(older.len(), 28, "one for each day from 3 to 30 days ago");
        assert!(older.iter().all(|name| name.ends_with("22:00")), "the latest of each day");
        assert_eq!(older[0], "2026-11-25 22:00", "nothing older than 30 days");
    }

    #[test]
    fn older_day_keeps_only_its_latest() {
        let backups = [
            regular("2026-12-20 12:10"),
            regular("2026-12-20 22:05"),
            regular("2026-12-25 22:00"),
        ];
        assert_eq!(deleted(&backups, 30, "2026-12-25 22:00"), ["2026-12-20 12:10"]);
    }

    #[test]
    fn days_are_local_not_utc() {
        // 19:00 and 21:00 in Bolivia are the same local day, but 23:00 and
        // 01:00 of the next day in UTC.
        let backups = [
            regular("2026-12-20 19:00"),
            regular("2026-12-20 21:00"),
            regular("2026-12-25 22:00"),
        ];
        assert_eq!(deleted(&backups, 30, "2026-12-25 22:00"), ["2026-12-20 19:00"]);
    }

    #[test]
    fn before_restore_backup_is_kept_next_to_a_later_regular_one() {
        let backups = [
            backup("2026-12-15 12:00", Some(CopyKind::BeforeRestore)),
            regular("2026-12-15 22:00"),
            regular("2026-12-25 22:00"),
        ];
        assert!(deleted(&backups, 30, "2026-12-25 22:00").is_empty());
    }

    #[test]
    fn before_restore_backup_does_not_displace_a_regular_one() {
        let backups = [
            regular("2026-12-15 12:00"),
            backup("2026-12-15 22:00", Some(CopyKind::BeforeRestore)),
            regular("2026-12-25 22:00"),
        ];
        assert!(deleted(&backups, 30, "2026-12-25 22:00").is_empty());
    }

    #[test]
    fn unreadable_backup_does_not_displace_a_readable_one() {
        let backups = [
            regular("2026-12-20 12:10"),
            backup("2026-12-20 22:05", None),
            regular("2026-12-25 22:00"),
        ];
        assert!(deleted(&backups, 30, "2026-12-25 22:00").is_empty());
    }

    fn empty(taken: &str) -> BackupInfo {
        BackupInfo { source_empty: true, ..regular(taken) }
    }

    #[test]
    fn empty_copy_does_not_displace_one_with_data() {
        let backups = [
            regular("2026-12-20 12:10"),
            empty("2026-12-20 22:05"),
            regular("2026-12-25 22:00"),
        ];
        assert_eq!(deleted(&backups, 30, "2026-12-25 22:00"), ["2026-12-20 22:05"]);
    }

    #[test]
    fn empty_copies_of_the_last_48_hours_are_kept() {
        let backups = [
            empty("2026-12-24 10:00"),
            empty("2026-12-25 10:00"),
            regular("2026-12-25 22:00"),
        ];
        assert!(deleted(&backups, 30, "2026-12-25 22:00").is_empty());
    }

    #[test]
    fn lowering_the_days_leaves_nothing_older() {
        let backups = [
            regular("2026-12-01 22:00"),
            backup("2026-12-02 22:00", Some(CopyKind::BeforeRestore)),
            backup("2026-12-03 22:00", None),
            regular("2026-12-16 22:00"),
            regular("2026-12-25 22:00"),
        ];
        assert_eq!(
            deleted(&backups, 10, "2026-12-25 22:00"),
            ["2026-12-01 22:00", "2026-12-02 22:00", "2026-12-03 22:00"]
        );
    }

    #[test]
    fn just_written_is_kept_when_the_clock_was_set_back() {
        // Now is a year before every other backup, and the new one lost the
        // tie for its own day.
        let backups = [regular("2025-12-25 22:00"), regular("2026-12-24 22:00")];
        let gone = select_to_delete(
            &backups,
            30,
            local("2026-12-25 22:00"),
            &zone(),
            "2025-12-25 22:00",
        );
        assert!(gone.is_empty());
        assert!(deleted(&backups, 30, "2025-12-25 22:00").is_empty(), "nor are the others");
    }
}
