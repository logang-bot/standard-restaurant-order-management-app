//! Errors that stop the backend from starting, with the stable codes the UI
//! turns into Spanish messages.

use crate::db::DbError;

/// Stable startup error codes, shared with the UI's strings file.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum StartupErrorCode {
    DatabaseOpenFailed,
    DatabaseTooNew,
    MigrationFailed,
    ServerFailed,
}

impl StartupErrorCode {
    pub const ALL: [StartupErrorCode; 4] = [
        Self::DatabaseOpenFailed,
        Self::DatabaseTooNew,
        Self::MigrationFailed,
        Self::ServerFailed,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::DatabaseOpenFailed => "database_open_failed",
            Self::DatabaseTooNew => "database_too_new",
            Self::MigrationFailed => "migration_failed",
            Self::ServerFailed => "server_failed",
        }
    }
}

#[derive(Debug, thiserror::Error)]
#[error("{}: {detail}", code.as_str())]
pub struct StartupError {
    pub code: StartupErrorCode,
    /// Details for the log; never shown to users.
    pub detail: String,
}

impl From<DbError> for StartupError {
    fn from(err: DbError) -> Self {
        let code = match err {
            DbError::TooNew { .. } => StartupErrorCode::DatabaseTooNew,
            DbError::MigrationFailed { .. } => StartupErrorCode::MigrationFailed,
            _ => StartupErrorCode::DatabaseOpenFailed,
        };
        Self {
            code,
            detail: err.to_string(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The UI reads the same file to check it has Spanish text for every code.
    #[test]
    fn codes_match_the_shared_list() {
        let shared: serde_json::Value =
            serde_json::from_str(include_str!("../../shared/error-codes.json")).unwrap();
        let startup: Vec<&str> = StartupErrorCode::ALL.iter().map(|c| c.as_str()).collect();
        assert_eq!(shared["startup"], serde_json::json!(startup));
        assert_eq!(shared["api"], serde_json::json!(crate::api::error::ERROR_CODES));
    }
}
