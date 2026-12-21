//! Logging to stdout and to a daily rolling file in `<data-dir>/logs`.
//!
//! Never log the access token or request query strings.

use std::path::Path;

use tracing_appender::non_blocking::WorkerGuard;
use tracing_appender::rolling::{RollingFileAppender, Rotation};
use tracing_subscriber::layer::SubscriberExt;
use tracing_subscriber::util::SubscriberInitExt;
use tracing_subscriber::{EnvFilter, fmt};

/// Keep alive for the life of the process so buffered lines reach the file.
pub type LogGuard = WorkerGuard;

/// Number of daily log files kept.
pub const LOG_FILES_KEPT: usize = 14;

/// Folder for log files inside the data directory.
pub fn log_dir(data_dir: &Path) -> std::path::PathBuf {
    data_dir.join("logs")
}

/// Installs the global logger. Keep the returned guard alive for the life of
/// the process so buffered lines reach the file.
///
/// The level defaults to `info` and can be changed with `RUST_LOG`.
pub fn init(data_dir: &Path) -> Result<WorkerGuard, Box<dyn std::error::Error>> {
    // The appender looks for old files to prune before creating the folder.
    std::fs::create_dir_all(log_dir(data_dir))?;
    let appender = RollingFileAppender::builder()
        .rotation(Rotation::DAILY)
        .filename_prefix("pedidos")
        .filename_suffix("log")
        .max_log_files(LOG_FILES_KEPT)
        .build(log_dir(data_dir))?;
    let (file_writer, guard) = tracing_appender::non_blocking(appender);

    let filter = EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info"));
    tracing_subscriber::registry()
        .with(filter)
        .with(fmt::layer())
        .with(fmt::layer().with_ansi(false).with_writer(file_writer))
        .try_init()?;
    Ok(guard)
}
