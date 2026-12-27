//! `/api/orders`: the orders of today and every change to one. The rules are
//! in [`crate::orders`].

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;
use rusqlite::Connection;
use serde::Deserialize;
use serde::de::Error;
use serde_json::json;

use super::auth::CurrentUser;
use super::error::{ApiError, ApiJson, ApiPath, ApiQuery};
use super::{AppState, present};
use crate::business_day::Clock;
use crate::orders::{
    self, Found, NewOrder, ORDERS_CHANGED, Order, OrderEdit, OrderError, OrderList, Saved, Status,
};
use crate::settings::{self, MAX_DUPLICATE_MINUTES, MIN_DUPLICATE_MINUTES, QueueOrder};

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Move {
    /// The status the order should have.
    to: Status,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct UndoMove {
    /// The status that the move led to.
    from: Status,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Cancellation {
    reason: String,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Search {
    text: String,
}

/// Each section of *Ajustes* sends its own.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Settings {
    #[serde(default, deserialize_with = "duplicate_minutes")]
    duplicate_minutes: Option<u32>,
    #[serde(default, deserialize_with = "present")]
    queue_order: Option<QueueOrder>,
}

fn duplicate_minutes<'de, D: serde::Deserializer<'de>>(input: D) -> Result<Option<u32>, D::Error> {
    let minutes = u32::deserialize(input)?;
    if (MIN_DUPLICATE_MINUTES..=MAX_DUPLICATE_MINUTES).contains(&minutes) {
        Ok(Some(minutes))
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

/// `GET /api/orders/{id}`, of any day.
pub async fn one(State(state): State<AppState>, ApiPath(id): ApiPath<i64>) -> Result<Json<Order>, ApiError> {
    Ok(Json(state.db.call(move |conn| Ok(orders::find(conn, id))).await??))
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

/// `POST /api/orders/{id}/status`
pub async fn move_to(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    ApiPath(id): ApiPath<i64>,
    ApiJson(Move { to }): ApiJson<Move>,
) -> Result<Json<Order>, ApiError> {
    let saved = change(&state, move |conn, clock| orders::move_to(conn, clock, user.id, id, to)).await?;
    Ok(Json(saved.order))
}

/// `POST /api/orders/{id}/status/undo`
pub async fn undo_move(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    ApiPath(id): ApiPath<i64>,
    ApiJson(UndoMove { from }): ApiJson<UndoMove>,
) -> Result<Json<Order>, ApiError> {
    let saved = change(&state, move |conn, clock| orders::undo_move(conn, clock, user.id, id, from)).await?;
    Ok(Json(saved.order))
}

/// `POST /api/orders/{id}/cancel`
pub async fn cancel(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    ApiPath(id): ApiPath<i64>,
    ApiJson(Cancellation { reason }): ApiJson<Cancellation>,
) -> Result<Json<Order>, ApiError> {
    let saved = change(&state, move |conn, clock| orders::cancel(conn, clock, user.id, id, &reason)).await?;
    Ok(Json(saved.order))
}

/// `GET /api/orders/search?text=`
pub async fn search(
    State(state): State<AppState>,
    ApiQuery(Search { text }): ApiQuery<Search>,
) -> Result<Json<Found>, ApiError> {
    let now = state.clock.moment();
    Ok(Json(state.db.call(move |conn| Ok(orders::search(conn, now, &text))).await??))
}

/// `PUT /api/orders/settings`
pub async fn save_settings(
    State(state): State<AppState>,
    ApiJson(Settings { duplicate_minutes, queue_order }): ApiJson<Settings>,
) -> Result<StatusCode, ApiError> {
    if duplicate_minutes.is_none() && queue_order.is_none() {
        return Err(ApiError::BadRequest("duplicateMinutes or queueOrder is required".into()));
    }
    state
        .db
        .call(move |conn| {
            let tx = conn.transaction()?;
            if let Some(minutes) = duplicate_minutes {
                settings::set_duplicate_minutes(&tx, minutes)?;
            }
            if let Some(order) = queue_order {
                settings::set_queue_order(&tx, order)?;
            }
            tx.commit()
        })
        .await?;
    // The list has the settings, and which orders are in it depends on one.
    announce(&state);
    Ok(StatusCode::NO_CONTENT)
}
