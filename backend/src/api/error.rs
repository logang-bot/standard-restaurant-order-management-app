//! The uniform API error body: `{"error": {"code", "message"}}`.
//!
//! `code` is stable and machine-readable; the UI picks the Spanish text shown
//! to users from it. `message` is English and meant for logs only.

use axum::Json;
use axum::extract::rejection::JsonRejection;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use serde_json::json;

use crate::db::DbError;

/// Every error code the API can return. Later changes add codes; existing
/// codes never change meaning.
pub const ERROR_CODES: &[&str] = &[
    "unauthorized",
    "forbidden_origin",
    "not_found",
    "bad_request",
    "internal",
];

#[derive(Debug)]
pub enum ApiError {
    Unauthorized,
    ForbiddenOrigin,
    NotFound,
    BadRequest(String),
    /// An unexpected failure. The detail goes to the log, never to the client.
    Internal(String),
}

impl ApiError {
    pub fn status(&self) -> StatusCode {
        match self {
            Self::Unauthorized => StatusCode::UNAUTHORIZED,
            Self::ForbiddenOrigin => StatusCode::FORBIDDEN,
            Self::NotFound => StatusCode::NOT_FOUND,
            Self::BadRequest(_) => StatusCode::BAD_REQUEST,
            Self::Internal(_) => StatusCode::INTERNAL_SERVER_ERROR,
        }
    }

    pub fn code(&self) -> &'static str {
        match self {
            Self::Unauthorized => "unauthorized",
            Self::ForbiddenOrigin => "forbidden_origin",
            Self::NotFound => "not_found",
            Self::BadRequest(_) => "bad_request",
            Self::Internal(_) => "internal",
        }
    }

    fn message(&self) -> String {
        match self {
            Self::Unauthorized => "missing or invalid access token".into(),
            Self::ForbiddenOrigin => "origin not allowed".into(),
            Self::NotFound => "no such endpoint".into(),
            Self::BadRequest(detail) => detail.clone(),
            Self::Internal(_) => "internal error".into(),
        }
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        if let Self::Internal(detail) = &self {
            tracing::error!(detail = %detail, "internal error while handling a request");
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

/// JSON body extractor whose rejections use the uniform error format. Use it
/// instead of `axum::Json` in handlers that read a request body.
#[derive(Debug, axum::extract::FromRequest)]
#[from_request(via(axum::Json), rejection(ApiError))]
pub struct ApiJson<T>(pub T);

/// Router fallback for paths the API does not define.
pub async fn not_found() -> ApiError {
    ApiError::NotFound
}
