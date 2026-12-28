//! The database: a single SQLite file in the app-data folder, owned by the
//! backend alone.

pub(crate) mod change;
pub(crate) mod columns;
pub mod migrations;

use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use rusqlite::Connection;

use crate::backup::restore;

pub use migrations::{MIGRATIONS, Migration};

/// File name of the database inside the data directory.
pub const DB_FILE_NAME: &str = "pedidos.db";

#[derive(Debug, thiserror::Error)]
pub enum DbError {
    #[error("could not create the data directory {path}: {source}")]
    CreateDir { path: PathBuf, source: std::io::Error },
    #[error("could not open the database: {0}")]
    Open(#[source] rusqlite::Error),
    #[error("database schema version {found} is newer than this app supports ({latest})")]
    TooNew { found: u32, latest: u32 },
    #[error("migration {version} ({name}) failed: {source}")]
    MigrationFailed {
        version: u32,
        name: &'static str,
        source: rusqlite::Error,
    },
    #[error("database query failed: {0}")]
    Query(#[from] rusqlite::Error),
    #[error("could not finish a pending restore: {0}")]
    Restore(#[source] std::io::Error),
    #[error("the database is closed; the app is about to restart")]
    Closed,
    #[error("database task did not complete: {0}")]
    Task(String),
}

/// Path of the database file inside `data_dir`.
pub fn db_path(data_dir: &Path) -> PathBuf {
    data_dir.join(DB_FILE_NAME)
}

/// Opens (creating if needed) the database in `data_dir` and brings its schema
/// up to date with `migrations`. A restore staged before the restart replaces
/// the database first.
///
/// A database newer than `migrations` is refused before anything is written
/// to it.
pub fn open_and_migrate(data_dir: &Path, migrations: &[Migration]) -> Result<Connection, DbError> {
    std::fs::create_dir_all(data_dir).map_err(|source| DbError::CreateDir {
        path: data_dir.to_path_buf(),
        source,
    })?;
    restore::apply_pending_restore(data_dir).map_err(DbError::Restore)?;
    let mut conn = Connection::open(db_path(data_dir)).map_err(DbError::Open)?;
    conn.busy_timeout(std::time::Duration::from_secs(5))
        .map_err(DbError::Open)?;
    // Checked before any pragma that writes (journal_mode does).
    migrations::ensure_not_too_new(&conn, migrations)?;
    apply_pragmas(&conn).map_err(DbError::Open)?;
    migrations::migrate(&mut conn, migrations)?;
    restore::finish_restore(&mut conn, data_dir)?;
    Ok(conn)
}

fn apply_pragmas(conn: &Connection) -> rusqlite::Result<()> {
    let mode: String = conn.query_row("PRAGMA journal_mode = WAL", [], |row| row.get(0))?;
    if !mode.eq_ignore_ascii_case("wal") {
        return Err(rusqlite::Error::InvalidParameterName(format!(
            "journal_mode is {mode}, expected wal"
        )));
    }
    conn.execute_batch("PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON;")
}

/// Shared handle to the single database connection, usable from async code.
///
/// One connection behind a mutex: with a single user, serialising queries
/// keeps things simple and avoids `SQLITE_BUSY`.
#[derive(Clone)]
pub struct Db {
    /// `None` once closed for a restore.
    conn: Arc<Mutex<Option<Connection>>>,
}

impl Db {
    pub fn new(conn: Connection) -> Self {
        Self {
            conn: Arc::new(Mutex::new(Some(conn))),
        }
    }

    /// Runs `f` with the connection on a blocking thread.
    pub async fn call<T, F>(&self, f: F) -> Result<T, DbError>
    where
        T: Send + 'static,
        F: FnOnce(&mut Connection) -> rusqlite::Result<T> + Send + 'static,
    {
        let db = self.clone();
        tokio::task::spawn_blocking(move || db.call_blocking(f))
            .await
            .map_err(|e| DbError::Task(e.to_string()))?
    }

    /// Like [`Db::call`], for code already on a blocking thread.
    pub(crate) fn call_blocking<T>(
        &self,
        f: impl FnOnce(&mut Connection) -> rusqlite::Result<T>,
    ) -> Result<T, DbError> {
        self.lock_blocking(|slot| match slot {
            Some(conn) => f(conn).map_err(DbError::Query),
            None => Err(DbError::Closed),
        })
    }

    /// Runs `f` holding the database lock. Taking the connection out of the
    /// slot closes the database: every later call fails with
    /// [`DbError::Closed`].
    pub(crate) fn lock_blocking<T>(&self, f: impl FnOnce(&mut Option<Connection>) -> T) -> T {
        let mut guard = self.conn.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        f(&mut guard)
    }

    /// The database's current schema version.
    pub async fn schema_version(&self) -> Result<u32, DbError> {
        self.call(|conn| migrations::schema_version(conn)).await
    }
}
