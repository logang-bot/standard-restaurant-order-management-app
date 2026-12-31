//! Restaurant order system backend. Owns the database and serves the HTTP +
//! WebSocket API. Has no dependency on Tauri so it can be tested and run
//! headless.

pub mod access;
pub mod api;
pub mod backup;
pub mod business_day;
pub mod db;
pub mod dining_tables;
pub mod employees;
pub mod events;
pub mod logging;
pub mod menu;
pub mod orders;
pub mod placing;
pub mod reservations;
pub mod sales;
pub mod saved_file;
pub mod secrets;
pub mod settings;
pub mod startup;
pub mod text;
pub mod tickets;

use std::net::{Ipv4Addr, SocketAddr};
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;

pub use backup::Restart;
pub use business_day::Clock;
pub use startup::{StartupError, StartupErrorCode};

/// The application version reported by the health endpoint.
pub const APP_VERSION: &str = env!("CARGO_PKG_VERSION");

/// Data folder for development builds: `.dev-data/` in the project root
/// (ignored by git). Keeps development databases and logs away from the
/// installed app's data, so an unreleased migration never upgrades it.
/// Release builds use the OS app-data folder instead.
pub fn dev_data_dir() -> PathBuf {
    std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .expect("the backend crate lives inside the project folder")
        .join(".dev-data")
}

/// How to start the backend.
#[derive(Debug, Clone)]
pub struct Config {
    /// Folder holding the database (and logs).
    pub data_dir: PathBuf,
    /// Port to listen on; 0 lets the OS pick a free one.
    pub port: u16,
    /// Fixed access token, for browser-based development only. `None`
    /// generates a new random token.
    pub token: Option<String>,
    /// Whether the Vite dev server origin is allowed.
    pub allow_dev_origin: bool,
    /// Events buffered per client before it counts as lagging.
    pub event_capacity: usize,
    /// How often the event channel pings each client.
    pub ping_interval: Duration,
    /// Start of every backup's file name; differs in development builds so
    /// they never touch the installed app's backups.
    pub backup_prefix: &'static str,
    /// Time from startup to the first check for a due backup.
    pub first_backup_check: Duration,
    /// Time between later checks.
    pub backup_check_interval: Duration,
    /// Restarts the app, to finish a restore.
    pub restart: backup::Restart,
    /// Copies a file to or from the backup folder.
    pub copy_file: backup::CopyFile,
    /// The laptop's local time, which decides the business day.
    pub clock: Clock,
    /// How often to check whether a new business day started.
    pub business_day_check_interval: Duration,
    /// How long five wrong PINs in a row block the next try.
    pub pin_lockout: Duration,
}

impl Config {
    /// Production defaults: OS-assigned port, random token, dev origin only
    /// in debug builds.
    pub fn new(data_dir: impl Into<PathBuf>) -> Self {
        Self {
            data_dir: data_dir.into(),
            port: 0,
            token: None,
            allow_dev_origin: cfg!(debug_assertions),
            event_capacity: events::DEFAULT_CAPACITY,
            ping_interval: Duration::from_secs(20),
            backup_prefix: if cfg!(debug_assertions) {
                backup::names::DEV_PREFIX
            } else {
                backup::names::RELEASE_PREFIX
            },
            first_backup_check: Duration::from_secs(60),
            backup_check_interval: Duration::from_secs(60 * 60),
            restart: backup::Restart::default(),
            copy_file: backup::CopyFile::default(),
            clock: Clock::default(),
            business_day_check_interval: Duration::from_secs(60),
            pin_lockout: Duration::from_secs(30),
        }
    }
}

/// A started backend.
#[derive(Clone)]
pub struct Running {
    /// Loopback address the server listens on.
    pub addr: SocketAddr,
    /// The access token for this launch.
    pub token: String,
    pub db: db::Db,
    pub events: events::EventBus,
    pub backups: backup::Backups,
    pub access: access::Access,
}

impl Running {
    /// Base URL of the API, e.g. `http://127.0.0.1:40123`.
    pub fn base_url(&self) -> String {
        format!("http://{}", self.addr)
    }

    /// Takes the backup at close. Returns within `limit`, whatever the
    /// backup folder does.
    pub async fn backup_on_exit(&self, limit: Duration) {
        self.backups.backup_on_exit(limit).await;
    }
}

/// Opens and migrates the database, then serves the API on the loopback
/// interface. Must be called from within a Tokio runtime; the server keeps
/// running on that runtime after this returns.
pub async fn start(config: Config) -> Result<Running, StartupError> {
    let data_dir = config.data_dir.clone();
    let conn = tokio::task::spawn_blocking(move || {
        db::open_and_migrate(&data_dir, db::MIGRATIONS)
    })
    .await
    .map_err(|e| StartupError {
        code: StartupErrorCode::DatabaseOpenFailed,
        detail: e.to_string(),
    })??;
    let db = db::Db::new(conn);

    let token = config.token.unwrap_or_else(api::auth::generate_token);
    let events = events::EventBus::new(config.event_capacity);
    let backups = backup::Backups::new(backup::Options {
        db: db.clone(),
        events: events.clone(),
        data_dir: Arc::from(config.data_dir),
        prefix: config.backup_prefix,
        restart: config.restart,
        copy_file: config.copy_file,
    });
    let access = access::Access::new(db.clone(), config.pin_lockout);
    let state = api::AppState {
        db: db.clone(),
        access: access.clone(),
        backups: backups.clone(),
        token: token.clone(),
        allowed_origins: api::auth::allowed_origins(config.allow_dev_origin),
        events: events.clone(),
        ping_interval: config.ping_interval,
        clock: config.clock.clone(),
    };

    let server_failed = |e: std::io::Error| StartupError {
        code: StartupErrorCode::ServerFailed,
        detail: e.to_string(),
    };
    let listener = tokio::net::TcpListener::bind((Ipv4Addr::LOCALHOST, config.port))
        .await
        .map_err(server_failed)?;
    let addr = listener.local_addr().map_err(server_failed)?;

    let app = api::router(state);
    tokio::spawn(async move {
        if let Err(err) = axum::serve(listener, app).await {
            tracing::error!(error = %err, "API server stopped");
        }
    });
    tokio::spawn(backup::scheduler::run(
        backups.clone(),
        config.first_backup_check,
        config.backup_check_interval,
    ));
    tokio::spawn(business_day::announce_changes(
        config.clock,
        events.clone(),
        config.business_day_check_interval,
    ));
    tracing::info!(%addr, "backend started");

    Ok(Running {
        addr,
        token,
        db,
        events,
        backups,
        access,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dev_data_dir_is_in_the_project_root() {
        let dir = dev_data_dir();
        assert_eq!(dir.file_name().unwrap(), ".dev-data");
        let root = dir.parent().unwrap();
        assert!(root.join("package.json").is_file(), "{}", root.display());
        assert!(root.join("backend").join("Cargo.toml").is_file());
    }
}
