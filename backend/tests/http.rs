//! local-api spec: loopback listening, token, origins, health, error format.

use std::net::{IpAddr, TcpStream, UdpSocket};
use std::time::Duration;

use axum::Router;
use axum::body::Body;
use axum::extract::Path;
use axum::http::{Method, Request, StatusCode, header};
use axum::routing::{get, post};
use backend::access::{Access, Changes};
use backend::api::auth::{CurrentUser, DEV_ORIGIN, LINUX_APP_ORIGIN, WINDOWS_APP_ORIGIN, allowed_origins};
use backend::api::{self, ApiError, ApiJson, AppState};
use backend::backup::{self, Backups};
use backend::db::{self, Db, MIGRATIONS};
use backend::employees::Role;
use backend::secrets::Pin;
use backend::{Config, start};
use http_body_util::BodyExt;
use serde_json::{Value, json};
use tower::ServiceExt;

const TOKEN: &str = "test-token";

struct Harness {
    _tmp: tempfile::TempDir,
    app: Router,
    access: Access,
}

/// Test-only routes: one that reads a JSON body, one that fails unexpectedly,
/// one that breaks a rule, and one that needs the current user.
fn probe_routes() -> Router<AppState> {
    async fn echo(ApiJson(body): ApiJson<Value>) -> axum::Json<Value> {
        axum::Json(body)
    }
    async fn boom() -> Result<(), ApiError> {
        Err(ApiError::Internal(
            "SELECT secret FROM t at /home/user/pedidos.db\nstack backtrace: ...".into(),
        ))
    }
    async fn rule(Path(with_data): Path<bool>) -> ApiError {
        ApiError::Rule {
            status: StatusCode::CONFLICT,
            code: "order_duplicate",
            message: "for the log".into(),
            data: with_data.then(|| json!({ "order": { "id": 8 } })),
        }
    }
    async fn who(CurrentUser(user): CurrentUser, ApiJson(_): ApiJson<Value>) -> String {
        format!("\"{}\"", user.name)
    }
    Router::new()
        .route("/api/test/who", post(who))
        .route("/api/test/echo", post(echo))
        .route("/api/test/boom", get(boom))
        .route("/api/test/rule/{with_data}", get(rule))
}

fn app_state(db: Db, token: &str, include_dev: bool, data_dir: &std::path::Path) -> AppState {
    let events = backend::events::EventBus::new(16);
    AppState {
        access: Access::new(db.clone(), Duration::from_secs(30)),
        backups: Backups::new(backup::Options {
            db: db.clone(),
            events: events.clone(),
            data_dir: data_dir.into(),
            prefix: backup::names::RELEASE_PREFIX,
            restart: Default::default(),
            copy_file: Default::default(),
        }),
        db,
        token: token.into(),
        allowed_origins: allowed_origins(include_dev),
        events,
        ping_interval: Duration::from_secs(20),
        clock: Default::default(),
    }
}

fn harness(include_dev: bool) -> Harness {
    let tmp = tempfile::tempdir().unwrap();
    let conn = db::open_and_migrate(tmp.path(), MIGRATIONS).unwrap();
    let state = app_state(Db::new(conn), TOKEN, include_dev, tmp.path());
    Harness {
        _tmp: tmp,
        access: state.access.clone(),
        app: api::router_with(state, probe_routes()),
    }
}

fn get_req(path: &str) -> axum::http::request::Builder {
    Request::builder().method(Method::GET).uri(path)
}

fn authed(builder: axum::http::request::Builder) -> axum::http::request::Builder {
    builder.header(header::AUTHORIZATION, format!("Bearer {TOKEN}"))
}

async fn send(h: &Harness, req: Request<Body>) -> (StatusCode, axum::http::HeaderMap, Value) {
    let res = h.app.clone().oneshot(req).await.unwrap();
    let status = res.status();
    let headers = res.headers().clone();
    let bytes = res.into_body().collect().await.unwrap().to_bytes();
    let body = if bytes.is_empty() {
        Value::Null
    } else {
        serde_json::from_slice(&bytes).unwrap_or(Value::String(String::from_utf8_lossy(&bytes).into()))
    };
    (status, headers, body)
}

fn error_code(body: &Value) -> &str {
    body["error"]["code"].as_str().unwrap_or("<no code>")
}

// --- 3.1 start: loopback only ---

#[tokio::test]
async fn start_listens_on_loopback_only() {
    let tmp = tempfile::tempdir().unwrap();
    let running = start(Config::new(tmp.path())).await.unwrap();

    assert!(running.addr.ip().is_loopback(), "{}", running.addr);
    assert_ne!(running.addr.port(), 0);
    assert!(running.base_url().starts_with("http://127.0.0.1:"));
    assert!(TcpStream::connect_timeout(&running.addr, Duration::from_secs(2)).is_ok());

    // The machine's outbound address: UDP connect sends no packets.
    let probe = UdpSocket::bind("0.0.0.0:0").unwrap();
    let lan_ip = probe
        .connect("192.0.2.1:9")
        .ok()
        .and_then(|_| probe.local_addr().ok())
        .map(|a| a.ip())
        .filter(|ip| !ip.is_loopback() && !ip.is_unspecified());
    match lan_ip {
        Some(ip @ IpAddr::V4(_)) => {
            let lan_addr = (ip, running.addr.port()).into();
            assert!(
                TcpStream::connect_timeout(&lan_addr, Duration::from_secs(2)).is_err(),
                "connection on the non-loopback address {lan_addr} must be refused"
            );
        }
        _ => eprintln!("no non-loopback IPv4 address on this machine; LAN check skipped"),
    }
}

// --- 3.2 errors ---

#[tokio::test]
async fn unknown_route_is_not_found() {
    let h = harness(false);
    let (status, _, body) = send(&h, authed(get_req("/api/nope")).body(Body::empty()).unwrap()).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(error_code(&body), "not_found");
    assert!(body["error"]["message"].is_string());
}

#[tokio::test]
async fn unsupported_method_uses_the_uniform_error() {
    let h = harness(false);
    let req = authed(Request::builder().method(Method::DELETE).uri("/api/health"));
    let (status, _, body) = send(&h, req.body(Body::empty()).unwrap()).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(error_code(&body), "not_found");
}

#[tokio::test]
async fn malformed_json_is_bad_request() {
    let h = harness(false);
    let req = authed(Request::builder().method(Method::POST).uri("/api/test/echo"))
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from("{not json"))
        .unwrap();
    let (status, _, body) = send(&h, req).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(error_code(&body), "bad_request");

    let req = authed(Request::builder().method(Method::POST).uri("/api/test/echo"))
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(r#"{"ok":true}"#))
        .unwrap();
    let (status, _, body) = send(&h, req).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["ok"], true);
}

#[tokio::test]
async fn unexpected_failure_is_internal_without_details() {
    let h = harness(false);
    let (status, _, body) = send(&h, authed(get_req("/api/test/boom")).body(Body::empty()).unwrap()).await;
    assert_eq!(status, StatusCode::INTERNAL_SERVER_ERROR);
    assert_eq!(error_code(&body), "internal");
    let text = body.to_string();
    for leak in ["SELECT", "pedidos.db", "/home", "backtrace"] {
        assert!(!text.contains(leak), "body leaks {leak:?}: {text}");
    }
}

#[tokio::test]
async fn an_error_has_data_only_when_its_code_carries_some() {
    let h = harness(false);
    let error = async |path: &str| {
        send(&h, authed(get_req(path)).body(Body::empty()).unwrap()).await.2["error"].clone()
    };
    assert_eq!(
        error("/api/test/rule/true").await,
        json!({ "code": "order_duplicate", "message": "for the log", "data": { "order": { "id": 8 } } })
    );
    for path in ["/api/test/rule/false", "/api/test/boom", "/api/nope"] {
        assert!(error(path).await.get("data").is_none(), "{path}");
    }
}

// --- 3.3 token ---

#[tokio::test]
async fn valid_token_is_accepted() {
    let h = harness(false);
    let (status, _, _) = send(&h, authed(get_req("/api/health")).body(Body::empty()).unwrap()).await;
    assert_eq!(status, StatusCode::OK);
}

#[tokio::test]
async fn missing_token_is_unauthorized() {
    let h = harness(false);
    let (status, _, body) = send(&h, get_req("/api/health").body(Body::empty()).unwrap()).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(error_code(&body), "unauthorized");

    // Unknown paths are not revealed without a token either.
    let (status, _, _) = send(&h, get_req("/api/nope").body(Body::empty()).unwrap()).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn token_in_query_is_only_accepted_for_the_event_channel() {
    let h = harness(false);
    let (status, _, _) = send(&h, get_req(&format!("/api/health?token={TOKEN}")).body(Body::empty()).unwrap()).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn token_from_a_previous_launch_is_unauthorized() {
    let tmp = tempfile::tempdir().unwrap();
    let first = start(Config::new(tmp.path().join("a"))).await.unwrap();
    let second = start(Config::new(tmp.path().join("b"))).await.unwrap();
    assert_ne!(first.token, second.token, "each launch gets a new token");

    let state = app_state(second.db.clone(), &second.token, false, tmp.path());
    let app = api::router(state);
    let req = get_req("/api/health")
        .header(header::AUTHORIZATION, format!("Bearer {}", first.token))
        .body(Body::empty())
        .unwrap();
    let res = app.oneshot(req).await.unwrap();
    assert_eq!(res.status(), StatusCode::UNAUTHORIZED);
}

// --- 3.4 origins and CORS ---

#[tokio::test]
async fn app_window_origins_are_accepted_on_both_platforms() {
    let h = harness(false);
    for origin in [LINUX_APP_ORIGIN, WINDOWS_APP_ORIGIN] {
        let req = authed(get_req("/api/health")).header(header::ORIGIN, origin).body(Body::empty()).unwrap();
        let (status, headers, _) = send(&h, req).await;
        assert_eq!(status, StatusCode::OK, "{origin}");
        assert_eq!(headers[header::ACCESS_CONTROL_ALLOW_ORIGIN], origin);
    }
}

#[tokio::test]
async fn preflight_from_app_window_allows_every_header_it_sends() {
    let h = harness(false);
    let req = Request::builder()
        .method(Method::OPTIONS)
        .uri("/api/health")
        .header(header::ORIGIN, WINDOWS_APP_ORIGIN)
        .header(header::ACCESS_CONTROL_REQUEST_METHOD, "GET")
        .header(header::ACCESS_CONTROL_REQUEST_HEADERS, "authorization,content-type,x-session,x-manage,x-manager-pin")
        .body(Body::empty())
        .unwrap();
    let (status, headers, _) = send(&h, req).await;
    assert!(status.is_success(), "{status}");
    assert_eq!(headers[header::ACCESS_CONTROL_ALLOW_ORIGIN], WINDOWS_APP_ORIGIN);
    let allowed = headers[header::ACCESS_CONTROL_ALLOW_HEADERS].to_str().unwrap().to_lowercase();
    for name in ["authorization", "content-type", "x-session", "x-manage", "x-manager-pin"] {
        assert!(allowed.contains(name), "{name} in {allowed}");
    }
}

#[tokio::test]
async fn other_web_origin_is_forbidden_even_with_token() {
    let h = harness(true);
    let req = authed(get_req("/api/health")).header(header::ORIGIN, "https://evil.example").body(Body::empty()).unwrap();
    let (status, headers, body) = send(&h, req).await;
    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(error_code(&body), "forbidden_origin");
    assert!(headers.get(header::ACCESS_CONTROL_ALLOW_ORIGIN).is_none());
}

#[tokio::test]
async fn request_without_origin_but_with_token_is_accepted() {
    let h = harness(false);
    let (status, _, _) = send(&h, authed(get_req("/api/health")).body(Body::empty()).unwrap()).await;
    assert_eq!(status, StatusCode::OK);
}

#[tokio::test]
async fn dev_origin_only_in_development_builds() {
    assert!(!allowed_origins(false).contains(&DEV_ORIGIN), "release builds reject it");
    assert!(allowed_origins(true).contains(&DEV_ORIGIN));

    let release = harness(false);
    let req = authed(get_req("/api/health")).header(header::ORIGIN, DEV_ORIGIN).body(Body::empty()).unwrap();
    let (status, _, body) = send(&release, req).await;
    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(error_code(&body), "forbidden_origin");

    let dev = harness(true);
    let req = authed(get_req("/api/health")).header(header::ORIGIN, DEV_ORIGIN).body(Body::empty()).unwrap();
    let (status, _, _) = send(&dev, req).await;
    assert_eq!(status, StatusCode::OK);
}

#[test]
fn production_config_follows_build_type() {
    assert_eq!(Config::new("x").allow_dev_origin, cfg!(debug_assertions));
}

// --- 3.5 health ---

#[tokio::test]
async fn health_reports_status_and_versions() {
    let h = harness(false);
    let (status, _, body) = send(&h, authed(get_req("/api/health")).body(Body::empty()).unwrap()).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["status"], "ok");
    assert_eq!(body["appVersion"], backend::APP_VERSION);
    assert_eq!(body["schemaVersion"], db::migrations::latest_version(MIGRATIONS));
}

#[tokio::test]
async fn health_schema_version_matches_the_database() {
    let tmp = tempfile::tempdir().unwrap();
    let running = start(Config::new(tmp.path())).await.unwrap();
    let in_db = running.db.schema_version().await.unwrap();
    let app = api::router(app_state(running.db.clone(), &running.token, false, tmp.path()));
    let req = get_req("/api/health")
        .header(header::AUTHORIZATION, format!("Bearer {}", running.token))
        .body(Body::empty())
        .unwrap();
    let res = app.oneshot(req).await.unwrap();
    let body: Value = serde_json::from_slice(&res.into_body().collect().await.unwrap().to_bytes()).unwrap();
    assert_eq!(body["schemaVersion"], in_db);
}

// --- order-registration 1.3: the current user ---

#[tokio::test]
async fn a_route_that_needs_the_current_user_refuses_everyone_else() {
    for pin_free in [false, true] {
        let h = harness(false);
        let pin = Pin::parse("1111");
        let manager = h.access.create_employee("Marcelo".into(), Role::Manager, pin.clone(), None).await.unwrap().id;
        let ana = h.access.create_employee("Ana".into(), Role::Receptionist, None, None).await.unwrap().id;
        h.access.save_pin_free(pin_free, 5, pin).await.unwrap();

        let ask = async |session: Option<&str>, body: &'static str| {
            let mut req = authed(Request::builder().method(Method::POST).uri("/api/test/who"))
                .header(header::CONTENT_TYPE, "application/json");
            if let Some(session) = session {
                req = req.header("X-Session", session);
            }
            let (status, _, body) = send(&h, req.body(Body::from(body)).unwrap()).await;
            (status, body)
        };
        let refused = async |session: Option<&str>, who: &str| {
            // Before reading the body, so its shape is not revealed.
            for body in ["{}", "not json"] {
                let (status, answer) = ask(session, body).await;
                assert_eq!(status, StatusCode::FORBIDDEN, "{who}, PIN-free {pin_free}");
                assert_eq!(error_code(&answer), "session_required", "{who}, PIN-free {pin_free}");
            }
        };

        refused(None, "no header").await;
        refused(Some("made-up"), "an unknown one").await;

        let session = h.access.sign_in(manager, Pin::parse("1111"), None).await.unwrap().token;
        assert_eq!(ask(Some(&session), "{}").await, (StatusCode::OK, json!("Marcelo")));

        let session = h.access.sign_in(ana, None, None).await.unwrap().token;
        assert_eq!(ask(Some(&session), "{}").await, (StatusCode::OK, json!("Ana")));

        h.access.sign_out(&session);
        refused(Some(&session), "signed out").await;

        let session = h.access.sign_in(ana, None, None).await.unwrap().token;
        let deactivated = Changes { active: Some(false), ..Default::default() };
        h.access.update_employee(ana, deactivated, None).await.unwrap();
        refused(Some(&session), "deactivated").await;
    }
}
