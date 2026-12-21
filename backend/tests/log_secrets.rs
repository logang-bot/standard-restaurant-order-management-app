//! local-api / logging: requests are logged, but never the access token.

use std::io::{Read, Write};
use std::net::TcpStream;
use std::sync::{Arc, Mutex};

use backend::{Config, start};
use tracing_subscriber::fmt::MakeWriter;

#[derive(Clone, Default)]
struct Captured(Arc<Mutex<Vec<u8>>>);

impl Write for Captured {
    fn write(&mut self, buf: &[u8]) -> std::io::Result<usize> {
        self.0.lock().unwrap().extend_from_slice(buf);
        Ok(buf.len())
    }
    fn flush(&mut self) -> std::io::Result<()> {
        Ok(())
    }
}

impl<'a> MakeWriter<'a> for Captured {
    type Writer = Captured;
    fn make_writer(&'a self) -> Self::Writer {
        self.clone()
    }
}

fn raw_request(addr: std::net::SocketAddr, request: &str) -> String {
    let mut stream = TcpStream::connect(addr).unwrap();
    stream.write_all(request.as_bytes()).unwrap();
    let mut response = String::new();
    stream.read_to_string(&mut response).unwrap();
    response
}

#[tokio::test(flavor = "multi_thread")]
async fn token_never_appears_in_logs() {
    let captured = Captured::default();
    tracing_subscriber::fmt()
        .with_max_level(tracing::Level::TRACE)
        .with_ansi(false)
        .with_writer(captured.clone())
        .init();

    let tmp = tempfile::tempdir().unwrap();
    let running = start(Config::new(tmp.path())).await.unwrap();
    let token = running.token.clone();
    let addr = running.addr;

    let responses = tokio::task::spawn_blocking(move || {
        [
            raw_request(
                addr,
                &format!("GET /api/health HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer {token}\r\nConnection: close\r\n\r\n"),
            ),
            raw_request(
                addr,
                &format!("GET /api/events?token={token} HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n"),
            ),
        ]
    })
    .await
    .unwrap();
    assert!(responses[0].starts_with("HTTP/1.1 200"), "{}", responses[0]);

    let log = String::from_utf8(captured.0.lock().unwrap().clone()).unwrap();
    assert!(log.contains("/api/health"), "requests are logged:\n{log}");
    assert!(log.contains("/api/events"), "requests are logged:\n{log}");
    assert!(!log.contains(&running.token), "token leaked into the log:\n{log}");
    assert!(!log.contains("token="), "query string leaked into the log:\n{log}");
}
