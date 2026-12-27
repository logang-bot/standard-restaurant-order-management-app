//! tickets spec: reading a ticket, saving it as a PDF, and the numbers of a
//! day, over real HTTP.

mod common;

use std::path::PathBuf;
use std::sync::Arc;

use backend::events::Event;
use backend::{Config, Running, start};
use common::*;
use serde_json::{Value, json};
use tokio::sync::broadcast::Receiver;

/// The backend with *Silpancho* at Bs 35,00, the manager *Marcelo* (1) and the
/// receptionist *Ana* (2), who is signed in.
struct Desk {
    world: World,
    time: SetTime,
    running: Running,
    session: String,
    events: Receiver<Arc<Event>>,
}

impl Desk {
    async fn open() -> Self {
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
    async fn send(&self, path: &str, body: Value) -> (u16, Value) {
        request_with(&self.running, "POST", path, Some(body), &[("X-Session", &self.session)]).await
    }

    /// A request without a current user or manager access.
    async fn get(&self, path: &str) -> (u16, Value) {
        request_with(&self.running, "GET", path, None, &[]).await
    }

    /// Registers order number `n` of the test, for a customer of its own.
    async fn register(&self, n: i64) -> i64 {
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
    async fn recorded(&self, kind: &'static str) -> i64 {
        let count = "SELECT count(*) FROM order_events WHERE kind = ?1";
        self.running.db.call(move |conn| conn.query_row(count, [kind], |row| row.get(0))).await.unwrap()
    }

    /// Everything in the history.
    async fn history(&self) -> i64 {
        let count = "SELECT count(*) FROM order_events";
        self.running.db.call(move |conn| conn.query_row(count, [], |row| row.get(0))).await.unwrap()
    }

    async fn choose_paper(&self, paper_mm: u32) {
        let pin = Some(json!({ "pin": "1111" }));
        let (_, manage) = request_with(&self.running, "POST", "/api/manage", pin, &[]).await;
        let body = json!({ "ticket": { "header": "", "footer": "", "paperMm": paper_mm } });
        let headers = [("X-Manage", manage["token"].as_str().unwrap())];
        assert_eq!(request_with(&self.running, "PUT", "/api/restaurant", Some(body), &headers).await.0, 200);
    }

    /// Asks for a PDF at `path`, which is refused.
    async fn refused(&self, order: i64, path: Value) -> (u16, String) {
        let answer = self.send(&format!("/api/orders/{order}/ticket/pdf"), json!({ "path": path })).await;
        let (status, code) = code(&answer);
        (status, code.to_owned())
    }

    fn place(&self, name: &str) -> PathBuf {
        self.world.folder().join(name)
    }

    /// The kinds of the events since the last time.
    fn announced(&mut self) -> Vec<String> {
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

/// The ticket of order 1 on paper of some width.
fn ticket_on(paper_mm: u32, columns: usize) -> Value {
    let lines = lines_of_order_1(columns).map(|(text, bold)| json!({ "text": text, "bold": bold }));
    json!({ "paperMm": paper_mm, "columns": columns, "lines": lines })
}

/// Each line, and whether it is in bold.
fn lines_of_order_1(columns: usize) -> [(String, bool); 7] {
    let row = |left: &str, right: &str| format!("{left}{right:>0$}", columns - left.chars().count());
    [
        (row("Talonario N° 1", "20/12 12:41"), true),
        ("Cliente: Cliente 1".into(), false),
        ("-".repeat(columns), false),
        (row(" 1  Silpancho", "Bs 35,00"), false),
        ("-".repeat(columns), false),
        (row("TOTAL", "Bs 35,00"), true),
        ("Atendido por: Ana".into(), false),
    ]
}

fn code(answer: &(u16, Value)) -> (u16, &str) {
    (answer.0, answer.1["error"]["code"].as_str().unwrap_or("none"))
}

fn numbers(day: &Value) -> Vec<i64> {
    day["orders"].as_array().unwrap().iter().map(|order| order["number"].as_i64().unwrap()).collect()
}

// --- 2.3 the lines ---

#[tokio::test]
async fn a_ticket_is_its_lines_with_the_width_that_is_set_now() {
    let desk = Desk::open().await;
    let path = format!("/api/orders/{}/ticket", desk.register(1).await);
    desk.time.set("2026-12-22T09:00:00");
    assert_eq!(desk.get(&path).await, (200, ticket_on(80, 48)));
    desk.choose_paper(58).await;
    assert_eq!(desk.get(&path).await, (200, ticket_on(58, 32)));
}

#[tokio::test]
async fn reading_a_ticket_records_and_announces_nothing() {
    let mut desk = Desk::open().await;
    let id = desk.register(1).await;
    desk.announced();
    let before = desk.history().await;
    assert_eq!(desk.get(&format!("/api/orders/{id}/ticket")).await.0, 200);
    assert_eq!(desk.history().await, before);
    assert_eq!(desk.announced(), [""; 0]);
}

#[tokio::test]
async fn an_unknown_order_has_no_ticket() {
    let desk = Desk::open().await;
    assert_eq!(code(&desk.get("/api/orders/999/ticket").await), (404, "order_not_found"));
    assert_eq!(code(&desk.get("/api/orders/x/ticket").await), (400, "bad_request"));
}

// --- 3.4 the PDF ---

#[tokio::test]
async fn a_pdf_is_saved_where_it_was_asked_whatever_ending_was_typed() {
    let desk = Desk::open().await;
    let path = format!("/api/orders/{}/ticket/pdf", desk.register(1).await);
    for (typed, name) in [("talonario-2026-12-20-N1.pdf", "talonario-2026-12-20-N1.pdf"), ("carla", "carla.pdf")] {
        let answer = desk.send(&path, json!({ "path": desk.place(typed) })).await;
        assert_eq!(answer, (201, json!({ "file": name })));
        assert!(std::fs::read(desk.place(name)).unwrap().starts_with(b"%PDF-"));
    }
    assert_eq!(desk.world.files(), ["carla.pdf", "talonario-2026-12-20-N1.pdf"]);
}

#[tokio::test]
async fn a_pdf_is_recorded_and_not_announced() {
    let mut desk = Desk::open().await;
    let path = format!("/api/orders/{}/ticket/pdf", desk.register(1).await);
    desk.announced();
    assert_eq!(desk.send(&path, json!({ "path": desk.place("a.pdf") })).await.0, 201);
    assert_eq!(desk.recorded("pdf_saved").await, 1);
    assert_eq!(desk.announced(), [""; 0]);
}

#[tokio::test]
async fn nobody_saves_a_pdf_without_being_the_current_user() {
    let desk = Desk::open().await;
    let path = format!("/api/orders/{}/ticket/pdf", desk.register(1).await);
    let body = json!({ "path": desk.place("a.pdf") });
    let answer = request_with(&desk.running, "POST", &path, Some(body), &[]).await;
    assert_eq!(code(&answer), (403, "session_required"));
    assert_eq!(desk.world.files(), [""; 0]);
    assert_eq!(desk.recorded("pdf_saved").await, 0);
}

#[tokio::test]
async fn a_refused_pdf_says_why() {
    let desk = Desk::open().await;
    let id = desk.register(1).await;
    assert_eq!(desk.refused(999, json!(desk.place("a.pdf"))).await, (404, "order_not_found".into()));
    for path in [json!(null), json!(""), json!("a.pdf")] {
        assert_eq!(desk.refused(id, path.clone()).await, (400, "bad_request".into()), "{path}");
    }
    let missing = desk.place("missing").join("a.pdf");
    assert_eq!(desk.refused(id, json!(missing)).await, (409, "ticket_pdf_failed".into()));
}

#[tokio::test]
async fn a_refused_pdf_leaves_the_folder_as_it_was_and_is_not_recorded() {
    let desk = Desk::open().await;
    let id = desk.register(1).await;
    std::fs::write(desk.place("carla.pdf"), "old").unwrap();
    assert_eq!(desk.refused(id, json!(desk.place("carla"))).await, (409, "ticket_pdf_failed".into()));
    assert_eq!(desk.world.files(), ["carla.pdf"]);
    assert_eq!(std::fs::read_to_string(desk.place("carla.pdf")).unwrap(), "old");
    assert_eq!(desk.recorded("pdf_saved").await, 0);
}

// --- 4.2 the numbers of a day ---

#[tokio::test]
async fn without_a_day_it_is_the_current_business_day() {
    let desk = Desk::open().await;
    desk.register(1).await;
    desk.time.set("2026-12-21T02:00:00");
    let late = desk.register(2).await;
    let (_, late) = desk.get(&format!("/api/orders/{late}")).await;
    let (_, day) = desk.get("/api/tickets").await;
    assert_eq!((&day["businessDay"], &day["today"]), (&json!("2026-12-20"), &json!("2026-12-20")));
    assert_eq!((numbers(&day), &day["missing"], &day["orders"][1]), (vec![1, 2], &json!([]), &late));
}

#[tokio::test]
async fn the_next_business_day_starts_without_orders() {
    let desk = Desk::open().await;
    desk.register(1).await;
    desk.time.set("2026-12-21T04:00:00");
    let empty = json!({ "businessDay": "2026-12-21", "today": "2026-12-21", "orders": [], "missing": [] });
    assert_eq!(desk.get("/api/tickets").await, (200, empty));
}

#[tokio::test]
async fn any_day_can_be_asked_for_and_says_what_is_missing() {
    let desk = Desk::open().await;
    for n in 1..=5 {
        desk.register(n).await;
    }
    let skip = "UPDATE orders SET daily_number = daily_number + 3 WHERE daily_number > 2";
    desk.running.db.call(move |conn| conn.execute(skip, [])).await.unwrap();
    desk.time.set("2026-12-22T09:00:00");
    let (_, past) = desk.get("/api/tickets?day=2026-12-20").await;
    assert_eq!((&past["businessDay"], &past["today"]), (&json!("2026-12-20"), &json!("2026-12-22")));
    assert_eq!((numbers(&past), &past["missing"]), (vec![1, 2, 6, 7, 8], &json!([{ "from": 3, "to": 5 }])));
}

#[tokio::test]
async fn a_later_day_has_no_orders() {
    let desk = Desk::open().await;
    desk.register(1).await;
    let (status, later) = desk.get("/api/tickets?day=2027-01-01").await;
    assert_eq!((status, &later["businessDay"], numbers(&later)), (200, &json!("2027-01-01"), vec![]));
}

#[tokio::test]
async fn what_is_not_a_date_is_refused() {
    let desk = Desk::open().await;
    for day in ["day=2026-02-30", "day=ayer", "day=", "dia=2026-12-20"] {
        assert_eq!(code(&desk.get(&format!("/api/tickets?{day}")).await), (400, "bad_request"), "{day}");
    }
}
