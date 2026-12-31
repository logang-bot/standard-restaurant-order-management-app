//! `/api/sales/export`: the sales of some days as an Excel file. What it says is
//! in [`crate::sales::export`].

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;
use chrono::NaiveDate;
use serde::Deserialize;

use super::AppState;
use super::auth::SalesReader;
use super::error::{ApiError, ApiJson};
use super::files::{Download, SavedFile, failed, not_saved, on_blocking_thread};
use crate::employees::Employee;
use crate::sales::export::{self, Contents, workbook};
use crate::sales::period::{Asked, Period};
use crate::saved_file;

const FAILED: &str = "sales_export_failed";
const EXCEL: &str = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/// Days and never the name of a period: at four in the morning it would mean
/// others than the ones in view.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Days {
    from: NaiveDate,
    to: NaiveDate,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct DaysAndPlace {
    from: NaiveDate,
    to: NaiveDate,
    /// Where the user chose to save it.
    path: String,
}

/// `POST /api/sales/export`. The database isn't locked while the file is made
/// and written.
pub async fn save(
    State(state): State<AppState>,
    SalesReader(manager): SalesReader,
    ApiJson(DaysAndPlace { from, to, path }): ApiJson<DaysAndPlace>,
) -> Result<(StatusCode, Json<SavedFile>), ApiError> {
    let contents = read(&state, Days { from, to }).await?;
    let period = contents.report.period;
    let file = on_blocking_thread(move || write(&path, &contents)).await??;
    log_export(manager.as_ref(), period);
    Ok((StatusCode::CREATED, Json(SavedFile { file })))
}

/// `POST /api/sales/export/download`. The same file, for whoever can't choose a
/// place on this laptop.
pub async fn download(
    State(state): State<AppState>,
    SalesReader(manager): SalesReader,
    ApiJson(days): ApiJson<Days>,
) -> Result<Download, ApiError> {
    let contents = read(&state, days).await?;
    let period = contents.report.period;
    let bytes = on_blocking_thread(move || made_of(&contents)).await??;
    log_export(manager.as_ref(), period);
    Ok(Download { content_type: EXCEL, bytes })
}

async fn read(state: &AppState, Days { from, to }: Days) -> Result<Contents, ApiError> {
    let now = state.clock.moment();
    let period = Asked { period: None, from: Some(from), to: Some(to) }.resolve(now.today)?;
    Ok(state.db.call(move |conn| export::read(conn, now, period)).await?)
}

fn write(path: &str, contents: &Contents) -> Result<String, ApiError> {
    saved_file::save(path, ".xlsx", &made_of(contents)?).map_err(|err| not_saved(err, FAILED))
}

fn made_of(contents: &Contents) -> Result<Vec<u8>, ApiError> {
    workbook::render(contents).map_err(|err| failed(&err, FAILED))
}

/// Whose PIN opened the sales, and the days. Never where the file is: a folder
/// can have anyone's name.
fn log_export(manager: Option<&Employee>, Period { from, to }: Period) {
    let (name, manager_id) = manager.map_or(("nobody", None), |manager| (&manager.name, Some(manager.id)));
    tracing::info!(manager = %name, manager_id, %from, %to, "sales exported");
}
