//! `/api/employees`: creating and changing employees. Reading them is part of
//! `/api/access`. The rules are in [`crate::employees`].

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;
use serde::{Deserialize, Deserializer, Serialize};

use super::AppState;
use super::access::announce;
use super::error::{ApiError, ApiJson, ApiPath};
use crate::employees::{AccessData, Role};
use crate::secrets::Pin;

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct New {
    name: String,
    role: Role,
    pin: Option<Pin>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Changes {
    name: Option<String>,
    role: Option<Role>,
    active: Option<bool>,
    /// `null` removes the PIN; leaving it out doesn't touch it.
    #[serde(default, deserialize_with = "present")]
    pin: Option<Option<Pin>>,
}

fn present<'de, D: Deserializer<'de>>(input: D) -> Result<Option<Option<Pin>>, D::Error> {
    Option::deserialize(input).map(Some)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Changed {
    /// The employee that was created or changed.
    id: i64,
    access: AccessData,
    /// Shown once, after the first manager is created.
    #[serde(skip_serializing_if = "Option::is_none")]
    recovery_code: Option<String>,
}

/// `POST /api/employees`
pub async fn create(
    State(state): State<AppState>,
    ApiJson(new): ApiJson<New>,
) -> Result<(StatusCode, Json<Changed>), ApiError> {
    let created = state.access.create_employee(new.name, new.role, new.pin).await?;
    announce(&state);
    let recovery_code = created.recovery_code.map(|code| code.grouped());
    Ok((StatusCode::CREATED, Json(Changed { id: created.id, access: created.data, recovery_code })))
}

/// `PATCH /api/employees/{id}`
pub async fn update(
    State(state): State<AppState>,
    ApiPath(id): ApiPath<i64>,
    ApiJson(changes): ApiJson<Changes>,
) -> Result<Json<Changed>, ApiError> {
    let Changes { name, role, active, pin } = changes;
    let access = state.access.update_employee(id, name, role, active, pin).await?;
    announce(&state);
    Ok(Json(Changed { id, access, recovery_code: None }))
}
