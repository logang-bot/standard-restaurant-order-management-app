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
        ..backend::Config::new(data_dir.clone())
    };
    let running = backend::start(config).await?;

    // Printed, not logged: the log file never contains the token.
    println!("Backend listening.");
    println!("  VITE_BACKEND_URL={}", running.base_url());
    println!("  VITE_BACKEND_TOKEN={}", running.token);
    println!("  data dir: {}", data_dir.display());

    tokio::signal::ctrl_c().await?;
    Ok(())
}
