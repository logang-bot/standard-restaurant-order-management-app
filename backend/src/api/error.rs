//! The uniform API error body: `{"error": {"code", "message"}}`.
//!
//! `code` is stable and machine-readable; the UI picks the Spanish text shown
//! to users from it. `message` is English and meant for logs only. A few codes
//! also have `data`, what the UI needs to offer a way out.

use axum::Json;
use axum::extract::rejection::{JsonRejection, PathRejection, QueryRejection};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use serde_json::json;

use crate::access::AccessError;
use crate::backup::BackupError;
use crate::db::DbError;
use crate::employees::EmployeeError;
use crate::menu::MenuError;
use crate::orders::OrderError;
use crate::tickets::file::FileError;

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
    "category_name_taken",
    "item_name_taken",
    "category_has_visible_items",
    "category_hidden",
    "menu_entry_not_found",
    "manage_locked",
    "pin_required",
    "pin_wrong",
    "pin_locked",
    "recovery_code_wrong",
    "employee_name_taken",
    "last_manager",
    "first_manager_needed",
    "manager_needs_pin",
    "employee_not_found",
    "session_required",
    "order_duplicate",
    "order_key_used",
    "order_item_unavailable",
    "order_total_changed",
    "order_not_editable",
    "order_changed",
    "order_status_changed",
    "order_undo_expired",
    "order_not_found",
    "ticket_pdf_failed",
    "table_name_taken",
    "table_has_reservations",
    "table_not_found",
    "reservation_table_unavailable",
    "reservation_outside_hours",
    "hours_leave_reservations_out",
    "reservation_key_used",
    "reservation_not_editable",
    "reservation_changed",
    "reservation_status_changed",
    "reservation_undo_expired",
    "reservation_not_found",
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
    /// A request that breaks one of the rules for the menu, the employees,
    /// access or the orders, or a file that can't be written.
    Rule {
        status: StatusCode,
        code: &'static str,
        message: String,
        /// Left out of the body when there is none.
        data: Option<serde_json::Value>,
    },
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
            Self::Rule { status, .. } => *status,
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
            Self::Rule { code, .. } => code,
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
            Self::Rule { message, .. } => message.clone(),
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
        let status = self.status();
        let mut body = json!({ "error": { "code": self.code(), "message": self.message() } });
        if let Self::Rule { data: Some(data), .. } = self {
            body["error"]["data"] = data;
        }
        (status, Json(body)).into_response()
    }
}

impl From<JsonRejection> for ApiError {
    fn from(rejection: JsonRejection) -> Self {
        Self::BadRequest(rejection.body_text())
    }
}

impl From<PathRejection> for ApiError {
    fn from(rejection: PathRejection) -> Self {
        Self::BadRequest(rejection.body_text())
    }
}

impl From<QueryRejection> for ApiError {
    fn from(rejection: QueryRejection) -> Self {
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

impl From<MenuError> for ApiError {
    fn from(err: MenuError) -> Self {
        let message = err.to_string();
        let (status, code) = match err {
            MenuError::Invalid(_) => return Self::BadRequest(message),
            MenuError::Db(_) => return Self::Internal(message),
            MenuError::CategoryNameTaken => (StatusCode::CONFLICT, "category_name_taken"),
            MenuError::ItemNameTaken => (StatusCode::CONFLICT, "item_name_taken"),
            MenuError::CategoryHasVisibleItems => (StatusCode::CONFLICT, "category_has_visible_items"),
            MenuError::CategoryHidden => (StatusCode::CONFLICT, "category_hidden"),
            MenuError::NotFound => (StatusCode::NOT_FOUND, "menu_entry_not_found"),
        };
        Self::Rule { status, code, message, data: None }
    }
}

impl From<EmployeeError> for ApiError {
    fn from(err: EmployeeError) -> Self {
        let message = err.to_string();
        let (status, code) = match err {
            EmployeeError::Invalid(_) => return Self::BadRequest(message),
            EmployeeError::Db(_) => return Self::Internal(message),
            EmployeeError::NameTaken => (StatusCode::CONFLICT, "employee_name_taken"),
            EmployeeError::LastManager => (StatusCode::CONFLICT, "last_manager"),
            EmployeeError::FirstManagerNeeded => (StatusCode::CONFLICT, "first_manager_needed"),
            EmployeeError::ManagerNeedsPin => (StatusCode::CONFLICT, "manager_needs_pin"),
            EmployeeError::NotFound => (StatusCode::NOT_FOUND, "employee_not_found"),
        };
        Self::Rule { status, code, message, data: None }
    }
}

impl From<AccessError> for ApiError {
    fn from(err: AccessError) -> Self {
        let message = err.to_string();
        let (status, code) = match err {
            AccessError::Employee(err) => return err.into(),
            AccessError::Db(_) => return Self::Internal(message),
            AccessError::ManageLocked => (StatusCode::FORBIDDEN, "manage_locked"),
            AccessError::PinRequired => (StatusCode::FORBIDDEN, "pin_required"),
            AccessError::PinWrong => (StatusCode::FORBIDDEN, "pin_wrong"),
            AccessError::PinLocked => (StatusCode::TOO_MANY_REQUESTS, "pin_locked"),
            AccessError::RecoveryCodeWrong => (StatusCode::FORBIDDEN, "recovery_code_wrong"),
        };
        Self::Rule { status, code, message, data: None }
    }
}

impl From<OrderError> for ApiError {
    fn from(err: OrderError) -> Self {
        let message = err.to_string();
        let mut data = None;
        let (status, code) = match err {
            OrderError::Invalid(_) => return Self::BadRequest(message),
            OrderError::Db(_) => return Self::Internal(message),
            OrderError::Duplicate { order, matched } => {
                data = Some(json!({ "order": order, "match": matched }));
                (StatusCode::CONFLICT, "order_duplicate")
            }
            OrderError::KeyUsed(order) => {
                data = Some(json!({ "order": order }));
                (StatusCode::CONFLICT, "order_key_used")
            }
            OrderError::ItemUnavailable => (StatusCode::CONFLICT, "order_item_unavailable"),
            OrderError::TotalChanged => (StatusCode::CONFLICT, "order_total_changed"),
            OrderError::NotEditable => (StatusCode::CONFLICT, "order_not_editable"),
            OrderError::Changed => (StatusCode::CONFLICT, "order_changed"),
            OrderError::StatusChanged => (StatusCode::CONFLICT, "order_status_changed"),
            OrderError::UndoExpired => (StatusCode::CONFLICT, "order_undo_expired"),
            OrderError::NotFound => (StatusCode::NOT_FOUND, "order_not_found"),
            OrderError::ItemNotFound => (StatusCode::NOT_FOUND, "menu_entry_not_found"),
        };
        Self::Rule { status, code, message, data }
    }
}

impl From<FileError> for ApiError {
    fn from(err: FileError) -> Self {
        let message = err.to_string();
        if matches!(err, FileError::InvalidPath) {
            return Self::BadRequest(message);
        }
        tracing::warn!(error = %err, "ticket not saved as a PDF");
        Self::Rule { status: StatusCode::CONFLICT, code: "ticket_pdf_failed", message, data: None }
    }
}

/// JSON body extractor whose rejections use the uniform error format. Use it
/// instead of `axum::Json` in handlers that read a request body.
#[derive(Debug, axum::extract::FromRequest)]
#[from_request(via(axum::Json), rejection(ApiError))]
pub struct ApiJson<T>(pub T);

/// Path parameter extractor whose rejections use the uniform error format.
#[derive(Debug, axum::extract::FromRequestParts)]
#[from_request(via(axum::extract::Path), rejection(ApiError))]
pub struct ApiPath<T>(pub T);

/// Query string extractor whose rejections use the uniform error format.
#[derive(Debug, axum::extract::FromRequestParts)]
#[from_request(via(axum::extract::Query), rejection(ApiError))]
pub struct ApiQuery<T>(pub T);

/// Router fallback for paths, and methods of a path, the API does not define.
pub async fn not_found() -> ApiError {
    ApiError::NotFound
}
