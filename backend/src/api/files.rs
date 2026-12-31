//! What the routes that give a file have in common.

use axum::http::{StatusCode, header};
use axum::response::{IntoResponse, Response};
use serde::Serialize;

use super::error::ApiError;
use crate::saved_file::FileError;

/// A file that was written where the user chose.
#[derive(Debug, Serialize)]
pub struct SavedFile {
    /// Its name, which can have an ending that wasn't typed.
    pub file: String,
}

/// A file for whoever can't choose a place on this laptop.
#[derive(Debug)]
pub struct Download {
    pub content_type: &'static str,
    pub bytes: Vec<u8>,
}

impl IntoResponse for Download {
    fn into_response(self) -> Response {
        ([(header::CONTENT_TYPE, self.content_type)], self.bytes).into_response()
    }
}

/// The refusal of a route whose files fail with `code`.
pub fn not_saved(err: FileError, code: &'static str) -> ApiError {
    match err {
        FileError::InvalidPath => ApiError::BadRequest(err.to_string()),
        FileError::NotWritten(_) => failed(&err, code),
    }
}

/// A file that couldn't be made or written. Why goes to the log.
pub fn failed(err: &dyn std::error::Error, code: &'static str) -> ApiError {
    tracing::warn!(error = %err, code, "file not saved");
    ApiError::Rule { status: StatusCode::CONFLICT, code, message: err.to_string(), data: None }
}

/// For what takes long: making a file, or writing it on a slow drive.
pub async fn on_blocking_thread<T: Send + 'static>(work: impl FnOnce() -> T + Send + 'static) -> Result<T, ApiError> {
    tokio::task::spawn_blocking(work).await.map_err(|err| ApiError::Internal(err.to_string()))
}
