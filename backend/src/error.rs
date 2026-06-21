//! Typed application errors mapped to safe, user-facing JSON responses.
//!
//! Each variant carries a stable machine `code` (consumed by the frontend to pick copy)
//! and an HTTP status. Messages never expose sensitive detail (FR-009); full detail is
//! logged via `tracing` only.

use axum::Json;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use serde::Serialize;

#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("malformed address")]
    MalformedAddress,

    #[error("missing required field: {0}")]
    MissingField(&'static str),

    #[error("server unreachable")]
    ServerUnreachable,

    #[error("not a Jellyfin server")]
    NotJellyfin,

    #[error("incompatible Jellyfin version: {0}")]
    IncompatibleVersion(String),

    #[error("invalid credentials")]
    InvalidCredentials,

    #[error("no valid session")]
    NoSession,

    #[error("invalid request: {0}")]
    InvalidRequest(&'static str),

    #[error("not found")]
    NotFound,

    #[error("upstream error: {0}")]
    Upstream(String),

    #[error("internal error: {0}")]
    Internal(String),
}

impl AppError {
    /// Stable machine code surfaced to the frontend.
    pub fn code(&self) -> &'static str {
        match self {
            AppError::MalformedAddress => "malformed_address",
            AppError::MissingField(_) => "missing_field",
            AppError::ServerUnreachable => "server_unreachable",
            AppError::NotJellyfin => "not_jellyfin",
            AppError::IncompatibleVersion(_) => "incompatible_version",
            AppError::InvalidCredentials => "invalid_credentials",
            AppError::NoSession => "no_session",
            AppError::InvalidRequest(_) => "invalid_request",
            AppError::NotFound => "not_found",
            AppError::Upstream(_) => "upstream_error",
            AppError::Internal(_) => "upstream_error",
        }
    }

    fn status(&self) -> StatusCode {
        match self {
            AppError::MalformedAddress | AppError::MissingField(_) => StatusCode::BAD_REQUEST,
            AppError::NotJellyfin | AppError::IncompatibleVersion(_) => {
                StatusCode::UNPROCESSABLE_ENTITY
            }
            AppError::InvalidCredentials | AppError::NoSession => StatusCode::UNAUTHORIZED,
            AppError::InvalidRequest(_) => StatusCode::BAD_REQUEST,
            AppError::NotFound => StatusCode::NOT_FOUND,
            AppError::ServerUnreachable | AppError::Upstream(_) => StatusCode::BAD_GATEWAY,
            AppError::Internal(_) => StatusCode::INTERNAL_SERVER_ERROR,
        }
    }

    /// User-facing message — safe to display, no sensitive detail.
    fn user_message(&self) -> String {
        match self {
            AppError::MalformedAddress => "That server address doesn't look valid.".into(),
            AppError::MissingField(f) => format!("Please enter your {f}."),
            AppError::ServerUnreachable => {
                "Can't reach this server. Check the address and try again.".into()
            }
            AppError::NotJellyfin => "This address isn't a compatible Jellyfin server.".into(),
            AppError::IncompatibleVersion(_) => {
                "This Jellyfin server is too old. Please update it to 10.8 or newer.".into()
            }
            AppError::InvalidCredentials => "Incorrect username or password.".into(),
            AppError::NoSession => "Your session has ended. Please sign in again.".into(),
            AppError::InvalidRequest(m) => (*m).into(),
            AppError::NotFound => "We couldn't find that here.".into(),
            AppError::Upstream(_) | AppError::Internal(_) => {
                "Something went wrong talking to the server. Please try again.".into()
            }
        }
    }
}

#[derive(Serialize)]
struct ErrorBody {
    code: &'static str,
    message: String,
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        // Log full detail server-side; never include it in the response body.
        tracing::debug!(error = %self, code = self.code(), "request failed");
        let body = ErrorBody {
            code: self.code(),
            message: self.user_message(),
        };
        (self.status(), Json(body)).into_response()
    }
}
