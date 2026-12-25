//! The uniform API error body: `{"error": {"code", "message"}}`.
//!
//! `code` is stable and machine-readable; the UI picks the Spanish text shown
//! to users from it. `message` is English and meant for logs only.

use axum::Json;
use axum::extract::rejection::JsonRejection;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use serde_json::json;

use crate::backup::BackupError;
use crate::db::DbError;

/// Every error code the API can return. Later changes add codes; existing
/// codes never change meaning.
pub const ERROR_CODES: &[&str] = &[
    "unauthorized",
    "forbidden_origin",
    "not_found",
    "bad_request",
    "internal",
    "backup_folder_invalid",
    "backup_folder_unavailable",
    "backup_in_progress",
    "backup_failed",
    "backup_not_found",
    "backup_invalid",
    "backup_too_new",
    "restore_failed",
];

#[derive(Debug)]
pub enum ApiError {
    Unauthorized,
    ForbiddenOrigin,
    NotFound,
    BadRequest(String),
    /// An unexpected failure. The detail goes to the log, never to the client.
    Internal(String),
    /// A backup or restore failure. Its detail goes to the log.
    Backup(BackupError),
}

impl ApiError {
    pub fn status(&self) -> StatusCode {
        match self {
            Self::Unauthorized => StatusCode::UNAUTHORIZED,
            Self::ForbiddenOrigin => StatusCode::FORBIDDEN,
            Self::NotFound => StatusCode::NOT_FOUND,
            Self::BadRequest(_) => StatusCode::BAD_REQUEST,
            Self::Internal(_) => StatusCode::INTERNAL_SERVER_ERROR,
            Self::Backup(err) => match err {
                BackupError::FolderInvalid(_) => StatusCode::BAD_REQUEST,
                BackupError::FolderUnavailable | BackupError::InProgress => StatusCode::CONFLICT,
                BackupError::NotFound => StatusCode::NOT_FOUND,
                BackupError::Invalid(_) | BackupError::TooNew { .. } => {
                    StatusCode::UNPROCESSABLE_ENTITY
                }
                BackupError::Failed(_) | BackupError::RestoreFailed(_) | BackupError::Db(_) => {
                    StatusCode::INTERNAL_SERVER_ERROR
                }
            },
        }
    }

    pub fn code(&self) -> &'static str {
        match self {
            Self::Unauthorized => "unauthorized",
            Self::ForbiddenOrigin => "forbidden_origin",
            Self::NotFound => "not_found",
            Self::BadRequest(_) => "bad_request",
            Self::Internal(_) => "internal",
            Self::Backup(err) => err.code(),
        }
    }

    fn message(&self) -> String {
        match self {
            Self::Unauthorized => "missing or invalid access token".into(),
            Self::ForbiddenOrigin => "origin not allowed".into(),
            Self::NotFound => "no such endpoint".into(),
            Self::BadRequest(detail) => detail.clone(),
            Self::Internal(_) => "internal error".into(),
            Self::Backup(_) => "backup operation refused or failed; see the log".into(),
        }
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        if let Self::Internal(detail) = &self {
            tracing::error!(detail = %detail, "internal error while handling a request");
        }
        if let Self::Backup(err) = &self {
            tracing::warn!(code = err.code(), error = %err, "backup request not completed");
        }
        let body = json!({ "error": { "code": self.code(), "message": self.message() } });
        (self.status(), Json(body)).into_response()
    }
}

impl From<JsonRejection> for ApiError {
    fn from(rejection: JsonRejection) -> Self {
        Self::BadRequest(rejection.body_text())
    }
}

impl From<DbError> for ApiError {
    fn from(err: DbError) -> Self {
        Self::Internal(err.to_string())
    }
}

impl From<BackupError> for ApiError {
    fn from(err: BackupError) -> Self {
        Self::Backup(err)
    }
}

/// JSON body extractor whose rejections use the uniform error format. Use it
/// instead of `axum::Json` in handlers that read a request body.
#[derive(Debug, axum::extract::FromRequest)]
#[from_request(via(axum::Json), rejection(ApiError))]
pub struct ApiJson<T>(pub T);

/// Router fallback for paths the API does not define.
pub async fn not_found() -> ApiError {
    ApiError::NotFound
}
