//! `/api/menu`: the menu and every change to it. The rules are in
//! [`crate::menu`]. Each change answers with the whole menu, so the caller
//! can show the result without a second request.

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;
use chrono::NaiveDate;
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use serde_json::json;

use super::AppState;
use super::auth::CurrentUser;
use super::error::{ApiError, ApiJson, ApiPath};
use crate::menu::{
    self, CategoryChanges, ItemChanges, MENU_CHANGED, Menu, MenuError, NewCategory, NewItem,
};

#[derive(Debug, Serialize)]
pub struct Changed {
    /// The category or item that was created or changed.
    id: i64,
    menu: Menu,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Move {
    /// `null` moves it last. Required, so forgetting it isn't read as "last".
    #[serde(deserialize_with = "Option::deserialize")]
    before_id: Option<i64>,
}

/// Nothing else: this route needs no manager access.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SoldOut {
    sold_out: bool,
}

/// Saves one change, then tells every window.
async fn change(
    state: &AppState,
    change: impl FnOnce(&Connection, NaiveDate) -> Result<i64, MenuError> + Send + 'static,
) -> Result<Json<Changed>, ApiError> {
    let today = state.clock.today();
    let (id, menu) = state
        .db
        .call(move |conn| Ok(menu::write(conn, today, |tx| change(tx, today))))
        .await??;
    state.events.publish(MENU_CHANGED, json!({}));
    Ok(Json(Changed { id, menu }))
}

/// `GET /api/menu`
pub async fn menu(State(state): State<AppState>) -> Result<Json<Menu>, ApiError> {
    let today = state.clock.today();
    Ok(Json(state.db.call(move |conn| menu::load(conn, today)).await?))
}

/// `POST /api/menu/categories`
pub async fn create_category(
    State(state): State<AppState>,
    ApiJson(new): ApiJson<NewCategory>,
) -> Result<(StatusCode, Json<Changed>), ApiError> {
    let changed = change(&state, |tx, _| menu::create_category(tx, new)).await?;
    Ok((StatusCode::CREATED, changed))
}

/// `PATCH /api/menu/categories/{id}`
pub async fn update_category(
    State(state): State<AppState>,
    ApiPath(id): ApiPath<i64>,
    ApiJson(changes): ApiJson<CategoryChanges>,
) -> Result<Json<Changed>, ApiError> {
    change(&state, move |tx, _| menu::update_category(tx, id, changes)).await
}

/// `POST /api/menu/categories/{id}/move`
pub async fn move_category(
    State(state): State<AppState>,
    ApiPath(id): ApiPath<i64>,
    ApiJson(to): ApiJson<Move>,
) -> Result<Json<Changed>, ApiError> {
    change(&state, move |tx, _| menu::move_category(tx, id, to.before_id)).await
}

/// `POST /api/menu/items`
pub async fn create_item(
    State(state): State<AppState>,
    ApiJson(new): ApiJson<NewItem>,
) -> Result<(StatusCode, Json<Changed>), ApiError> {
    let changed = change(&state, |tx, today| menu::create_item(tx, new, today)).await?;
    Ok((StatusCode::CREATED, changed))
}

/// `PATCH /api/menu/items/{id}`
pub async fn update_item(
    State(state): State<AppState>,
    ApiPath(id): ApiPath<i64>,
    ApiJson(changes): ApiJson<ItemChanges>,
) -> Result<Json<Changed>, ApiError> {
    change(&state, move |tx, today| menu::update_item(tx, id, changes, today)).await
}

/// `PUT /api/menu/items/{id}/sold-out`: the one change that anyone who is
/// working can make, from the order view.
pub async fn set_sold_out(
    State(state): State<AppState>,
    CurrentUser(_): CurrentUser,
    ApiPath(id): ApiPath<i64>,
    ApiJson(SoldOut { sold_out }): ApiJson<SoldOut>,
) -> Result<Json<Changed>, ApiError> {
    let changes = ItemChanges { sold_out: Some(sold_out), ..Default::default() };
    change(&state, move |tx, today| menu::update_item(tx, id, changes, today)).await
}

/// `POST /api/menu/items/{id}/move`
pub async fn move_item(
    State(state): State<AppState>,
    ApiPath(id): ApiPath<i64>,
    ApiJson(to): ApiJson<Move>,
) -> Result<Json<Changed>, ApiError> {
    change(&state, move |tx, _| menu::move_item(tx, id, to.before_id)).await
}
