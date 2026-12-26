//! `/api/backups`: settings, status, backing up on demand and restoring.

use std::path::PathBuf;

use axum::Json;
use axum::extract::{Path, State};
use axum::http::{HeaderMap, StatusCode};
use serde::{Deserialize, Deserializer, Serialize};

use super::AppState;
use super::auth::{MANAGE_HEADER, SESSION_HEADER, access_token, manager_pin};
use super::error::{ApiError, ApiJson};
use crate::backup::list::BackupInfo;
use crate::backup::status::Status;
use crate::settings::{MAX_KEEP_DAYS, MIN_KEEP_DAYS};

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupSettings {
    folder: PathBuf,
    /// Left out, the days stay as they are. `null` is refused.
    #[serde(default, deserialize_with = "present")]
    keep_days: Option<u32>,
}

fn present<'de, D: Deserializer<'de>>(input: D) -> Result<Option<u32>, D::Error> {
    u32::deserialize(input).map(Some)
}

#[derive(Debug, Serialize)]
pub struct TakenBackup {
    backup: BackupInfo,
    status: Status,
}

/// `GET /api/backups`
pub async fn status(State(state): State<AppState>) -> Result<Json<Status>, ApiError> {
    Ok(Json(state.backups.status().await?))
}

/// `PUT /api/backups/settings`
pub async fn save_settings(
    State(state): State<AppState>,
    headers: HeaderMap,
    ApiJson(body): ApiJson<BackupSettings>,
) -> Result<Json<Status>, ApiError> {
    state.access.approve(manager_pin(&headers)?).await?;
    let range = MIN_KEEP_DAYS..=MAX_KEEP_DAYS;
    if body.keep_days.is_some_and(|days| !range.contains(&days)) {
        return Err(ApiError::BadRequest(format!(
            "keepDays must be from {MIN_KEEP_DAYS} to {MAX_KEEP_DAYS}"
        )));
    }
    Ok(Json(state.backups.save_settings(body.folder, body.keep_days).await?))
}

/// `POST /api/backups`
pub async fn take(
    State(state): State<AppState>,
) -> Result<(StatusCode, Json<TakenBackup>), ApiError> {
    let backup = state.backups.take_backup().await?;
    let status = state.backups.status().await?;
    Ok((StatusCode::CREATED, Json(TakenBackup { backup, status })))
}

/// `POST /api/backups/{name}/restore`. The app restarts right after the
/// response.
pub async fn restore(
    State(state): State<AppState>,
    Path(name): Path<String>,
    headers: HeaderMap,
) -> Result<(StatusCode, Json<serde_json::Value>), ApiError> {
    state.access.approve(manager_pin(&headers)?).await?;
    state.backups.restore(&name).await?;
    Ok((StatusCode::ACCEPTED, Json(serde_json::json!({}))))
}

/// `POST /api/backups/restore-notice/dismiss`. For managers, and for anyone
/// while there is none or in the PIN-free mode.
pub async fn dismiss_notice(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Status>, ApiError> {
    let session = access_token(&headers, &SESSION_HEADER);
    let manage = access_token(&headers, &MANAGE_HEADER);
    let by = state.access.require_notice_reader(session, manage).await?;
    Ok(Json(state.backups.dismiss_notice(by).await?))
}
