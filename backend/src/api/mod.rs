//! The HTTP API.

pub mod auth;
pub mod backups;
pub mod error;
pub mod events_ws;
pub mod health;

use axum::Router;
use axum::extract::Request;
use axum::middleware::{self, Next};
use axum::response::Response;
use axum::routing::{get, post, put};

use std::time::Duration;

use crate::backup::Backups;
use crate::db::Db;
use crate::events::EventBus;

pub use error::{ApiError, ApiJson};

/// Shared state for every handler.
#[derive(Clone)]
pub struct AppState {
    pub db: Db,
    pub backups: Backups,
    pub token: String,
    pub allowed_origins: Vec<&'static str>,
    pub events: EventBus,
    /// How often the event channel pings each client.
    pub ping_interval: Duration,
}

/// The API router.
pub fn router(state: AppState) -> Router {
    router_with(state, Router::new())
}

/// The API router plus `extra` routes, which get the same error handling,
/// access control and logging. Used by tests to mount probe handlers.
pub fn router_with(state: AppState, extra: Router<AppState>) -> Router {
    let cors = auth::cors_layer(&state.allowed_origins);
    Router::new()
        .route("/api/health", get(health::health))
        .route(auth::EVENTS_PATH, get(events_ws::events))
        .route("/api/backups", get(backups::status).post(backups::take))
        .route("/api/backups/settings", put(backups::save_settings))
        .route("/api/backups/{name}/restore", post(backups::restore))
        .route("/api/backups/restore-notice/dismiss", post(backups::dismiss_notice))
        .merge(extra)
        .fallback(error::not_found)
        .layer(middleware::from_fn_with_state(
            state.clone(),
            auth::require_origin_and_token,
        ))
        .layer(middleware::from_fn(log_request))
        .layer(cors)
        .with_state(state)
}

/// Logs method, path and status. Never the query string, which can carry the
/// access token.
async fn log_request(request: Request, next: Next) -> Response {
    let method = request.method().clone();
    let path = request.uri().path().to_owned();
    let response = next.run(request).await;
    tracing::info!(%method, %path, status = response.status().as_u16(), "request");
    response
}
