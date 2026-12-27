//! `/api/orders`: the orders of today and every change to one. The rules are
//! in [`crate::orders`].

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;
use rusqlite::Connection;
use serde::Deserialize;
use serde::de::Error;
use serde_json::json;

use super::AppState;
use super::auth::CurrentUser;
use super::error::{ApiError, ApiJson, ApiPath};
use crate::business_day::Clock;
use crate::orders::{self, NewOrder, ORDERS_CHANGED, Order, OrderEdit, OrderError, OrderList, Saved};
use crate::settings::{self, MAX_DUPLICATE_MINUTES, MIN_DUPLICATE_MINUTES};

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Settings {
    #[serde(deserialize_with = "duplicate_minutes")]
    duplicate_minutes: u32,
}

fn duplicate_minutes<'de, D: serde::Deserializer<'de>>(input: D) -> Result<u32, D::Error> {
    let minutes = u32::deserialize(input)?;
    if (MIN_DUPLICATE_MINUTES..=MAX_DUPLICATE_MINUTES).contains(&minutes) {
        Ok(minutes)
    } else {
        Err(D::Error::custom(format!(
            "duplicateMinutes must be from {MIN_DUPLICATE_MINUTES} to {MAX_DUPLICATE_MINUTES}"
        )))
    }
}

/// Tells every window that the list changed. Without details: they load it.
fn announce(state: &AppState) {
    state.events.publish(ORDERS_CHANGED, json!({}));
}

/// Makes one change and tells every window, unless there was nothing to
/// change.
async fn change(
    state: &AppState,
    change: impl FnOnce(&mut Connection, &Clock) -> Result<Saved, OrderError> + Send + 'static,
) -> Result<Saved, ApiError> {
    let clock = state.clock.clone();
    let saved = state.db.call(move |conn| Ok(change(conn, &clock))).await??;
    if saved.changed {
        announce(state);
    }
    Ok(saved)
}

/// `GET /api/orders`
pub async fn list(State(state): State<AppState>) -> Result<Json<OrderList>, ApiError> {
    let now = state.clock.moment();
    Ok(Json(state.db.call(move |conn| orders::list(conn, now)).await?))
}

/// `POST /api/orders`. Answers 200 instead of 201 when the order was already
/// saved by an earlier request with the same key.
pub async fn register(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    ApiJson(new): ApiJson<NewOrder>,
) -> Result<(StatusCode, Json<Order>), ApiError> {
    let saved = change(&state, move |conn, clock| orders::register(conn, clock, user.id, new)).await?;
    let status = if saved.changed { StatusCode::CREATED } else { StatusCode::OK };
    Ok((status, Json(saved.order)))
}

/// `PUT /api/orders/{id}`
pub async fn edit(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    ApiPath(id): ApiPath<i64>,
    ApiJson(edit): ApiJson<OrderEdit>,
) -> Result<Json<Order>, ApiError> {
    let saved = change(&state, move |conn, clock| orders::edit(conn, clock, user.id, id, edit)).await?;
    Ok(Json(saved.order))
}

/// `POST /api/orders/{id}/undo`
pub async fn undo(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    ApiPath(id): ApiPath<i64>,
) -> Result<Json<Order>, ApiError> {
    let saved = change(&state, move |conn, clock| orders::undo(conn, clock, user.id, id)).await?;
    Ok(Json(saved.order))
}

/// `PUT /api/orders/settings`
pub async fn save_settings(
    State(state): State<AppState>,
    ApiJson(body): ApiJson<Settings>,
) -> Result<StatusCode, ApiError> {
    state.db.call(move |conn| settings::set_duplicate_minutes(conn, body.duplicate_minutes)).await?;
    // The list has the setting, and which orders are in it depends on it.
    announce(&state);
    Ok(StatusCode::NO_CONTENT)
}
