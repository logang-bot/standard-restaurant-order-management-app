//! Restaurant order system backend. Owns the database and serves the HTTP +
//! WebSocket API. Has no dependency on Tauri so it can be tested and run
//! headless.

pub mod api;
pub mod db;
pub mod events;
pub mod logging;
pub mod startup;

use std::net::{Ipv4Addr, SocketAddr};
use std::path::PathBuf;
use std::time::Duration;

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
}

impl Running {
    /// Base URL of the API, e.g. `http://127.0.0.1:40123`.
    pub fn base_url(&self) -> String {
        format!("http://{}", self.addr)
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
    let state = api::AppState {
        db: db.clone(),
        token: token.clone(),
        allowed_origins: api::auth::allowed_origins(config.allow_dev_origin),
        events: events.clone(),
        ping_interval: config.ping_interval,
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
    tracing::info!(%addr, "backend started");

    Ok(Running {
        addr,
        token,
        db,
        events,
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
