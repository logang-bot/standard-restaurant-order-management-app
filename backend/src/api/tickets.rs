//! The ticket of an order, as lines or as a PDF, and the numbers of a day. What
//! a ticket says is in [`crate::tickets`].

use axum::Json;
use axum::extract::State;
use axum::http::{HeaderName, StatusCode, header};
use chrono::NaiveDate;
use serde::{Deserialize, Serialize};

use super::AppState;
use super::auth::CurrentUser;
use super::error::{ApiError, ApiJson, ApiPath, ApiQuery};
use crate::orders::{self, PdfSaved};
use crate::tickets::control::{self, Day};
use crate::tickets::{self, Document, file, pdf};

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Place {
    /// Where the user chose to save it.
    path: String,
}

#[derive(Debug, Serialize)]
pub struct SavedFile {
    /// Its name, which can have an ending that wasn't typed.
    file: String,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Chosen {
    day: Option<NaiveDate>,
}

/// `GET /api/orders/{id}/ticket`, of any day.
pub async fn ticket(State(state): State<AppState>, ApiPath(id): ApiPath<i64>) -> Result<Json<Document>, ApiError> {
    Ok(Json(read(&state, id).await?))
}

/// `POST /api/orders/{id}/ticket/pdf`. The database isn't locked while the file
/// is written: a USB stick can be slow.
pub async fn save_pdf(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    ApiPath(order): ApiPath<i64>,
    ApiJson(Place { path }): ApiJson<Place>,
) -> Result<(StatusCode, Json<SavedFile>), ApiError> {
    let document = read(&state, order).await?;
    let file = write(path, document).await?;
    record(&state, PdfSaved { order, employee: user.id }).await?;
    Ok((StatusCode::CREATED, Json(SavedFile { file })))
}

/// `POST /api/orders/{id}/ticket/pdf/download`. The same file, for whoever can't
/// choose a place on this laptop.
pub async fn download_pdf(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    ApiPath(order): ApiPath<i64>,
) -> Result<([(HeaderName, &'static str); 1], Vec<u8>), ApiError> {
    let file = pdf::render(&read(&state, order).await?);
    record(&state, PdfSaved { order, employee: user.id }).await?;
    Ok(([(header::CONTENT_TYPE, "application/pdf")], file))
}

/// `GET /api/tickets?day=`. Without a day, the current one.
pub async fn day(
    State(state): State<AppState>,
    ApiQuery(Chosen { day }): ApiQuery<Chosen>,
) -> Result<Json<Day>, ApiError> {
    let today = state.clock.today();
    Ok(Json(state.db.call(move |conn| control::day(conn, today, day)).await?))
}

async fn read(state: &AppState, order: i64) -> Result<Document, ApiError> {
    Ok(state.db.call(move |conn| Ok(tickets::of_order(conn, order))).await??)
}

async fn write(path: String, document: Document) -> Result<String, ApiError> {
    let written = tokio::task::spawn_blocking(move || file::save(&path, &pdf::render(&document)));
    Ok(written.await.map_err(|err| ApiError::Internal(err.to_string()))??)
}

async fn record(state: &AppState, saved: PdfSaved) -> Result<(), ApiError> {
    let clock = state.clock.clone();
    Ok(state.db.call(move |conn| Ok(orders::record_pdf(conn, &clock, saved))).await??)
}
