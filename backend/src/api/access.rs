//! `/api/access`, `/api/session` and `/api/manage`: who is using the app, who
//! may manage it, and the PIN settings. The rules are in [`crate::access`].

use axum::Json;
use axum::extract::State;
use axum::http::{HeaderMap, StatusCode};
use serde::{Deserialize, Serialize};
use serde_json::json;

use super::AppState;
use super::auth::{MANAGE_HEADER, SESSION_HEADER, access_token, manager_pin};
use super::error::{ApiError, ApiJson};
use crate::employees::{ACCESS_CHANGED, AccessData};
use crate::secrets::{Pin, RecoveryCode};

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SignIn {
    employee_id: i64,
    pin: Option<Pin>,
    /// Creates the employee's first PIN.
    new_pin: Option<Pin>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Session {
    token: String,
    employee_id: i64,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct OpenManage {
    pin: Option<Pin>,
}

#[derive(Serialize)]
pub struct ManageAccess {
    token: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Recover {
    code: RecoveryCode,
    employee_id: i64,
    new_pin: Pin,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Recovered {
    token: String,
    recovery_code: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PinSettings {
    require_pin: bool,
    /// `null` is never. Required, so forgetting it isn't read as "never".
    #[serde(deserialize_with = "Option::deserialize")]
    idle_lock_minutes: Option<u32>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PinFree {
    on: bool,
    hide_after_minutes: u32,
}

#[derive(Serialize)]
pub struct PinFreeSaved {
    access: AccessData,
    /// The new manager access, when the mode was turned off.
    #[serde(skip_serializing_if = "Option::is_none")]
    token: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NewCode {
    recovery_code: String,
}

/// Tells every window that the employees or the PIN settings changed. Without
/// details: they load them.
pub(super) fn announce(state: &AppState) {
    state.events.publish(ACCESS_CHANGED, json!({}));
}

/// `GET /api/access`
pub async fn data(State(state): State<AppState>) -> Result<Json<AccessData>, ApiError> {
    Ok(Json(state.access.data().await?))
}

/// `POST /api/session`
pub async fn sign_in(
    State(state): State<AppState>,
    ApiJson(body): ApiJson<SignIn>,
) -> Result<Json<Session>, ApiError> {
    let signed_in = state.access.sign_in(body.employee_id, body.pin, body.new_pin).await?;
    if signed_in.pin_created {
        announce(&state);
    }
    Ok(Json(Session { token: signed_in.token, employee_id: body.employee_id }))
}

/// `DELETE /api/session`
pub async fn sign_out(State(state): State<AppState>, headers: HeaderMap) -> StatusCode {
    if let Some(token) = access_token(&headers, &SESSION_HEADER) {
        state.access.sign_out(token);
    }
    StatusCode::NO_CONTENT
}

/// `POST /api/manage`
pub async fn open_manage(
    State(state): State<AppState>,
    ApiJson(body): ApiJson<OpenManage>,
) -> Result<Json<ManageAccess>, ApiError> {
    Ok(Json(ManageAccess { token: state.access.open_manage(body.pin).await? }))
}

/// `DELETE /api/manage`
pub async fn close_manage(State(state): State<AppState>, headers: HeaderMap) -> StatusCode {
    if let Some(token) = access_token(&headers, &MANAGE_HEADER) {
        state.access.close_manage(token);
    }
    StatusCode::NO_CONTENT
}

/// `POST /api/manage/recover`
pub async fn recover(
    State(state): State<AppState>,
    ApiJson(body): ApiJson<Recover>,
) -> Result<Json<Recovered>, ApiError> {
    let recovered = state.access.recover(body.code, body.employee_id, body.new_pin).await?;
    announce(&state);
    Ok(Json(Recovered { token: recovered.token, recovery_code: recovered.recovery_code.grouped() }))
}

/// `PUT /api/access/settings`
pub async fn save_settings(
    State(state): State<AppState>,
    ApiJson(body): ApiJson<PinSettings>,
) -> Result<Json<AccessData>, ApiError> {
    let data = state.access.save_settings(body.require_pin, body.idle_lock_minutes).await?;
    announce(&state);
    Ok(Json(data))
}

/// `PUT /api/access/pin-free`
pub async fn save_pin_free(
    State(state): State<AppState>,
    headers: HeaderMap,
    ApiJson(body): ApiJson<PinFree>,
) -> Result<Json<PinFreeSaved>, ApiError> {
    let saved =
        state.access.save_pin_free(body.on, body.hide_after_minutes, manager_pin(&headers)?).await?;
    announce(&state);
    Ok(Json(PinFreeSaved { access: saved.data, token: saved.token }))
}

/// `POST /api/access/recovery-code`
pub async fn new_recovery_code(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<NewCode>, ApiError> {
    state.access.approve(manager_pin(&headers)?).await?;
    let code = state.access.new_recovery_code().await?;
    Ok(Json(NewCode { recovery_code: code.grouped() }))
}
