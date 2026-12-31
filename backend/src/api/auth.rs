//! Access control: allowed browser origins and the per-launch access token.

use axum::extract::{FromRequestParts, Request, State};
use axum::http::request::Parts;
use axum::http::{HeaderMap, HeaderName, HeaderValue, Method, StatusCode, header};
use axum::middleware::Next;
use axum::response::Response;
use base64::Engine;
use subtle::ConstantTimeEq;
use tower_http::cors::{AllowOrigin, CorsLayer};

use super::AppState;
use super::error::ApiError;
use crate::employees::Employee;
use crate::secrets::Pin;

/// Origin of the app window on Linux (and macOS).
pub const LINUX_APP_ORIGIN: &str = "tauri://localhost";
/// Origin of the app window on Windows (`useHttpsScheme` is false).
pub const WINDOWS_APP_ORIGIN: &str = "http://tauri.localhost";
/// Origin of the Vite dev server; allowed only in development builds.
pub const DEV_ORIGIN: &str = "http://localhost:1420";

/// Path of the WebSocket endpoint, the only place a token is accepted in the
/// query string (browsers cannot set headers on WebSocket requests).
pub const EVENTS_PATH: &str = "/api/events";

/// Carries the current user's token.
pub const SESSION_HEADER: HeaderName = HeaderName::from_static("x-session");
/// Carries the manager access token.
pub const MANAGE_HEADER: HeaderName = HeaderName::from_static("x-manage");
/// Carries a manager's PIN for one action, in the PIN-free mode.
pub const MANAGER_PIN_HEADER: HeaderName = HeaderName::from_static("x-manager-pin");

/// The browser origins allowed to call the API.
pub fn allowed_origins(include_dev: bool) -> Vec<&'static str> {
    let mut origins = vec![LINUX_APP_ORIGIN, WINDOWS_APP_ORIGIN];
    if include_dev {
        origins.push(DEV_ORIGIN);
    }
    origins
}

/// A new random access token: 32 bytes from the OS generator, base64url.
pub fn generate_token() -> String {
    let mut bytes = [0u8; 32];
    getrandom::fill(&mut bytes).expect("the OS random number generator is unavailable");
    base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(bytes)
}

fn tokens_match(given: &str, expected: &str) -> bool {
    given.as_bytes().ct_eq(expected.as_bytes()).into()
}

fn bearer_token(headers: &HeaderMap) -> Option<&str> {
    headers
        .get(header::AUTHORIZATION)?
        .to_str()
        .ok()?
        .strip_prefix("Bearer ")
}

fn query_token(request: &Request) -> Option<&str> {
    if request.uri().path() != EVENTS_PATH {
        return None;
    }
    request
        .uri()
        .query()?
        .split('&')
        .find_map(|pair| pair.strip_prefix("token="))
}

/// Rejects disallowed origins (403) and requests without the current token
/// (401). Requests with no `Origin` header (non-browser tools) still need the
/// token.
pub async fn require_origin_and_token(
    State(state): State<AppState>,
    request: Request,
    next: Next,
) -> Result<Response, ApiError> {
    if let Some(origin) = request.headers().get(header::ORIGIN) {
        let allowed = origin
            .to_str()
            .is_ok_and(|origin| state.allowed_origins.contains(&origin));
        if !allowed {
            return Err(ApiError::ForbiddenOrigin);
        }
    }

    let given = bearer_token(request.headers()).or_else(|| query_token(&request));
    match given {
        Some(given) if tokens_match(given, &state.token) => Ok(next.run(request).await),
        _ => Err(ApiError::Unauthorized),
    }
}

/// The value of [`SESSION_HEADER`] or [`MANAGE_HEADER`].
pub fn access_token<'a>(headers: &'a HeaderMap, header: &HeaderName) -> Option<&'a str> {
    headers.get(header)?.to_str().ok()
}

/// The PIN in [`MANAGER_PIN_HEADER`]. The error doesn't quote a malformed one:
/// it could be a real PIN with a typo.
pub fn manager_pin(headers: &HeaderMap) -> Result<Option<Pin>, ApiError> {
    headers
        .get(MANAGER_PIN_HEADER)
        .map(|value| {
            value
                .to_str()
                .ok()
                .and_then(Pin::parse)
                .ok_or_else(|| ApiError::BadRequest("X-Manager-Pin must have 4 digits".into()))
        })
        .transpose()
}

/// Rejects requests without the current manager access, before their body is
/// read. Every management route has it.
pub async fn require_manager(
    State(state): State<AppState>,
    request: Request,
    next: Next,
) -> Result<Response, ApiError> {
    state.access.require_manager(access_token(request.headers(), &MANAGE_HEADER)).await?;
    Ok(next.run(request).await)
}

/// Who is using the app, for the routes that record it. A handler that takes
/// it refuses everyone else, before its body is read.
#[derive(Debug)]
pub struct CurrentUser(pub Employee);

impl FromRequestParts<AppState> for CurrentUser {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, state: &AppState) -> Result<Self, ApiError> {
        let user = match access_token(&parts.headers, &SESSION_HEADER) {
            Some(token) => state.access.current_user(token).await?,
            None => None,
        };
        user.map(Self).ok_or_else(|| ApiError::Rule {
            status: StatusCode::FORBIDDEN,
            code: "session_required",
            message: "nobody is signed in with that session".into(),
            data: None,
        })
    }
}

/// The manager who reads the sales, or nobody before there is one. A handler
/// that takes it refuses everyone else, before anything of the request is read.
#[derive(Debug)]
pub struct SalesReader(pub Option<Employee>);

impl FromRequestParts<AppState> for SalesReader {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, state: &AppState) -> Result<Self, ApiError> {
        let token = access_token(&parts.headers, &MANAGE_HEADER);
        Ok(Self(state.access.require_sales_reader(token).await?))
    }
}

/// CORS for the allowed origins. Outermost layer, so preflight requests and
/// error responses carry the headers the window needs to read them.
pub fn cors_layer(origins: &[&'static str]) -> CorsLayer {
    let origins: Vec<HeaderValue> = origins
        .iter()
        .map(|origin| HeaderValue::from_static(origin))
        .collect();
    CorsLayer::new()
        .allow_origin(AllowOrigin::list(origins))
        .allow_methods([
            Method::GET,
            Method::POST,
            Method::PUT,
            Method::PATCH,
            Method::DELETE,
        ])
        .allow_headers([
            header::AUTHORIZATION,
            header::CONTENT_TYPE,
            SESSION_HEADER,
            MANAGE_HEADER,
            MANAGER_PIN_HEADER,
        ])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tokens_are_random_and_long() {
        let a = generate_token();
        let b = generate_token();
        assert_ne!(a, b);
        assert_eq!(a.len(), 43, "32 bytes in unpadded base64");
        assert!(a.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_'));
    }

    #[test]
    fn a_managers_pin_is_4_digits_or_a_bad_request_that_does_not_quote_it() {
        let read = |value: &[u8]| {
            let mut headers = HeaderMap::new();
            headers.insert(MANAGER_PIN_HEADER, HeaderValue::from_bytes(value).unwrap());
            manager_pin(&headers)
        };
        assert_eq!(manager_pin(&HeaderMap::new()).unwrap(), None);
        assert_eq!(read(b"0042").unwrap(), Pin::parse("0042"));
        for wrong in [&b"123"[..], b"12345", b"12a4", b"", "12\u{e9}".as_bytes()] {
            let err = read(wrong).unwrap_err();
            assert_eq!(err.code(), "bad_request");
            let shown = String::from_utf8_lossy(wrong);
            assert!(wrong.is_empty() || !format!("{err:?}").contains(&*shown), "{err:?}");
        }
    }

    #[test]
    fn token_comparison() {
        assert!(tokens_match("abc", "abc"));
        assert!(!tokens_match("abd", "abc"));
        assert!(!tokens_match("ab", "abc"));
    }
}
