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
        // Their digits could look like a PIN.
        .without_time()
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

    let secrets = use_every_secret(addr, running.token.clone()).await;

    let log = String::from_utf8(captured.0.lock().unwrap().clone()).unwrap();
    assert!(log.contains("/api/health"), "requests are logged:\n{log}");
    assert!(log.contains("/api/events"), "requests are logged:\n{log}");
    assert!(!log.contains(&running.token), "token leaked into the log:\n{log}");
    assert!(!log.contains("token="), "query string leaked into the log:\n{log}");
    assert!(log.contains("/api/manage/recover"), "requests are logged:\n{log}");
    for secret in secrets {
        assert!(!has_word(&log, &secret), "{secret} leaked into the log:\n{log}");
    }
}

/// Whether `word` is in `text`, not counting it inside a longer number, such
/// as a port.
fn has_word(text: &str, word: &str) -> bool {
    text.match_indices(word).any(|(start, _)| {
        let digit = |c: Option<char>| c.is_some_and(|c| c.is_ascii_digit());
        !digit(text[..start].chars().next_back()) && !digit(text[start + word.len()..].chars().next())
    })
}

/// Of the customers of [`use_reservations`]. None of it can be in the log.
const OF_CUSTOMERS: [&str; 5] = ["zenobia", "79990001", "alergia", "eustaquio", "78880002"];

/// Takes a reservation, refuses another one for the same table and searches a
/// name and a number. `send` gives the method, the path and the body as someone
/// who is working and has manager access.
fn use_reservations(send: impl Fn(&str, &str, &str) -> serde_json::Value) {
    let new = |key: &str, name: &str, phone: &str| {
        let day = chrono::Local::now().date_naive() + chrono::Days::new(1);
        format!(r#"{{"idempotencyKey":"{key:0>32}","customerName":"{name}","phone":"{phone}","day":"{day}","time":"20:00","tableIds":[1],"note":"alergia"}}"#)
    };
    assert_eq!(send("POST", "/api/tables", r#"{"name":"Mesa","seats":4}"#)["id"], 1);
    assert_eq!(send("POST", "/api/reservations", &new("1", "zenobia", "79990001"))["customerName"], "zenobia");
    assert_eq!(send("POST", "/api/reservations", &new("2", "eustaquio", "78880002"))["error"]["code"], "reservation_table_unavailable");
    assert_eq!(send("PUT", "/api/reservations/1", r#"{"customerName":"eustaquio"}"#)["error"]["code"], "bad_request");
    for wrong in ["text=zenobia", "text=78880002", "eustaquio=1", "text=eustaquio%ff"] {
        send("GET", &format!("/api/reservations/search?{wrong}"), "");
    }
}

/// Creates PINs, enters them right, wrong and malformed, registers an order,
/// searches one, and uses the recovery code. Returns everything that must not be in the log.
async fn use_every_secret(addr: std::net::SocketAddr, token: String) -> Vec<String> {
    tokio::task::spawn_blocking(move || {
        let send_as = |method: &str, path: &str, session: &str, manage: &str, manager_pin: &str, body: &str| {
            let response = raw_request(
                addr,
                &format!(
                    "{method} {path} HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer {token}\r\n\
                     X-Session: {session}\r\nX-Manage: {manage}\r\nX-Manager-Pin: {manager_pin}\r\n\
                     Content-Type: application/json\r\nContent-Length: {}\r\n\
                     Connection: close\r\n\r\n{body}",
                    body.len()
                ),
            );
            let (_, body) = response.split_once("\r\n\r\n").unwrap();
            serde_json::from_str::<serde_json::Value>(body).unwrap_or_default()
        };
        let send_with = |method: &str, path: &str, manage: &str, manager_pin: &str, body: &str| {
            send_as(method, path, "", manage, manager_pin, body)
        };
        // Sent and checked only by the actions that ask for it.
        let send = |method: &str, path: &str, manage: &str, body: &str| {
            send_with(method, path, manage, "9091", body)
        };
        let text = |value: &serde_json::Value| value.as_str().unwrap().to_owned();

        let manage = text(&send("POST", "/api/manage", "", "{}")["token"]);
        let first = send("POST", "/api/employees", &manage, r#"{"name":"Marcelo","role":"manager","pin":"707172"}"#);
        assert_eq!(first["error"]["code"], "bad_request");
        let first = send("POST", "/api/employees", &manage, r#"{"name":"Marcelo","role":"manager","pin":"7071"}"#);
        let code = text(&first["recoveryCode"]);
        let session = text(&send("POST", "/api/session", "", r#"{"employeeId":1}"#)["token"]);
        send("POST", "/api/menu/categories", &manage, r#"{"name":"Platos","color":"red"}"#);
        send("POST", "/api/menu/items", &manage, r#"{"name":"Api","categoryId":1,"priceCentavos":650}"#);
        let order = format!(
            r#"{{"idempotencyKey":"{:032x}","customerName":"Carla","service":"dine_in",
                 "lines":[{{"itemId":1,"quantity":1}}],"totalCentavos":650}}"#,
            1
        );
        assert_eq!(send_as("POST", "/api/orders", &session, "", "", &order)["number"], 1);
        // What someone searches is a customer's name.
        let found = send("GET", "/api/orders/search?text=zacarias", "", "");
        assert_eq!(found["more"], false, "{found}");
        for wrong in ["text=zacarias&zacarias=1", "zacarias=1", "text=zacarias%ff"] {
            send("GET", &format!("/api/orders/search?{wrong}"), "", "");
        }
        use_reservations(|method, path, body| send_as(method, path, &session, &manage, "", body));
        // Refused, which logs more than a success.
        assert_eq!(send_as("PUT", "/api/orders/1", &session, "", "", "{}")["error"]["code"], "bad_request");
        for body in [
            r#"{"pin":"8081"}"#,
            r#"{"pin":8082}"#,
            r#"{"pin":["8083"]}"#,
            r#"{"pin":"8084""#,
            r#"{"clave":"8085"}"#,
        ] {
            assert!(send("POST", "/api/manage", "", body)["error"].is_object(), "{body}");
        }
        let body = format!(r#"{{"code":"{code}","employeeId":1,"newPin":"9091"}}"#);
        let recovered = send("POST", "/api/manage/recover", "", &body);
        let access = text(&recovered["token"]);
        let pin_free = r#"{"on":true,"hideAfterMinutes":5}"#;
        assert_eq!(send("PUT", "/api/access/pin-free", &access, pin_free)["access"]["pinFree"], true);
        let new_code = |manager_pin| send_with("POST", "/api/access/recovery-code", "", manager_pin, "");
        for (manager_pin, code) in [("6061", "pin_wrong"), ("606263", "bad_request"), ("60a4", "bad_request")] {
            assert_eq!(new_code(manager_pin)["error"]["code"], code, "{manager_pin}");
        }
        let new_code = text(&new_code("9091")["recoveryCode"]);
        let mut secrets: Vec<String> =
            ["7071", "8081", "8082", "8083", "8084", "8085", "9091", "6061", "606263", "60a4"]
                .map(String::from)
                .into();
        secrets.push("zacarias".into());
        secrets.extend(OF_CUSTOMERS.map(String::from));
        secrets.extend([manage, session, code.replace('-', ""), code]);
        secrets.extend([text(&recovered["token"]), text(&recovered["recoveryCode"]), new_code]);
        secrets
    })
    .await
    .unwrap()
}
