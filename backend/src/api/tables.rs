//! `/api/tables`: the restaurant's tables. The rules are in
//! [`crate::dining_tables`].

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;
use rusqlite::Connection;
use serde_json::{Value, json};

use super::error::{ApiError, ApiJson, ApiPath};
use super::{AppState, Place};
use crate::business_day::Moment;
use crate::db::change::write;
use crate::dining_tables::{self, NewTable, TABLES_CHANGED, TableChanges, TableError, TableUpdate};

impl From<TableError> for ApiError {
    fn from(err: TableError) -> Self {
        let message = err.to_string();
        let mut data = None;
        let (status, code) = match err {
            TableError::Invalid(_) => return Self::BadRequest(message),
            TableError::Db(_) => return Self::Internal(message),
            TableError::NameTaken => (StatusCode::CONFLICT, "table_name_taken"),
            TableError::HasReservations { day } => {
                data = Some(json!({ "day": day }));
                (StatusCode::CONFLICT, "table_has_reservations")
            }
            TableError::NotFound => (StatusCode::NOT_FOUND, "table_not_found"),
        };
        Self::Rule { status, code, message, data }
    }
}

/// `GET /api/tables`
pub async fn list(State(state): State<AppState>) -> Result<Json<Value>, ApiError> {
    let tables = state.db.call(|conn| dining_tables::list(conn)).await?;
    Ok(Json(json!({ "tables": tables })))
}

/// `POST /api/tables`
pub async fn create(
    State(state): State<AppState>,
    ApiJson(new): ApiJson<NewTable>,
) -> Result<(StatusCode, Json<Value>), ApiError> {
    let created = change(&state, |tx, _| dining_tables::create(tx, new)).await?;
    Ok((StatusCode::CREATED, created))
}

/// `PATCH /api/tables/{id}`
pub async fn update(
    State(state): State<AppState>,
    ApiPath(id): ApiPath<i64>,
    ApiJson(changes): ApiJson<TableChanges>,
) -> Result<Json<Value>, ApiError> {
    change(&state, move |tx, now| dining_tables::update(tx, TableUpdate { id, changes, today: now.today })).await
}

/// `POST /api/tables/{id}/move`
pub async fn place(
    State(state): State<AppState>,
    ApiPath(id): ApiPath<i64>,
    ApiJson(to): ApiJson<Place>,
) -> Result<Json<Value>, ApiError> {
    change(&state, move |tx, _| dining_tables::place(tx, id, to.before_id)).await
}

/// Saves one change, then tells every window. Answers with the table's ID.
async fn change(
    state: &AppState,
    change: impl FnOnce(&Connection, Moment) -> Result<i64, TableError> + Send + 'static,
) -> Result<Json<Value>, ApiError> {
    let clock = state.clock.clone();
    let id = state.db.call(move |conn| Ok(write(conn, &clock, change))).await??;
    state.events.publish(TABLES_CHANGED, json!({}));
    Ok(Json(json!({ "id": id })))
}
