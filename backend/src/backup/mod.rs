//! Backups of the database in a folder outside the laptop's own data, and
//! restoring them.

pub mod copy;
pub mod list;
pub mod names;
pub mod restore;
pub mod retention;
pub mod scheduler;
pub mod status;

use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde_json::json;
use tokio::sync::OwnedMutexGuard;

use crate::db::{Db, DbError};
use crate::events::EventBus;
use crate::settings::{self, CopyKind};
use list::BackupInfo;
use status::{NoticeStatus, Status, Warning};

/// Published when the settings, the status or the notice change.
pub const STATUS_CHANGED: &str = "backups.status_changed";
/// Published just before the app restarts on a restored backup.
pub const RESTORING: &str = "backups.restoring";

/// Created and removed to check that a folder can be written to.
const WRITE_TEST_FILE: &str = ".pedidos-write-test";
/// Lets the response to a restore request reach the window first.
const RESTART_DELAY: Duration = Duration::from_millis(300);
/// Part of the time limit at close kept for recording a failure.
const RECORDING_TIME: Duration = Duration::from_secs(1);

#[derive(Debug, thiserror::Error)]
pub enum BackupError {
    #[error("the backup folder does not exist or can't be written to: {0}")]
    FolderInvalid(String),
    #[error("no backup folder is set, or it can't be reached")]
    FolderUnavailable,
    #[error("another backup or restore is running")]
    InProgress,
    #[error("the backup failed: {0}")]
    Failed(String),
    #[error("no such backup in the folder")]
    NotFound,
    #[error("the backup is damaged: {0}")]
    Invalid(String),
    #[error("the backup has schema version {found}, newer than this app supports ({latest})")]
    TooNew { found: u32, latest: u32 },
    #[error("the restore failed: {0}")]
    RestoreFailed(String),
    #[error(transparent)]
    Db(#[from] DbError),
}

impl BackupError {
    /// The API error code.
    pub fn code(&self) -> &'static str {
        match self {
            Self::FolderInvalid(_) => "backup_folder_invalid",
            Self::FolderUnavailable => "backup_folder_unavailable",
            Self::InProgress => "backup_in_progress",
            Self::Failed(_) => "backup_failed",
            Self::NotFound => "backup_not_found",
            Self::Invalid(_) => "backup_invalid",
            Self::TooNew { .. } => "backup_too_new",
            Self::RestoreFailed(_) => "restore_failed",
            Self::Db(_) => "internal",
        }
    }
}

/// Restarts the app. The host decides how; by default nothing happens.
#[derive(Clone)]
pub struct Restart(Arc<dyn Fn() + Send + Sync>);

impl Restart {
    pub fn new(restart: impl Fn() + Send + Sync + 'static) -> Self {
        Self(Arc::new(restart))
    }
}

impl Default for Restart {
    fn default() -> Self {
        Self::new(|| tracing::warn!("this host can't restart; restart the app by hand"))
    }
}

impl std::fmt::Debug for Restart {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("Restart")
    }
}

type CopyFn = dyn Fn(&Path, &Path) -> std::io::Result<()> + Send + Sync;

/// Copies a file and makes sure it reached the drive.
#[derive(Clone)]
pub struct CopyFile(Arc<CopyFn>);

impl CopyFile {
    pub fn new(
        copy: impl Fn(&Path, &Path) -> std::io::Result<()> + Send + Sync + 'static,
    ) -> Self {
        Self(Arc::new(copy))
    }
}

impl Default for CopyFile {
    fn default() -> Self {
        Self::new(copy::copy_and_sync)
    }
}

impl std::fmt::Debug for CopyFile {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("CopyFile")
    }
}

/// What the service works with.
pub struct Options {
    pub db: Db,
    pub events: EventBus,
    pub data_dir: Arc<Path>,
    pub prefix: &'static str,
    pub restart: Restart,
    pub copy_file: CopyFile,
}

/// The backup service. Cheap to clone.
#[derive(Clone)]
pub struct Backups {
    inner: Arc<Inner>,
}

struct Inner {
    options: Options,
    /// Held by the running backup or restore; a second one is refused.
    operation: Arc<tokio::sync::Mutex<()>>,
    /// The warning last sent to clients, to announce when it changes.
    announced: Mutex<Option<Warning>>,
}

impl Backups {
    pub fn new(options: Options) -> Self {
        Self {
            inner: Arc::new(Inner {
                options,
                operation: Arc::default(),
                announced: Mutex::new(None),
            }),
        }
    }

    /// The current status, with the backups in the folder.
    pub async fn status(&self) -> Result<Status, BackupError> {
        self.blocking(|inner| inner.status()).await
    }

    /// Checks and saves the folder, and the days to keep. `None` leaves the
    /// days as they are.
    pub async fn save_settings(
        &self,
        folder: PathBuf,
        keep_days: Option<u32>,
    ) -> Result<Status, BackupError> {
        self.blocking(move |inner| {
            check_folder(&folder)?;
            let folder = folder
                .to_str()
                .ok_or_else(|| BackupError::FolderInvalid("the path is not valid text".into()))?;
            inner.options.db.call_blocking(|conn| {
                let tx = conn.transaction()?;
                settings::set_folder(&tx, folder)?;
                if let Some(days) = keep_days {
                    settings::set_keep_days(&tx, days)?;
                }
                tx.commit()
            })?;
            inner.publish_status();
            inner.status()
        })
        .await
    }

    /// Takes a backup now. Refused while another backup or restore runs.
    pub async fn take_backup(&self) -> Result<BackupInfo, BackupError> {
        let guard = self.try_begin()?;
        self.take_backup_holding(guard).await
    }

    /// Restores a backup from the current folder: once this returns, the
    /// database is closed and the app is about to restart.
    pub async fn restore(&self, name: &str) -> Result<(), BackupError> {
        let guard = self.try_begin()?;
        let name = name.to_owned();
        let backups = self.clone();
        // Its own task: once the database is closed the restart must follow,
        // even if the request that asked for it is gone.
        let restore = tokio::spawn(async move {
            backups
                .blocking(move |inner| {
                    let _guard = guard;
                    restore::prepare(inner, &name)
                })
                .await?;
            let options = &backups.inner.options;
            options.events.publish(RESTORING, json!({}));
            let restart = options.restart.clone();
            tokio::spawn(async move {
                tokio::time::sleep(RESTART_DELAY).await;
                tracing::info!("restarting to finish the restore");
                (restart.0)();
            });
            Ok(())
        });
        restore
            .await
            .map_err(|e| BackupError::Db(DbError::Task(e.to_string())))?
    }

    /// Clears the restored-data notice.
    pub async fn dismiss_notice(&self, by: Option<i64>) -> Result<Status, BackupError> {
        self.blocking(move |inner| {
            inner.options.db.call_blocking(|conn| {
                let tx = conn.transaction()?;
                settings::dismiss_notice(&tx, settings::now(), by)?;
                tx.commit()
            })?;
            inner.publish_status();
            inner.status()
        })
        .await
    }

    /// The backup at close, giving up after `limit`. A running backup is
    /// waited for first. Skipped with no folder set or during a restore.
    pub async fn backup_on_exit(&self, limit: Duration) {
        let folder = self.inner.options.db.call(|conn| settings::folder(conn));
        match tokio::time::timeout(limit, folder).await {
            Ok(Ok(Some(_))) => {}
            Ok(Ok(None)) | Ok(Err(DbError::Closed)) => return,
            Ok(Err(err)) => {
                tracing::error!(error = %err, "no backup at close");
                return;
            }
            Err(_) => return,
        }
        let backup = async {
            let guard = Arc::clone(&self.inner.operation).lock_owned().await;
            self.take_backup_holding(guard).await
        };
        let backup_limit = limit.saturating_sub(RECORDING_TIME);
        match tokio::time::timeout(backup_limit, backup).await {
            Ok(Ok(_)) | Ok(Err(BackupError::Db(DbError::Closed))) => {}
            Ok(Err(err)) => tracing::warn!(error = %err, "backup at close failed"),
            Err(_) => {
                tracing::warn!("backup at close took too long; closing without it");
                let error = BackupError::Failed("not finished in time at close".into());
                let recording = self.blocking(move |inner| {
                    inner.record_failure(&error);
                    Ok(())
                });
                let _ = tokio::time::timeout(RECORDING_TIME, recording).await;
            }
        }
    }

    /// Takes the daily backup if it is due, and tells the clients if the
    /// warning changed since the last time they heard.
    async fn scheduled_check(&self) {
        let due = self
            .inner
            .options
            .db
            .call(|conn| {
                let due = scheduler::is_due(settings::last_success(conn)?, settings::now());
                Ok(due && settings::folder(conn)?.is_some())
            })
            .await;
        match due {
            Ok(true) => match self.take_backup().await {
                Ok(_) | Err(BackupError::InProgress) => {}
                Err(err) => tracing::warn!(error = %err, "daily backup failed"),
            },
            Ok(false) => {}
            Err(err) => {
                tracing::warn!(error = %err, "could not check whether a backup is due");
                return;
            }
        }
        let _ = self
            .blocking(|inner| {
                inner.publish_if_warning_changed();
                Ok(())
            })
            .await;
    }

    fn try_begin(&self) -> Result<OwnedMutexGuard<()>, BackupError> {
        Arc::clone(&self.inner.operation)
            .try_lock_owned()
            .map_err(|_| BackupError::InProgress)
    }

    async fn take_backup_holding(
        &self,
        guard: OwnedMutexGuard<()>,
    ) -> Result<BackupInfo, BackupError> {
        self.blocking(move |inner| {
            let _guard = guard;
            inner.take_backup()
        })
        .await
    }

    /// Runs `f` on a blocking thread. It keeps running (and holding its
    /// guard) even if the caller goes away.
    async fn blocking<T, F>(&self, f: F) -> Result<T, BackupError>
    where
        T: Send + 'static,
        F: FnOnce(&Inner) -> Result<T, BackupError> + Send + 'static,
    {
        let inner = Arc::clone(&self.inner);
        tokio::task::spawn_blocking(move || f(&inner))
            .await
            .map_err(|e| BackupError::Db(DbError::Task(e.to_string())))?
    }
}

impl Inner {
    /// The configured folder.
    fn folder(&self) -> Result<Option<PathBuf>, DbError> {
        let folder = self.options.db.call_blocking(|conn| settings::folder(conn))?;
        Ok(folder.map(PathBuf::from))
    }

    fn take_backup(&self) -> Result<BackupInfo, BackupError> {
        // Without a folder nothing is attempted, so nothing is recorded.
        let folder = self.folder()?.ok_or(BackupError::FolderUnavailable)?;
        let result = self.write_backup(&folder);
        match &result {
            Ok(info) => {
                self.options
                    .db
                    .call_blocking(|conn| settings::record_success(conn, settings::now()))?;
                tracing::info!(name = %info.name, "backup taken");
                self.delete_old(&folder, info);
                self.publish_status();
            }
            Err(BackupError::Db(DbError::Closed)) => {}
            Err(err) => self.record_failure(err),
        }
        result
    }

    fn write_backup(&self, folder: &Path) -> Result<BackupInfo, BackupError> {
        let copier = copy::Copier::begin(&self.options, folder)?;
        let snapshot = self.options.db.lock_blocking(|slot| match slot {
            Some(conn) => copier.snapshot(conn, CopyKind::Regular, None),
            None => Err(DbError::Closed.into()),
        })?;
        copier.finish(snapshot)
    }

    fn record_failure(&self, error: &BackupError) {
        tracing::warn!(error = %error, "backup failed");
        let recorded = self
            .options
            .db
            .call_blocking(|conn| settings::record_error(conn, settings::now(), error.code()));
        if let Err(err) = recorded {
            tracing::error!(error = %err, "could not record the failed backup");
        }
        self.publish_status();
    }

    /// Follows the days to keep. A failure here never fails the backup.
    fn delete_old(&self, folder: &Path, just_written: &BackupInfo) {
        let keep_days = match self.options.db.call_blocking(|conn| settings::keep_days(conn)) {
            Ok(days) => days,
            Err(err) => {
                tracing::warn!(error = %err, "old backups not deleted");
                return;
            }
        };
        self.delete_older_than(folder, just_written, keep_days);
    }

    /// Does nothing after an empty copy: on a new laptop, the folder may hold
    /// the only copies of the old one's data.
    fn delete_older_than(&self, folder: &Path, just_written: &BackupInfo, keep_days: u32) {
        if just_written.source_empty {
            return;
        }
        let backups = list::list(folder, self.options.prefix);
        let old = retention::select_to_delete(
            &backups,
            keep_days,
            settings::now(),
            &chrono::Local,
            &just_written.name,
        );
        for name in old {
            match std::fs::remove_file(folder.join(&name)) {
                Ok(()) => tracing::info!(%name, "old backup deleted"),
                Err(err) => tracing::warn!(%name, error = %err, "old backup not deleted"),
            }
        }
    }

    fn status(&self) -> Result<Status, BackupError> {
        let (folder, keep_days, last_success_at, last_error, notice) =
            self.options.db.call_blocking(|conn| {
                Ok((
                    settings::folder(conn)?,
                    settings::keep_days(conn)?,
                    settings::last_success(conn)?,
                    settings::last_error(conn)?,
                    settings::notice(conn)?,
                ))
            })?;
        let path = folder.as_deref().map(Path::new);
        let backups = path.map_or_else(Vec::new, |path| list::list(path, self.options.prefix));
        Ok(Status {
            warning: status::warning(folder.is_some(), last_success_at, settings::now()),
            folder_reachable: path.is_some_and(Path::is_dir),
            restore_notice: notice.map(|notice| NoticeStatus {
                restored_taken_at: notice.restored_taken_at,
                newest: status::newest_after(&backups, notice.restored_taken_at),
            }),
            last_error: status::current_error(last_error, last_success_at),
            folder,
            keep_days,
            last_success_at,
            backups: Some(backups),
        })
    }

    fn publish_status(&self) {
        match self.status() {
            Ok(status) => self.publish(status),
            Err(err) => tracing::warn!(error = %err, "backup status not published"),
        }
    }

    fn publish(&self, mut status: Status) {
        *self.lock_announced() = Some(status.warning);
        status.backups = None;
        let data = serde_json::to_value(status).expect("the status always serialises");
        self.options.events.publish(STATUS_CHANGED, data);
    }

    fn publish_if_warning_changed(&self) {
        if let Ok(status) = self.status()
            && *self.lock_announced() != Some(status.warning)
        {
            self.publish(status);
        }
    }

    fn lock_announced(&self) -> std::sync::MutexGuard<'_, Option<Warning>> {
        self.announced.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

/// The folder exists and a file can be created and removed in it.
fn check_folder(folder: &Path) -> Result<(), BackupError> {
    let invalid = |reason: String| BackupError::FolderInvalid(reason);
    if !folder.is_absolute() {
        return Err(invalid("not a full path".into()));
    }
    if !folder.is_dir() {
        return Err(invalid("not an existing folder".into()));
    }
    let test_file = folder.join(WRITE_TEST_FILE);
    std::fs::write(&test_file, b"").map_err(|e| invalid(e.to_string()))?;
    std::fs::remove_file(&test_file).map_err(|e| invalid(e.to_string()))
}
