//! A backend with an order to register, for the tests of the tickets.

use std::path::PathBuf;
use std::sync::Arc;

use backend::events::Event;
use backend::{Config, Running, start};
use serde_json::{Value, json};
use tokio::sync::broadcast::Receiver;

use super::*;

/// The backend with *Silpancho* at Bs 35,00, the manager *Marcelo* (1) and the
/// receptionist *Ana* (2), who is signed in.
pub struct Desk {
    pub world: World,
    pub time: SetTime,
    pub running: Running,
    pub session: String,
    events: Receiver<Arc<Event>>,
}

impl Desk {
    pub async fn open() -> Self {
        let world = World::new();
        let time = SetTime::new("2026-12-20T12:41:00");
        let running = start(Config { clock: time.clock(), ..world.config() }).await.unwrap();
        for (path, body) in starting_data() {
            assert_eq!(request(&running, "POST", path, Some(body)).await.0, 201);
        }
        let session = running.access.sign_in(2, None, None).await.unwrap().token;
        let events = running.events.subscribe().1;
        Self { world, time, running, session, events }
    }

    /// A request as *Ana*, without manager access.
    pub async fn send(&self, path: &str, body: Value) -> (u16, Value) {
        request_with(&self.running, "POST", path, Some(body), &[("X-Session", &self.session)]).await
    }

    /// A request without a current user or manager access.
    pub async fn get(&self, path: &str) -> (u16, Value) {
        request_with(&self.running, "GET", path, None, &[]).await
    }

    /// Registers order number `n` of the test, for a customer of its own.
    pub async fn register(&self, n: i64) -> i64 {
        let body = json!({
            "idempotencyKey": format!("{n:032x}"),
            "customerName": format!("Cliente {n}"),
            "service": "dine_in",
            "lines": [{ "itemId": 1, "quantity": n, "note": "" }],
            "totalCentavos": 3500 * n,
        });
        let (status, order) = self.send("/api/orders", body).await;
        assert_eq!(status, 201, "{order}");
        order["id"].as_i64().unwrap()
    }

    /// How many times each kind is in the history.
    pub async fn recorded(&self, kind: &'static str) -> i64 {
        let count = "SELECT count(*) FROM order_events WHERE kind = ?1";
        self.running.db.call(move |conn| conn.query_row(count, [kind], |row| row.get(0))).await.unwrap()
    }

    /// Everything in the history.
    pub async fn history(&self) -> i64 {
        let count = "SELECT count(*) FROM order_events";
        self.running.db.call(move |conn| conn.query_row(count, [], |row| row.get(0))).await.unwrap()
    }

    pub async fn choose_paper(&self, paper_mm: u32) {
        let pin = Some(json!({ "pin": "1111" }));
        let (_, manage) = request_with(&self.running, "POST", "/api/manage", pin, &[]).await;
        let body = json!({ "ticket": { "header": "", "footer": "", "paperMm": paper_mm } });
        let headers = [("X-Manage", manage["token"].as_str().unwrap())];
        assert_eq!(request_with(&self.running, "PUT", "/api/restaurant", Some(body), &headers).await.0, 200);
    }

    /// Asks for a PDF at `path`, which is refused.
    pub async fn refused(&self, order: i64, path: Value) -> (u16, String) {
        let answer = self.send(&format!("/api/orders/{order}/ticket/pdf"), json!({ "path": path })).await;
        let (status, code) = code(&answer);
        (status, code.to_owned())
    }

    pub fn place(&self, name: &str) -> PathBuf {
        self.world.folder().join(name)
    }

    /// The kinds of the events since the last time.
    pub fn announced(&mut self) -> Vec<String> {
        std::iter::from_fn(|| self.events.try_recv().ok()).map(|event| event.kind.clone()).collect()
    }
}

fn starting_data() -> [(&'static str, Value); 4] {
    [
        ("/api/menu/categories", json!({ "name": "Platos", "color": "red" })),
        ("/api/menu/items", json!({ "name": "Silpancho", "categoryId": 1, "priceCentavos": 3500 })),
        ("/api/employees", json!({ "name": "Marcelo", "role": "manager", "pin": "1111" })),
        ("/api/employees", json!({ "name": "Ana", "role": "receptionist" })),
    ]
}

/// The status of an answer, and its error code if it is a refusal.
pub fn code(answer: &(u16, Value)) -> (u16, &str) {
    (answer.0, answer.1["error"]["code"].as_str().unwrap_or("none"))
}
