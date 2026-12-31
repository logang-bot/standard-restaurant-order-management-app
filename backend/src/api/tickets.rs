//! The ticket of an order, as lines or as a PDF, and the numbers of a day. What
//! a ticket says is in [`crate::tickets`].

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;
use chrono::NaiveDate;
use serde::Deserialize;

use super::AppState;
use super::auth::CurrentUser;
use super::error::{ApiError, ApiJson, ApiPath, ApiQuery};
use super::files::{Download, SavedFile, not_saved, on_blocking_thread};
use crate::orders::{self, PdfSaved};
use crate::saved_file;
use crate::tickets::control::{self, Day};
use crate::tickets::{self, Document, pdf};

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Place {
    /// Where the user chose to save it.
    path: String,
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
) -> Result<Download, ApiError> {
    let bytes = pdf::render(&read(&state, order).await?);
    record(&state, PdfSaved { order, employee: user.id }).await?;
    Ok(Download { content_type: "application/pdf", bytes })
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
    let written = on_blocking_thread(move || saved_file::save(&path, ".pdf", &pdf::render(&document))).await?;
    written.map_err(|err| not_saved(err, "ticket_pdf_failed"))
}

async fn record(state: &AppState, saved: PdfSaved) -> Result<(), ApiError> {
    let clock = state.clock.clone();
    Ok(state.db.call(move |conn| Ok(orders::record_pdf(conn, &clock, saved))).await??)
}
