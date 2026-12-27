//! Typed access to the key-value `settings` table.
//!
//! Every function takes a plain connection, so it also works on a backup
//! copy or while the caller already holds the database lock. Times are stored
//! as RFC 3339 in UTC.

use std::collections::BTreeMap;

use chrono::{DateTime, SecondsFormat, SubsecRound, Utc};
use rusqlite::{Connection, OptionalExtension, params};
use serde::de::Error;
use serde::{Deserialize, Deserializer, Serialize};

pub const DEFAULT_KEEP_DAYS: u32 = 30;
pub const MIN_KEEP_DAYS: u32 = 2;
pub const MAX_KEEP_DAYS: u32 = 365;

pub const MIN_IDLE_LOCK_MINUTES: u32 = 1;
pub const MAX_IDLE_LOCK_MINUTES: u32 = 60;

pub const DEFAULT_HIDE_AFTER_MINUTES: u32 = 5;

pub const DEFAULT_DUPLICATE_MINUTES: u32 = 15;
pub const MIN_DUPLICATE_MINUTES: u32 = 1;
pub const MAX_DUPLICATE_MINUTES: u32 = 60;

const MAX_RESTAURANT_NAME: usize = 60;

const RESTAURANT_NAME: &str = "restaurant.name";
const FOLDER: &str = "backup.folder";
const KEEP_DAYS: &str = "backup.keep_days";
const LAST_SUCCESS_AT: &str = "backup.last_success_at";
const LAST_ERROR_AT: &str = "backup.last_error_at";
const LAST_ERROR_CODE: &str = "backup.last_error_code";
const COPY_TAKEN_AT: &str = "backup_copy.taken_at";
const COPY_KIND: &str = "backup_copy.kind";
const COPY_RESTORING_TAKEN_AT: &str = "backup_copy.restoring_taken_at";
const COPY_SOURCE_EMPTY: &str = "backup_copy.source_empty";
const NOTICE: &str = "restore.notice";
const NOTICE_DISMISSED_AT: &str = "restore.notice_dismissed_at";
const NOTICE_DISMISSED_BY: &str = "restore.notice_dismissed_by";
const REQUIRE_PIN: &str = "access.require_pin";
const IDLE_LOCK_MINUTES: &str = "access.idle_lock_minutes";
const PIN_FREE: &str = "access.pin_free";
const HIDE_AFTER_MINUTES: &str = "access.hide_after_minutes";
const RECOVERY_CODE_HASH: &str = "access.recovery_code_hash";
const DUPLICATE_MINUTES: &str = "orders.duplicate_minutes";
const QUEUE_ORDER: &str = "orders.queue_order";

/// The current time at the precision settings are stored with.
pub fn now() -> DateTime<Utc> {
    Utc::now().trunc_subsecs(3)
}

/// The last failed backup.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct LastError {
    pub at: DateTime<Utc>,
    pub code: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum CopyKind {
    Regular,
    /// Taken just before a restore; the way to undo it.
    BeforeRestore,
}

/// What a backup records about itself, inside the copied file.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CopyDetails {
    pub taken_at: DateTime<Utc>,
    pub kind: CopyKind,
    /// For [`CopyKind::BeforeRestore`]: when the backup being restored was taken.
    pub restoring_taken_at: Option<DateTime<Utc>>,
    /// The copied database held no restaurant data.
    pub source_empty: bool,
}

/// The pending "these are restored data" notice.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RestoreNotice {
    pub restored_taken_at: DateTime<Utc>,
    pub restored_at: DateTime<Utc>,
}

/// How the orders in progress are grouped on screen.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum QueueOrder {
    /// *Listo*, *Nuevo*, *Preparando*.
    ReadyFirst,
    /// *Nuevo*, *Preparando*, *Listo*.
    NewFirst,
}

/// 1 to 60 characters, without spaces at its ends.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RestaurantName(String);

impl RestaurantName {
    pub fn parse(text: &str) -> Option<Self> {
        let name = text.trim();
        (1..=MAX_RESTAURANT_NAME).contains(&name.chars().count()).then(|| Self(name.to_owned()))
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl<'de> Deserialize<'de> for RestaurantName {
    fn deserialize<D: Deserializer<'de>>(input: D) -> Result<Self, D::Error> {
        Self::parse(&String::deserialize(input)?).ok_or_else(|| {
            D::Error::custom(format!("name must have 1 to {MAX_RESTAURANT_NAME} characters"))
        })
    }
}

pub(crate) fn get(conn: &Connection, key: &str) -> rusqlite::Result<Option<String>> {
    conn.query_row("SELECT value FROM settings WHERE key = ?1", [key], |row| row.get(0))
        .optional()
}

pub(crate) fn set(conn: &Connection, key: &str, value: &str) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT INTO settings (key, value) VALUES (?1, ?2)
         ON CONFLICT (key) DO UPDATE SET value = excluded.value",
        params![key, value],
    )?;
    Ok(())
}

fn delete(conn: &Connection, key: &str) -> rusqlite::Result<()> {
    conn.execute("DELETE FROM settings WHERE key = ?1", [key])?;
    Ok(())
}

/// Always as long, so as text they sort by time.
pub(crate) fn format_time(at: DateTime<Utc>) -> String {
    at.to_rfc3339_opts(SecondsFormat::Millis, true)
}

/// A value that can't be parsed counts as not set.
fn get_time(conn: &Connection, key: &str) -> rusqlite::Result<Option<DateTime<Utc>>> {
    Ok(get(conn, key)?.and_then(|text| text.parse().ok()))
}

/// `None` until one is saved.
pub fn restaurant_name(conn: &Connection) -> rusqlite::Result<Option<String>> {
    get(conn, RESTAURANT_NAME)
}

pub fn set_restaurant_name(conn: &Connection, name: &RestaurantName) -> rusqlite::Result<()> {
    set(conn, RESTAURANT_NAME, name.as_str())
}

pub fn folder(conn: &Connection) -> rusqlite::Result<Option<String>> {
    get(conn, FOLDER)
}

pub fn set_folder(conn: &Connection, folder: &str) -> rusqlite::Result<()> {
    set(conn, FOLDER, folder)
}

pub fn keep_days(conn: &Connection) -> rusqlite::Result<u32> {
    Ok(get(conn, KEEP_DAYS)?
        .and_then(|text| text.parse().ok())
        .unwrap_or(DEFAULT_KEEP_DAYS))
}

pub fn set_keep_days(conn: &Connection, days: u32) -> rusqlite::Result<()> {
    set(conn, KEEP_DAYS, &days.to_string())
}

pub fn last_success(conn: &Connection) -> rusqlite::Result<Option<DateTime<Utc>>> {
    get_time(conn, LAST_SUCCESS_AT)
}

pub fn record_success(conn: &Connection, at: DateTime<Utc>) -> rusqlite::Result<()> {
    set(conn, LAST_SUCCESS_AT, &format_time(at))
}

pub fn last_error(conn: &Connection) -> rusqlite::Result<Option<LastError>> {
    let at = get_time(conn, LAST_ERROR_AT)?;
    let code = get(conn, LAST_ERROR_CODE)?;
    Ok(at.zip(code).map(|(at, code)| LastError { at, code }))
}

pub fn record_error(conn: &Connection, at: DateTime<Utc>, code: &str) -> rusqlite::Result<()> {
    set(conn, LAST_ERROR_AT, &format_time(at))?;
    set(conn, LAST_ERROR_CODE, code)
}

/// The details recorded in a backup copy, or `None` when it has none.
pub fn copy_details(conn: &Connection) -> rusqlite::Result<Option<CopyDetails>> {
    let Some(taken_at) = get_time(conn, COPY_TAKEN_AT)? else {
        return Ok(None);
    };
    let kind = match get(conn, COPY_KIND)?.as_deref() {
        Some("regular") => CopyKind::Regular,
        Some("before_restore") => CopyKind::BeforeRestore,
        _ => return Ok(None),
    };
    Ok(Some(CopyDetails {
        taken_at,
        kind,
        restoring_taken_at: get_time(conn, COPY_RESTORING_TAKEN_AT)?,
        source_empty: get(conn, COPY_SOURCE_EMPTY)?.as_deref() == Some("true"),
    }))
}

/// Writes the details into a backup copy. Never used on the live database.
pub fn set_copy_details(conn: &Connection, details: &CopyDetails) -> rusqlite::Result<()> {
    let kind = match details.kind {
        CopyKind::Regular => "regular",
        CopyKind::BeforeRestore => "before_restore",
    };
    set(conn, COPY_TAKEN_AT, &format_time(details.taken_at))?;
    set(conn, COPY_KIND, kind)?;
    set(conn, COPY_SOURCE_EMPTY, if details.source_empty { "true" } else { "false" })?;
    match details.restoring_taken_at {
        Some(at) => set(conn, COPY_RESTORING_TAKEN_AT, &format_time(at)),
        None => delete(conn, COPY_RESTORING_TAKEN_AT),
    }
}

pub fn notice(conn: &Connection) -> rusqlite::Result<Option<RestoreNotice>> {
    Ok(get(conn, NOTICE)?.and_then(|text| serde_json::from_str(&text).ok()))
}

pub fn set_notice(conn: &Connection, notice: &RestoreNotice) -> rusqlite::Result<()> {
    set(conn, NOTICE, &serde_json::to_string(notice).expect("a notice always serialises"))
}

/// Clears the notice and records when, and which employee did it (`None`
/// while there is no manager). Does nothing when none is pending.
pub fn dismiss_notice(conn: &Connection, at: DateTime<Utc>, by: Option<i64>) -> rusqlite::Result<()> {
    if get(conn, NOTICE)?.is_none() {
        return Ok(());
    }
    delete(conn, NOTICE)?;
    set(conn, NOTICE_DISMISSED_AT, &format_time(at))?;
    match by {
        Some(id) => set(conn, NOTICE_DISMISSED_BY, &id.to_string()),
        None => delete(conn, NOTICE_DISMISSED_BY),
    }
}

/// The employee who dismissed the last notice.
pub fn notice_dismissed_by(conn: &Connection) -> rusqlite::Result<Option<i64>> {
    Ok(get(conn, NOTICE_DISMISSED_BY)?.and_then(|text| text.parse().ok()))
}

/// Whether using the app needs a PIN.
pub fn require_pin(conn: &Connection) -> rusqlite::Result<bool> {
    Ok(get(conn, REQUIRE_PIN)?.as_deref() == Some("true"))
}

pub fn set_require_pin(conn: &Connection, on: bool) -> rusqlite::Result<()> {
    set(conn, REQUIRE_PIN, if on { "true" } else { "false" })
}

/// Minutes without use before the app locks. `None` is never. Only counts
/// while [`require_pin`] is on.
pub fn idle_lock_minutes(conn: &Connection) -> rusqlite::Result<Option<u32>> {
    Ok(get(conn, IDLE_LOCK_MINUTES)?
        .and_then(|text| text.parse().ok())
        .filter(|minutes| (MIN_IDLE_LOCK_MINUTES..=MAX_IDLE_LOCK_MINUTES).contains(minutes)))
}

pub fn set_idle_lock_minutes(conn: &Connection, minutes: Option<u32>) -> rusqlite::Result<()> {
    match minutes {
        Some(minutes) => set(conn, IDLE_LOCK_MINUTES, &minutes.to_string()),
        None => delete(conn, IDLE_LOCK_MINUTES),
    }
}

/// Whether the PIN-free mode was turned on. Whether it has any effect also
/// depends on the managers: see [`crate::employees::pin_free`].
pub fn pin_free(conn: &Connection) -> rusqlite::Result<bool> {
    Ok(get(conn, PIN_FREE)?.as_deref() == Some("true"))
}

pub fn set_pin_free(conn: &Connection, on: bool) -> rusqlite::Result<()> {
    set(conn, PIN_FREE, if on { "true" } else { "false" })
}

/// Minutes without use before the screen hides in the PIN-free mode. The
/// limits are those of the idle lock.
pub fn hide_after_minutes(conn: &Connection) -> rusqlite::Result<u32> {
    Ok(get(conn, HIDE_AFTER_MINUTES)?
        .and_then(|text| text.parse().ok())
        .filter(|minutes| (MIN_IDLE_LOCK_MINUTES..=MAX_IDLE_LOCK_MINUTES).contains(minutes))
        .unwrap_or(DEFAULT_HIDE_AFTER_MINUTES))
}

pub fn set_hide_after_minutes(conn: &Connection, minutes: u32) -> rusqlite::Result<()> {
    set(conn, HIDE_AFTER_MINUTES, &minutes.to_string())
}

/// For how many minutes a registered order counts for the duplicate warning.
pub fn duplicate_minutes(conn: &Connection) -> rusqlite::Result<u32> {
    Ok(get(conn, DUPLICATE_MINUTES)?
        .and_then(|text| text.parse().ok())
        .filter(|minutes| (MIN_DUPLICATE_MINUTES..=MAX_DUPLICATE_MINUTES).contains(minutes))
        .unwrap_or(DEFAULT_DUPLICATE_MINUTES))
}

pub fn set_duplicate_minutes(conn: &Connection, minutes: u32) -> rusqlite::Result<()> {
    set(conn, DUPLICATE_MINUTES, &minutes.to_string())
}

pub fn queue_order(conn: &Connection) -> rusqlite::Result<QueueOrder> {
    Ok(match get(conn, QUEUE_ORDER)?.as_deref() {
        Some("new_first") => QueueOrder::NewFirst,
        _ => QueueOrder::ReadyFirst,
    })
}

pub fn set_queue_order(conn: &Connection, order: QueueOrder) -> rusqlite::Result<()> {
    let text = match order {
        QueueOrder::ReadyFirst => "ready_first",
        QueueOrder::NewFirst => "new_first",
    };
    set(conn, QUEUE_ORDER, text)
}

pub fn recovery_code_hash(conn: &Connection) -> rusqlite::Result<Option<String>> {
    get(conn, RECOVERY_CODE_HASH)
}

pub fn set_recovery_code_hash(conn: &Connection, hash: &str) -> rusqlite::Result<()> {
    set(conn, RECOVERY_CODE_HASH, hash)
}

/// Every `backup.*` setting (not the `backup_copy.*` details), for carrying
/// over a restore.
pub fn export_backup_settings(conn: &Connection) -> rusqlite::Result<BTreeMap<String, String>> {
    conn.prepare("SELECT key, value FROM settings WHERE substr(key, 1, 7) = 'backup.'")?
        .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))?
        .collect()
}

/// Replaces every `backup.*` setting with `values`. The days to keep stay when
/// `values` has none: nobody set them on this laptop.
pub fn replace_backup_settings(
    conn: &Connection,
    values: &BTreeMap<String, String>,
) -> rusqlite::Result<()> {
    conn.execute(
        "DELETE FROM settings WHERE substr(key, 1, 7) = 'backup.' AND key <> ?1",
        [KEEP_DAYS],
    )?;
    for (key, value) in values {
        set(conn, key, value)?;
    }
    Ok(())
}
