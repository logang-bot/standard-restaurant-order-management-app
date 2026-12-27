//! persistence-and-backups 1.2: typed access to the `settings` table.

use backend::db::{self, MIGRATIONS};
use backend::settings::{self, CopyDetails, CopyKind, LastError, QueueOrder, RestaurantName, RestoreNotice};
use chrono::{DateTime, Utc};
use rusqlite::Connection;

fn open() -> (tempfile::TempDir, Connection) {
    let tmp = tempfile::tempdir().unwrap();
    let conn = db::open_and_migrate(tmp.path(), MIGRATIONS).unwrap();
    (tmp, conn)
}

fn at(text: &str) -> DateTime<Utc> {
    text.parse().unwrap()
}

#[test]
fn an_empty_table_gives_the_defaults() {
    let (_tmp, conn) = open();
    assert_eq!(settings::folder(&conn).unwrap(), None);
    assert_eq!(settings::keep_days(&conn).unwrap(), 30);
    assert_eq!(settings::last_success(&conn).unwrap(), None);
    assert_eq!(settings::last_error(&conn).unwrap(), None);
    assert_eq!(settings::copy_details(&conn).unwrap(), None);
    assert_eq!(settings::notice(&conn).unwrap(), None);
}

#[test]
fn folder_and_days_round_trip_and_overwrite() {
    let (_tmp, conn) = open();
    settings::set_folder(&conn, "/media/José/copias").unwrap();
    settings::set_keep_days(&conn, 90).unwrap();
    assert_eq!(settings::folder(&conn).unwrap().as_deref(), Some("/media/José/copias"));
    assert_eq!(settings::keep_days(&conn).unwrap(), 90);

    settings::set_folder(&conn, "D:\\Copias").unwrap();
    settings::set_keep_days(&conn, 10).unwrap();
    assert_eq!(settings::folder(&conn).unwrap().as_deref(), Some("D:\\Copias"));
    assert_eq!(settings::keep_days(&conn).unwrap(), 10);
}

#[test]
fn status_round_trips_and_is_stored_as_rfc_3339_utc() {
    let (_tmp, conn) = open();
    let success = at("2026-12-25T18:30:05Z");
    let failure = at("2026-12-25T19:00:00Z");
    settings::record_success(&conn, success).unwrap();
    settings::record_error(&conn, failure, "backup_failed").unwrap();
    assert_eq!(settings::last_success(&conn).unwrap(), Some(success));
    assert_eq!(
        settings::last_error(&conn).unwrap(),
        Some(LastError { at: failure, code: "backup_failed".into() })
    );
    let raw: String = conn
        .query_row("SELECT value FROM settings WHERE key = 'backup.last_success_at'", [], |r| r.get(0))
        .unwrap();
    assert_eq!(raw, "2026-12-25T18:30:05.000Z");
}

#[test]
fn copy_details_round_trip() {
    let (_tmp, conn) = open();
    let before_restore = CopyDetails {
        taken_at: at("2026-12-25T18:30:05.250Z"),
        kind: CopyKind::BeforeRestore,
        restoring_taken_at: Some(at("2026-12-18T18:30:00Z")),
        source_empty: true,
    };
    settings::set_copy_details(&conn, &before_restore).unwrap();
    assert_eq!(settings::copy_details(&conn).unwrap(), Some(before_restore));

    // A later copy of a restored database replaces every detail.
    let regular = CopyDetails {
        taken_at: at("2026-12-26T18:30:05Z"),
        kind: CopyKind::Regular,
        restoring_taken_at: None,
        source_empty: false,
    };
    settings::set_copy_details(&conn, &regular).unwrap();
    assert_eq!(settings::copy_details(&conn).unwrap(), Some(regular));
}

#[test]
fn notice_round_trips_and_dismissal_records_the_time() {
    let (_tmp, conn) = open();
    let notice = RestoreNotice {
        restored_taken_at: at("2026-12-18T18:30:00Z"),
        restored_at: at("2026-12-25T18:30:00Z"),
    };
    settings::set_notice(&conn, &notice).unwrap();
    assert_eq!(settings::notice(&conn).unwrap(), Some(notice));

    settings::dismiss_notice(&conn, at("2026-12-25T19:00:00Z"), Some(7)).unwrap();
    assert_eq!(settings::notice_dismissed_by(&conn).unwrap(), Some(7));
    assert_eq!(settings::notice(&conn).unwrap(), None);
    let raw: String = conn
        .query_row("SELECT value FROM settings WHERE key = 'restore.notice_dismissed_at'", [], |r| r.get(0))
        .unwrap();
    assert_eq!(raw, "2026-12-25T19:00:00.000Z");
}

#[test]
fn carrying_over_replaces_every_backup_setting_and_nothing_else() {
    let (_tmp, source) = open();
    settings::set_folder(&source, "/b").unwrap();
    settings::record_success(&source, at("2026-12-25T18:30:05Z")).unwrap();
    let carried = settings::export_backup_settings(&source).unwrap();

    let (_tmp2, target) = open();
    settings::set_folder(&target, "/a").unwrap();
    settings::record_error(&target, at("2026-12-01T00:00:00Z"), "backup_failed").unwrap();
    target.execute("INSERT INTO settings VALUES ('restaurant.name', 'Sabor')", []).unwrap();

    settings::replace_backup_settings(&target, &carried).unwrap();

    assert_eq!(settings::folder(&target).unwrap().as_deref(), Some("/b"));
    assert_eq!(settings::last_success(&target).unwrap(), Some(at("2026-12-25T18:30:05Z")));
    assert_eq!(settings::last_error(&target).unwrap(), None, "the old error does not come back");
    let name: String = target
        .query_row("SELECT value FROM settings WHERE key = 'restaurant.name'", [], |r| r.get(0))
        .unwrap();
    assert_eq!(name, "Sabor");
}

// --- employees-and-access 1.3: PIN settings ---

#[test]
fn pin_settings_are_off_by_default_and_round_trip() {
    let (_tmp, conn) = open();
    assert!(!settings::require_pin(&conn).unwrap());
    assert_eq!(settings::idle_lock_minutes(&conn).unwrap(), None);
    assert_eq!(settings::recovery_code_hash(&conn).unwrap(), None);
    assert_eq!(settings::notice_dismissed_by(&conn).unwrap(), None);

    settings::set_require_pin(&conn, true).unwrap();
    settings::set_recovery_code_hash(&conn, "hash").unwrap();
    assert!(settings::require_pin(&conn).unwrap());
    assert_eq!(settings::recovery_code_hash(&conn).unwrap().as_deref(), Some("hash"));
    settings::set_require_pin(&conn, false).unwrap();
    assert!(!settings::require_pin(&conn).unwrap());

    // Out of range counts as not set; saving it is refused before this.
    for (minutes, read) in [(0, None), (1, Some(1)), (60, Some(60)), (61, None)] {
        settings::set_idle_lock_minutes(&conn, Some(minutes)).unwrap();
        assert_eq!(settings::idle_lock_minutes(&conn).unwrap(), read, "{minutes}");
    }
    settings::set_idle_lock_minutes(&conn, Some(5)).unwrap();
    settings::set_idle_lock_minutes(&conn, None).unwrap();
    assert_eq!(settings::idle_lock_minutes(&conn).unwrap(), None);
}

// --- first-time-setup 2.1: the restaurant's name ---

#[test]
fn a_restaurant_name_has_1_to_60_characters_without_the_spaces_around_it() {
    let parsed = |text: &str| RestaurantName::parse(text).map(|name| name.as_str().to_owned());
    let longest = "ñ".repeat(60);
    assert_eq!(parsed("É").as_deref(), Some("É"));
    assert_eq!(parsed(&longest).as_deref(), Some(longest.as_str()), "characters, not bytes");
    assert_eq!(parsed(&format!("  {longest} ")).as_deref(), Some(longest.as_str()));
    assert_eq!(parsed("  Pensión Doña Rosa  ").as_deref(), Some("Pensión Doña Rosa"));
    for wrong in ["", "   ", &"ñ".repeat(61)] {
        assert_eq!(parsed(wrong), None, "{wrong:?}");
    }
}

#[test]
fn the_restaurant_name_round_trips() {
    let (_tmp, conn) = open();
    assert_eq!(settings::restaurant_name(&conn).unwrap(), None);
    for text in ["Pensión Doña Rosa", "Sabor"] {
        settings::set_restaurant_name(&conn, &RestaurantName::parse(text).unwrap()).unwrap();
        assert_eq!(settings::restaurant_name(&conn).unwrap().as_deref(), Some(text));
    }
}

// --- pin-free-mode 1.1 ---

#[test]
fn the_pin_free_mode_is_off_with_5_minutes_by_default_and_round_trips() {
    let (_tmp, conn) = open();
    assert!(!settings::pin_free(&conn).unwrap());
    assert_eq!(settings::hide_after_minutes(&conn).unwrap(), 5);

    settings::set_pin_free(&conn, true).unwrap();
    assert!(settings::pin_free(&conn).unwrap());
    settings::set_pin_free(&conn, false).unwrap();
    assert!(!settings::pin_free(&conn).unwrap());

    // Out of range counts as not set; saving it is refused before this.
    for (minutes, read) in [(0, 5), (1, 1), (60, 60), (61, 5)] {
        settings::set_hide_after_minutes(&conn, minutes).unwrap();
        assert_eq!(settings::hide_after_minutes(&conn).unwrap(), read, "{minutes}");
    }
    conn.execute("UPDATE settings SET value = 'diez' WHERE key = 'access.hide_after_minutes'", []).unwrap();
    assert_eq!(settings::hide_after_minutes(&conn).unwrap(), 5);
}

#[test]
fn the_duplicate_window_is_15_minutes_when_missing_or_unreadable() {
    let (_tmp, conn) = open();
    assert_eq!(settings::duplicate_minutes(&conn).unwrap(), 15);
    for unreadable in ["", "x", "0", "61", "-5", "1.5"] {
        conn.execute("INSERT OR REPLACE INTO settings VALUES ('orders.duplicate_minutes', ?1)", [unreadable])
            .unwrap();
        assert_eq!(settings::duplicate_minutes(&conn).unwrap(), 15, "{unreadable:?}");
    }
    for minutes in [1, 60] {
        settings::set_duplicate_minutes(&conn, minutes).unwrap();
        assert_eq!(settings::duplicate_minutes(&conn).unwrap(), minutes);
    }
}

#[test]
fn the_queue_order_is_ready_first_when_missing_or_unknown() {
    let (_tmp, conn) = open();
    assert_eq!(settings::queue_order(&conn).unwrap(), QueueOrder::ReadyFirst);
    for unknown in ["", "x", "NEW_FIRST", "ready"] {
        conn.execute("INSERT OR REPLACE INTO settings VALUES ('orders.queue_order', ?1)", [unknown]).unwrap();
        assert_eq!(settings::queue_order(&conn).unwrap(), QueueOrder::ReadyFirst, "{unknown:?}");
    }
    for order in [QueueOrder::NewFirst, QueueOrder::ReadyFirst] {
        settings::set_queue_order(&conn, order).unwrap();
        assert_eq!(settings::queue_order(&conn).unwrap(), order);
    }
}
