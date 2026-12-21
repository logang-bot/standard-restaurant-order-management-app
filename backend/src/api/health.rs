use axum::Json;
use axum::extract::State;
use serde::Serialize;

use super::AppState;
use super::error::ApiError;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Health {
    pub status: &'static str,
    pub app_version: &'static str,
    pub schema_version: u32,
}

/// `GET /api/health`
pub async fn health(State(state): State<AppState>) -> Result<Json<Health>, ApiError> {
    Ok(Json(Health {
        status: "ok",
        app_version: crate::APP_VERSION,
        schema_version: state.db.schema_version().await?,
    }))
}
