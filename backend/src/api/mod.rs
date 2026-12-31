//! The HTTP API.

pub mod access;
pub mod auth;
pub mod backups;
pub mod employees;
pub mod error;
pub mod events_ws;
pub mod files;
pub mod health;
pub mod menu;
pub mod orders;
pub mod reservations;
pub mod restaurant;
pub mod sales;
pub mod sales_export;
pub mod tables;
pub mod tickets;

use axum::Router;
use axum::extract::Request;
use axum::middleware::{self, Next};
use axum::response::Response;
use axum::routing::{get, patch, post, put};
use serde::{Deserialize, Deserializer};

use std::time::Duration;

use crate::access::Access;
use crate::backup::Backups;
use crate::business_day::Clock;
use crate::db::Db;
use crate::events::EventBus;

pub use error::{ApiError, ApiJson, ApiPath, ApiQuery};

/// For a field that can be left out, but not be `null`.
fn present<'de, D: Deserializer<'de>, T: Deserialize<'de>>(input: D) -> Result<Option<T>, D::Error> {
    T::deserialize(input).map(Some)
}

/// Where to put an entry of a list.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Place {
    /// `null` moves it last. Required, so forgetting it isn't read as "last".
    #[serde(deserialize_with = "Option::deserialize")]
    before_id: Option<i64>,
}

/// Shared state for every handler.
#[derive(Clone)]
pub struct AppState {
    pub db: Db,
    pub access: Access,
    pub backups: Backups,
    pub token: String,
    pub allowed_origins: Vec<&'static str>,
    pub events: EventBus,
    /// How often the event channel pings each client.
    pub ping_interval: Duration,
    pub clock: Clock,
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
        .merge(open_routes())
        .merge(management_routes().route_layer(middleware::from_fn_with_state(
            state.clone(),
            auth::require_manager,
        )))
        .merge(extra)
        .fallback(error::not_found)
        .method_not_allowed_fallback(error::not_found)
        .layer(middleware::from_fn_with_state(
            state.clone(),
            auth::require_origin_and_token,
        ))
        .layer(middleware::from_fn(log_request))
        .layer(cors)
        .with_state(state)
}

/// Everything the app does without a manager's PIN.
fn open_routes() -> Router<AppState> {
    Router::new()
        .route("/api/health", get(health::health))
        .route(auth::EVENTS_PATH, get(events_ws::events))
        .route("/api/access", get(access::data))
        .route("/api/session", post(access::sign_in).delete(access::sign_out))
        .route("/api/manage", post(access::open_manage).delete(access::close_manage))
        .route("/api/manage/recover", post(access::recover))
        .route("/api/menu", get(menu::menu))
        // These need the current user instead: their handlers take it.
        .route("/api/menu/items/{id}/sold-out", put(menu::set_sold_out))
        .route("/api/orders", get(orders::list).post(orders::register))
        .route("/api/orders/{id}", get(orders::one).put(orders::edit))
        .route("/api/orders/{id}/undo", post(orders::undo))
        .route("/api/orders/{id}/status", post(orders::move_to))
        .route("/api/orders/{id}/status/undo", post(orders::undo_move))
        .route("/api/orders/{id}/cancel", post(orders::cancel))
        .route("/api/orders/search", get(orders::search))
        .route("/api/orders/{id}/ticket", get(tickets::ticket))
        .route("/api/orders/{id}/ticket/pdf", post(tickets::save_pdf))
        .route("/api/orders/{id}/ticket/pdf/download", post(tickets::download_pdf))
        .route("/api/tickets", get(tickets::day))
        .route("/api/tables", get(tables::list))
        .route("/api/reservations", get(reservations::of_day).post(reservations::take))
        .route("/api/reservations/{id}", put(reservations::edit))
        .route("/api/reservations/{id}/status", post(reservations::move_to))
        .route("/api/reservations/{id}/status/undo", post(reservations::undo_move))
        .route("/api/reservations/search", get(reservations::search))
        .route("/api/reservations/settings", get(reservations::usual_hours))
        .route("/api/reservations/days/{day}/hours", put(reservations::save_hours_of_day))
        .route("/api/restaurant", get(restaurant::data))
        .route("/api/backups", get(backups::status))
        // Checks by itself who may do it.
        .route("/api/backups/restore-notice/dismiss", post(backups::dismiss_notice))
}

/// Everything that needs manager access. A route added here is protected.
fn management_routes() -> Router<AppState> {
    Router::new()
        .route("/api/employees", post(employees::create))
        .route("/api/employees/{id}", patch(employees::update))
        .route("/api/access/settings", put(access::save_settings))
        .route("/api/access/pin-free", put(access::save_pin_free))
        .route("/api/access/recovery-code", post(access::new_recovery_code))
        .route("/api/menu/categories", post(menu::create_category))
        .route("/api/menu/categories/{id}", patch(menu::update_category))
        .route("/api/menu/categories/{id}/move", post(menu::move_category))
        .route("/api/menu/items", post(menu::create_item))
        .route("/api/menu/items/{id}", patch(menu::update_item))
        .route("/api/menu/items/{id}/move", post(menu::move_item))
        .route("/api/orders/settings", put(orders::save_settings))
        .route("/api/reservations/settings", put(reservations::save_usual_hours))
        .route("/api/tables", post(tables::create))
        .route("/api/tables/{id}", patch(tables::update))
        .route("/api/tables/{id}/move", post(tables::place))
        .route("/api/restaurant", put(restaurant::save))
        .route("/api/backups", post(backups::take))
        .route("/api/backups/settings", put(backups::save_settings))
        .route("/api/backups/{name}/restore", post(backups::restore))
        .route("/api/sales", get(sales::sales))
        .route("/api/sales/cancelled", get(sales::cancelled))
        .route("/api/sales/export", post(sales_export::save))
        .route("/api/sales/export/download", post(sales_export::download))
}

/// Logs method, path and status. Never the query string, which can carry the
/// access token or a customer's name.
async fn log_request(request: Request, next: Next) -> Response {
    let method = request.method().clone();
    let path = request.uri().path().to_owned();
    let response = next.run(request).await;
    tracing::info!(%method, %path, status = response.status().as_u16(), "request");
    response
}
