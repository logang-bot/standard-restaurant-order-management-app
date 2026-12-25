//! Runs the backend without the desktop window, for frontend work in a normal
//! browser and for manual API checks.
//!
//! ```text
//! npm run dev:backend -- --port 4000 --token dev
//! ```
//!
//! Then start Vite with `VITE_BACKEND_URL=http://127.0.0.1:4000` and
//! `VITE_BACKEND_TOKEN=dev`. Development use only: the dev origin is always
//! allowed here.

use std::path::PathBuf;
use std::time::Duration;

use clap::Parser;

#[derive(Parser)]
#[command(about = "Run the Pedidos backend headless (development only)")]
struct Args {
    /// Folder for the database and logs. Defaults to `.dev-data/` in the
    /// project root, the same folder `npm run tauri dev` uses.
    #[arg(long)]
    data_dir: Option<PathBuf>,
    /// Port to listen on (127.0.0.1 only). 0 picks a free port.
    #[arg(long, default_value_t = 0)]
    port: u16,
    /// Fixed access token. Without it, a random token is generated.
    #[arg(long)]
    token: Option<String>,
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let args = Args::parse();
    let data_dir = args.data_dir.unwrap_or_else(backend::dev_data_dir);
    let _log_guard = backend::logging::init(&data_dir)?;

    let config = backend::Config {
        port: args.port,
        token: args.token,
        allow_dev_origin: true,
        restart: backend::Restart::new(restart),
        ..backend::Config::new(data_dir.clone())
    };
    let running = start(config).await?;

    // Printed, not logged: the log file never contains the token.
    println!("Backend listening.");
    println!("  VITE_BACKEND_URL={}", running.base_url());
    println!("  VITE_BACKEND_TOKEN={}", running.token);
    println!("  data dir: {}", data_dir.display());

    tokio::signal::ctrl_c().await?;
    println!("Closing; taking a backup if a folder is set.");
    running.backup_on_exit(Duration::from_secs(15)).await;
    Ok(())
}

/// Starts this program again with the same arguments, to finish a restore.
/// Give `--port` and `--token`, or the browser can't find the new one.
#[cfg(unix)]
fn restart() {
    use std::os::unix::process::CommandExt;
    // Replaces this process, so the port is free again right away.
    let err = match std::env::current_exe() {
        Ok(program) => std::process::Command::new(program).args(std::env::args_os().skip(1)).exec(),
        Err(err) => err,
    };
    eprintln!("could not restart: {err}");
    std::process::exit(1);
}

#[cfg(not(unix))]
fn restart() {
    let started = std::env::current_exe()
        .and_then(|program| std::process::Command::new(program).args(std::env::args_os().skip(1)).spawn());
    if let Err(err) = started {
        eprintln!("could not restart: {err}");
        std::process::exit(1);
    }
    std::process::exit(0);
}

/// Starts the backend. After a restart on Windows the previous process may
/// still hold the port for a moment, so that is retried.
async fn start(config: backend::Config) -> Result<backend::Running, backend::StartupError> {
    let mut attempts = if cfg!(windows) { 20 } else { 1 };
    loop {
        attempts -= 1;
        match backend::start(config.clone()).await {
            Err(err) if attempts > 0 && err.code == backend::StartupErrorCode::ServerFailed => {
                tokio::time::sleep(Duration::from_millis(250)).await;
            }
            result => return result,
        }
    }
}
