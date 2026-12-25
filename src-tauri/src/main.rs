// Prevents an extra console window on Windows in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

//! Desktop host: starts the backend, then opens the one app window and hands
//! it the backend's address and access token (or the startup error code).

use std::path::PathBuf;
use std::time::Duration;

use serde_json::json;
use tauri::{App, AppHandle, Manager, RunEvent, WebviewUrl, WebviewWindowBuilder};

const MAIN_WINDOW: &str = "main";

/// Closing never waits longer than this for the backup at close.
const CLOSE_BACKUP_LIMIT: Duration = Duration::from_secs(15);

/// Keeps the log writer alive for the life of the app.
struct LogGuard(#[allow(dead_code)] Option<backend::logging::LogGuard>);

fn focus_main_window(app: &AppHandle) {
    tracing::info!("second launch detected; focusing the existing window");
    if let Some(window) = app.get_webview_window(MAIN_WINDOW) {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

/// Where the database and logs live: the OS app-data folder in release
/// builds, `.dev-data/` in the project for development builds.
fn data_dir(app: &App) -> tauri::Result<PathBuf> {
    choose_data_dir(cfg!(debug_assertions), || app.path().app_data_dir())
}

fn choose_data_dir(
    development: bool,
    app_data_dir: impl FnOnce() -> tauri::Result<PathBuf>,
) -> tauri::Result<PathBuf> {
    if development {
        Ok(backend::dev_data_dir())
    } else {
        app_data_dir()
    }
}

fn setup(app: &mut App) -> Result<(), Box<dyn std::error::Error>> {
    let data_dir = data_dir(app)?;

    let log_guard = match backend::logging::init(&data_dir) {
        Ok(guard) => Some(guard),
        Err(err) => {
            eprintln!("logging unavailable: {err}");
            None
        }
    };
    app.manage(LogGuard(log_guard));
    tracing::info!(data_dir = %data_dir.display(), "starting");

    let handle = app.handle().clone();
    let config = backend::Config {
        restart: backend::Restart::new(move || handle.request_restart()),
        ..backend::Config::new(&data_dir)
    };
    let started = tauri::async_runtime::block_on(backend::start(config));
    let backend_info = match started {
        Ok(running) => {
            let info = json!({ "baseUrl": running.base_url(), "token": running.token });
            app.manage(running);
            info
        }
        Err(err) => {
            tracing::error!(error = %err, "backend failed to start");
            json!({ "startupError": err.code.as_str() })
        }
    };

    WebviewWindowBuilder::new(app, MAIN_WINDOW, WebviewUrl::default())
        .title("Pedidos")
        .inner_size(1280.0, 800.0)
        .min_inner_size(800.0, 600.0)
        // Keeps the Windows origin at http://tauri.localhost, which the
        // backend allows.
        .use_https_scheme(false)
        .initialization_script(format!("window.__BACKEND__ = Object.freeze({backend_info});"))
        .build()?;
    Ok(())
}

fn main() {
    tauri::Builder::default()
        // Registered first: a second launch focuses the running window and exits.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            focus_main_window(app);
        }))
        .plugin(tauri_plugin_dialog::init())
        .setup(setup)
        .build(tauri::generate_context!())
        .expect("error while building the application")
        .run(|app, event| {
            // Also fires for the restart of a restore, when the database is
            // already closed and no backup is taken.
            if let RunEvent::ExitRequested { .. } = event
                && let Some(running) = app.try_state::<backend::Running>()
            {
                tauri::async_runtime::block_on(running.backup_on_exit(CLOSE_BACKUP_LIMIT));
            }
        });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn development_builds_use_the_project_dev_data_folder() {
        let dir = choose_data_dir(true, || unreachable!("app-data is not used in development"));
        assert_eq!(dir.unwrap(), backend::dev_data_dir());
    }

    #[test]
    fn release_builds_use_the_os_app_data_folder() {
        let os_dir = PathBuf::from("/home/someone/.local/share/bo.restaurante.pedidos");
        let dir = choose_data_dir(false, || Ok(os_dir.clone()));
        assert_eq!(dir.unwrap(), os_dir);
    }
}
