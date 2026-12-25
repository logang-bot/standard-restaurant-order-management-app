//! live-events spec: authenticated channel, envelope, broadcast, resync,
//! keepalive pings.

use std::time::Duration;

use backend::api::auth::{LINUX_APP_ORIGIN, WINDOWS_APP_ORIGIN};
use backend::db::{MIGRATIONS, migrations::latest_version};
use backend::{Config, Running, start};
use futures_util::StreamExt;
use serde_json::{Value, json};
use tokio::net::TcpStream;
use tokio_tungstenite::tungstenite::client::IntoClientRequest;
use tokio_tungstenite::tungstenite::http::header::ORIGIN;
use tokio_tungstenite::tungstenite::{Error as WsError, Message};
use tokio_tungstenite::{MaybeTlsStream, WebSocketStream};

type Client = WebSocketStream<MaybeTlsStream<TcpStream>>;

async fn started(config: impl FnOnce(Config) -> Config) -> (tempfile::TempDir, Running) {
    let tmp = tempfile::tempdir().unwrap();
    let running = start(config(Config::new(tmp.path()))).await.unwrap();
    (tmp, running)
}

async fn try_connect(running: &Running, token: Option<&str>, origin: &str) -> Result<Client, WsError> {
    let url = match token {
        Some(token) => format!("ws://{}/api/events?token={token}", running.addr),
        None => format!("ws://{}/api/events", running.addr),
    };
    let mut request = url.into_client_request().unwrap();
    request.headers_mut().insert(ORIGIN, origin.parse().unwrap());
    tokio_tungstenite::connect_async(request).await.map(|(client, _)| client)
}

async fn connect(running: &Running) -> Client {
    try_connect(running, Some(&running.token), LINUX_APP_ORIGIN).await.unwrap()
}

/// Next JSON text message, skipping pings; fails after 2 s.
async fn next_event(client: &mut Client) -> Value {
    loop {
        let msg = tokio::time::timeout(Duration::from_secs(2), client.next())
            .await
            .expect("timed out waiting for an event")
            .expect("connection closed")
            .unwrap();
        match msg {
            Message::Text(text) => return serde_json::from_str(&text).unwrap(),
            Message::Ping(_) | Message::Pong(_) => continue,
            other => panic!("unexpected message {other:?}"),
        }
    }
}

async fn assert_nothing_pending(client: &mut Client) {
    let next = tokio::time::timeout(Duration::from_millis(200), client.next()).await;
    assert!(next.is_err(), "unexpected message: {next:?}");
}

fn refused_with(result: Result<Client, WsError>, status: u16) {
    match result {
        Err(WsError::Http(response)) => assert_eq!(response.status().as_u16(), status),
        Err(other) => panic!("expected HTTP {status}, got {other:?}"),
        Ok(_) => panic!("connection should have been refused"),
    }
}

// --- 4.2 authentication and hello ---

#[tokio::test]
async fn valid_connection_receives_hello_first() {
    let (_tmp, running) = started(|c| c).await;
    for origin in [LINUX_APP_ORIGIN, WINDOWS_APP_ORIGIN] {
        let mut client = try_connect(&running, Some(&running.token), origin).await.unwrap();
        let hello = next_event(&mut client).await;
        assert_eq!(hello["type"], "hello");
        assert_eq!(hello["seq"], 0);
        assert_eq!(hello["data"]["appVersion"], backend::APP_VERSION);
        assert_eq!(hello["data"]["schemaVersion"], latest_version(MIGRATIONS));
    }
}

#[tokio::test]
async fn missing_or_stale_token_is_refused() {
    let (_tmp, running) = started(|c| c).await;
    let (_tmp2, previous) = started(|c| c).await;

    refused_with(try_connect(&running, None, LINUX_APP_ORIGIN).await, 401);
    refused_with(try_connect(&running, Some(&previous.token), LINUX_APP_ORIGIN).await, 401);
}

#[tokio::test]
async fn disallowed_origin_is_refused_even_with_token() {
    let (_tmp, running) = started(|c| c).await;
    refused_with(try_connect(&running, Some(&running.token), "https://evil.example").await, 403);
}

// --- 4.1 envelope over the wire / 4.3 broadcast ---

#[tokio::test]
async fn every_connected_client_receives_events_in_order() {
    let (_tmp, running) = started(|c| c).await;
    let mut a = connect(&running).await;
    let mut b = connect(&running).await;
    next_event(&mut a).await; // hello
    next_event(&mut b).await;

    running.events.publish("first", json!({ "n": 1 }));
    running.events.publish("second", json!({ "n": 2 }));

    for client in [&mut a, &mut b] {
        let first = next_event(client).await;
        let second = next_event(client).await;
        assert_eq!(first, json!({ "seq": 1, "type": "first", "data": { "n": 1 } }));
        assert_eq!(second["seq"], 2);
        assert_eq!(second["type"], "second");
    }
}

#[tokio::test]
async fn late_client_gets_nothing_from_before_it_connected() {
    let (_tmp, running) = started(|c| c).await;
    running.events.publish("early", json!({}));

    let mut late = connect(&running).await;
    let hello = next_event(&mut late).await;
    assert_eq!(hello["type"], "hello");
    assert_eq!(hello["seq"], 1, "hello carries the last published seq");

    running.events.publish("later", json!({}));
    let event = next_event(&mut late).await;
    assert_eq!(event["type"], "later");
    assert_eq!(event["seq"], 2);
}

// --- 4.4 resync ---

/// Single-threaded runtime: publishing in a loop without awaiting means the
/// connection task cannot drain its buffer, so the client falls behind.
#[tokio::test(flavor = "current_thread")]
async fn lagging_client_gets_resync_then_only_newer_events() {
    let (_tmp, running) = started(|c| Config { event_capacity: 4, ..c }).await;
    let mut client = connect(&running).await;
    assert_eq!(next_event(&mut client).await["type"], "hello");

    for n in 0..50 {
        running.events.publish("burst", json!({ "n": n }));
    }

    let resync = next_event(&mut client).await;
    assert_eq!(resync["type"], "resync");
    assert_eq!(resync["seq"], 50);
    assert_nothing_pending(&mut client).await;

    running.events.publish("after", json!({}));
    let after = next_event(&mut client).await;
    assert_eq!(after["type"], "after");
    assert_eq!(after["seq"], 51);
}

// --- 4.5 pings ---

#[tokio::test]
async fn server_pings_connected_clients() {
    let (_tmp, running) = started(|c| Config {
        ping_interval: Duration::from_millis(100),
        ..c
    })
    .await;
    let mut client = connect(&running).await;
    next_event(&mut client).await; // hello

    let mut pings = 0;
    let deadline = tokio::time::Instant::now() + Duration::from_secs(2);
    while pings < 2 {
        let msg = tokio::time::timeout_at(deadline, client.next())
            .await
            .expect("no ping within 2 s")
            .unwrap()
            .unwrap();
        if matches!(msg, Message::Ping(_)) {
            pings += 1;
        }
    }
    client.close(None).await.unwrap();
}

#[tokio::test]
async fn plain_get_on_event_path_uses_uniform_error() {
    let (_tmp, running) = started(|c| c).await;
    let stream = TcpStream::connect(running.addr).await.unwrap();
    let mut stream = stream;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    stream
        .write_all(
            format!(
                "GET /api/events HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer {}\r\nConnection: close\r\n\r\n",
                running.token
            )
            .as_bytes(),
        )
        .await
        .unwrap();
    let mut response = String::new();
    stream.read_to_string(&mut response).await.unwrap();
    assert!(response.starts_with("HTTP/1.1 400"), "{response}");
    assert!(response.contains(r#""code":"bad_request""#), "{response}");
}
