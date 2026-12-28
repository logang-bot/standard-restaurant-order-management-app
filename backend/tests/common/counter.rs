//! A backend with tables and a receptionist who is signed in, over real HTTP.

use std::sync::Arc;

use backend::events::Event;
use backend::secrets::Pin;
use backend::{Config, Running, start};
use serde_json::{Value, json};
use tokio::sync::broadcast::Receiver;

use super::{SetTime, World, request, request_with};

pub const RESERVATIONS: &str = "/api/reservations";

pub struct Counter {
    pub time: SetTime,
    pub running: Running,
    session: String,
    events: Receiver<Arc<Event>>,
    _world: World,
}

impl Counter {
    /// On Monday 21 December at three, with *Mesa 1*, *Mesa 4* and *Mesa 5* (1 to
    /// 3), the manager *Marcelo* (1) and the receptionist *Ana* (2).
    pub async fn open() -> Self {
        let (world, time) = (World::new(), SetTime::new("2026-12-21T15:00:00"));
        let running = start(Config { clock: time.clock(), ..world.config() }).await.unwrap();
        for (path, body) in furniture() {
            assert_eq!(request(&running, "POST", path, Some(body)).await.0, 201);
        }
        let session = running.access.sign_in(2, None, None).await.unwrap().token;
        let events = running.events.subscribe().1;
        Self { time, running, session, events, _world: world }
    }

    /// A request as *Ana*, without manager access.
    pub async fn send(&self, method: &str, path: &str, body: Value) -> (u16, Value) {
        request_with(&self.running, method, path, Some(body), &[("X-Session", &self.session)]).await
    }

    /// A request without a current user.
    pub async fn nobody_sends(&self, method: &str, path: &str, body: Value) -> (u16, Value) {
        request_with(&self.running, method, path, Some(body), &[]).await
    }

    /// A request with *Marcelo*'s manager access.
    pub async fn as_manager(&self, method: &str, path: &str, body: Value) -> (u16, Value) {
        let manage = self.running.access.open_manage(Pin::parse("1111")).await.unwrap();
        request_with(&self.running, method, path, Some(body), &[("X-Manage", &manage)]).await
    }

    pub async fn get(&self, path: &str) -> Value {
        let (status, body) = request_with(&self.running, "GET", path, None, &[]).await;
        assert_eq!(status, 200, "without a current user: {body}");
        body
    }

    pub async fn take(&self, body: Value) -> Value {
        let (status, taken) = self.send("POST", RESERVATIONS, body).await;
        assert_eq!(status, 201, "{taken}");
        taken
    }

    /// How many times each kind of event was published since the last time. None
    /// of them says anything else.
    pub fn announced(&mut self) -> Vec<String> {
        let events = std::iter::from_fn(|| self.events.try_recv().ok());
        events.inspect(|event| assert_eq!(event.data, json!({}))).map(|event| event.kind.clone()).collect()
    }
}

fn furniture() -> Vec<(&'static str, Value)> {
    let tables = ["Mesa 1", "Mesa 4", "Mesa 5"].map(|name| ("/api/tables", json!({ "name": name, "seats": 6 })));
    let marcelo = json!({ "name": "Marcelo", "role": "manager", "pin": "1111" });
    let ana = json!({ "name": "Ana", "role": "receptionist" });
    [&tables[..], &[("/api/employees", marcelo), ("/api/employees", ana)]].concat()
}

/// *Carla*'s for *Mesa 4* on the 26th at 20:00, with that key.
pub fn carla(key: char) -> Value {
    json!({
        "idempotencyKey": key.to_string().repeat(32), "customerName": "Carla", "phone": "70712345", "day": "2026-12-26",
        "time": "20:00", "people": 6, "tableIds": [2], "note": "cumpleaños",
    })
}

pub fn with(mut body: Value, field: &str, value: Value) -> Value {
    body[field] = value;
    body
}

/// The change that leaves [`carla`]'s as it is.
pub fn unchanged(version: i64) -> Value {
    let mut body = with(carla('a'), "version", json!(version));
    body.as_object_mut().unwrap().remove("idempotencyKey");
    body
}

/// The status, the code and the data of a refusal.
pub fn refusal((status, body): (u16, Value)) -> (u16, String, Value) {
    (status, body["error"]["code"].as_str().unwrap_or("none").to_owned(), body["error"]["data"].clone())
}
