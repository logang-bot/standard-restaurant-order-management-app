//! orders spec: the rules, without HTTP.

mod common;

use std::sync::atomic::{AtomicUsize, Ordering};

use backend::db::{self, Db, MIGRATIONS};
use backend::employees::{self, EmployeeChanges, EmployeeError};
use backend::menu::{self, ItemChanges, NewCategory, NewItem};
use backend::orders::{
    self, Match, NewLine, NewOrder, Order, OrderEdit, OrderError, PdfSaved, Saved, Service, Status,
};
use common::SetTime;
use rusqlite::Connection;
use rusqlite::types::Value;
use serde_json::json;

type Result<T> = std::result::Result<T, OrderError>;

const ANA: i64 = 1;
const LUIS: i64 = 2;

/// *Platos*: silpancho at Bs 35,00, chairo at Bs 18,00 and pique at Bs 60,00.
/// *Bebidas*: api at Bs 6,50.
const SILPANCHO: i64 = 1;
const CHAIRO: i64 = 2;
const PIQUE: i64 = 3;
const API: i64 = 4;
const PLATOS: i64 = 1;

/// The way of an order that nobody cancels.
const STEPS: [Status; 4] = [Status::New, Status::Preparing, Status::Ready, Status::Delivered];

/// A menu and two employees in a real database, at a time the test sets.
struct Fixture {
    _tmp: tempfile::TempDir,
    conn: Connection,
    time: SetTime,
}

impl Fixture {
    fn new() -> Self {
        let tmp = tempfile::tempdir().unwrap();
        let conn = db::open_and_migrate(tmp.path(), MIGRATIONS).unwrap();
        // Directly: the rules want a manager first, and these need none.
        conn.execute_batch(
            "INSERT INTO employees (name, name_key, role)
             VALUES ('Ana', 'ana', 'receptionist'), ('Luis', 'luis', 'receptionist');",
        )
        .unwrap();
        let time = SetTime::new("2026-12-26T12:00:00");
        let mut fixture = Self { _tmp: tmp, conn, time };
        fixture.menu(|tx| {
            for (name, color) in [("Platos", "orange"), ("Bebidas", "blue")] {
                menu::create_category(tx, NewCategory { name: name.into(), color: color.into() })?;
            }
            Ok(0)
        });
        for (category_id, name, price_centavos) in
            [(PLATOS, "Silpancho", 3500), (PLATOS, "Chairo", 1800), (PLATOS, "Pique macho", 6000), (2, "Api", 650)]
        {
            fixture.add_item(category_id, name, price_centavos);
        }
        fixture
    }

    fn menu(&mut self, change: impl FnOnce(&Connection) -> std::result::Result<i64, menu::MenuError>) -> i64 {
        menu::write(&mut self.conn, self.time.clock().today(), change).unwrap().0
    }

    fn add_item(&mut self, category_id: i64, name: &str, price_centavos: i64) -> i64 {
        let today = self.time.clock().today();
        let new = NewItem { name: name.into(), category_id, price_centavos, ..Default::default() };
        self.menu(|tx| menu::create_item(tx, new, today))
    }

    fn change_item(&mut self, id: i64, changes: ItemChanges) {
        let today = self.time.clock().today();
        self.menu(|tx| menu::update_item(tx, id, changes, today));
    }

    fn set_price(&mut self, id: i64, price: i64) {
        self.change_item(id, ItemChanges { price_centavos: Some(price), ..Default::default() });
    }

    /// The total at today's prices, as the order bar shows it.
    fn total(&self, lines: &[NewLine]) -> i64 {
        let menu = menu::load(&self.conn, self.time.clock().today()).unwrap();
        let price = |id| menu.items.iter().find(|item| item.id == id).map_or(0, |item| item.price_centavos);
        lines.iter().map(|line| line.quantity * price(line.item_id)).sum()
    }

    /// A request as the order bar would send it, with a key of its own.
    fn order(&self, customer: &str, dishes: &[(i64, i64)]) -> NewOrder {
        static KEYS: AtomicUsize = AtomicUsize::new(1);
        let lines = lines(dishes);
        NewOrder {
            idempotency_key: format!("{:032x}", KEYS.fetch_add(1, Ordering::Relaxed)),
            customer_name: customer.into(),
            service: Service::DineIn,
            total_centavos: self.total(&lines),
            lines,
            confirmed_duplicate_id: None,
        }
    }

    /// An order that looks like no other one of the test.
    fn unique_order(&self) -> NewOrder {
        static NUMBERS: AtomicUsize = AtomicUsize::new(1);
        let n = NUMBERS.fetch_add(1, Ordering::Relaxed) as i64;
        self.order(&format!("Cliente {n}"), &[(API, n % 99 + 1), (CHAIRO, n / 99 + 1)])
    }

    fn sell_out(&mut self, id: i64) {
        self.change_item(id, ItemChanges { sold_out: Some(true), ..Default::default() });
    }

    /// Sends every request at the same moment.
    async fn register_together(self, requests: Vec<NewOrder>) -> Vec<Result<Saved>> {
        let db = Db::new(self.conn);
        let tasks: Vec<_> = requests
            .into_iter()
            .map(|new| {
                let (db, clock) = (db.clone(), self.time.clock());
                tokio::spawn(async move {
                    db.call(move |conn| Ok(orders::register(conn, &clock, ANA, new))).await.unwrap()
                })
            })
            .collect();
        let mut results = Vec::new();
        for task in tasks {
            results.push(task.await.unwrap());
        }
        results
    }

    /// Registers as *Ana*, and checks that a refusal leaves the tables as they
    /// were.
    fn try_register(&mut self, new: NewOrder) -> Result<Saved> {
        self.unless_refused(|conn, time| orders::register(conn, &time.clock(), ANA, new))
    }

    fn register(&mut self, new: NewOrder) -> Order {
        let saved = self.try_register(new).unwrap();
        assert!(saved.changed);
        saved.order
    }

    fn unless_refused<T>(&mut self, change: impl FnOnce(&mut Connection, &SetTime) -> Result<T>) -> Result<T> {
        let before = dump(&self.conn);
        let result = change(&mut self.conn, &self.time);
        if result.is_err() {
            assert_eq!(dump(&self.conn), before, "a refusal changes nothing");
        }
        result
    }

    /// Registers an order that looks like no other one.
    fn registered(&mut self) -> Order {
        let new = self.unique_order();
        self.register(new)
    }

    /// Registers an order at a time, with a number and a name.
    fn numbered(&mut self, local: &str, number: i64, customer: &str) -> i64 {
        self.time.set(local);
        let new = NewOrder { customer_name: customer.into(), ..self.unique_order() };
        // They can have the name of another one.
        let id = match self.try_register(new.clone()) {
            Err(OrderError::Duplicate { order, .. }) => {
                self.register(NewOrder { confirmed_duplicate_id: Some(order.id), ..new }).id
            }
            saved => saved.unwrap().order.id,
        };
        self.conn.execute("UPDATE orders SET daily_number = ?2 WHERE id = ?1", (id, number)).unwrap();
        id
    }

    /// The numbers of the orders that a search finds, with their names, and
    /// whether there are more.
    fn found(&self, text: &str) -> (Vec<(i64, String)>, bool) {
        let found = orders::search(&self.conn, self.time.clock().moment(), text).unwrap();
        (found.orders.into_iter().map(|order| (order.number, order.customer_name)).collect(), found.more)
    }

    /// Undoes as *Luis*.
    fn undo(&mut self, id: i64) -> Result<Saved> {
        self.unless_refused(|conn, time| orders::undo(conn, &time.clock(), LUIS, id))
    }

    /// Edits as *Luis*.
    fn edit(&mut self, id: i64, edit: OrderEdit) -> Result<Saved> {
        self.unless_refused(|conn, time| orders::edit(conn, &time.clock(), LUIS, id, edit))
    }

    /// Moves as *Luis*.
    fn move_to(&mut self, id: i64, to: Status) -> Result<Saved> {
        self.unless_refused(|conn, time| orders::move_to(conn, &time.clock(), LUIS, id, to))
    }

    /// Undoes the move that led to `from`, as *Luis*.
    fn undo_move(&mut self, id: i64, from: Status) -> Result<Saved> {
        self.unless_refused(|conn, time| orders::undo_move(conn, &time.clock(), LUIS, id, from))
    }

    /// Cancels as *Luis*.
    fn cancel(&mut self, id: i64, reason: &str) -> Result<Saved> {
        self.unless_refused(|conn, time| orders::cancel(conn, &time.clock(), LUIS, id, reason))
    }

    /// Records a PDF of its ticket, as *Luis*.
    fn save_pdf(&mut self, id: i64) -> Result<()> {
        let saved = PdfSaved { order: id, employee: LUIS };
        self.unless_refused(|conn, time| orders::record_pdf(conn, &time.clock(), saved))
    }

    /// Takes a new order to a status, step by step.
    fn bring_to(&mut self, id: i64, status: Status) -> Order {
        match status {
            Status::Cancelled => _ = self.cancel(id, "El cliente se fue").unwrap(),
            _ => {
                for step in STEPS.into_iter().skip(1) {
                    if self.saved(id).status != status {
                        self.move_to(id, step).unwrap();
                    }
                }
            }
        }
        let order = self.saved(id);
        assert_eq!(order.status, status);
        order
    }

    /// The order's history: what happened, who did it, and the status before
    /// and after it.
    fn events(&self, id: i64) -> Vec<(String, i64, Option<Status>, Status)> {
        self.conn
            .prepare("SELECT kind, employee_id, from_status, to_status FROM order_events WHERE order_id = ?1 ORDER BY id")
            .unwrap()
            .query_map([id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)))
            .unwrap()
            .map(std::result::Result::unwrap)
            .collect()
    }

    /// The kinds of its events.
    fn kinds(&self, id: i64) -> Vec<String> {
        self.events(id).into_iter().map(|(kind, ..)| kind).collect()
    }

    /// The order's history: what happened, who did it, and the version after it.
    fn history(&self, id: i64) -> Vec<(String, i64, i64)> {
        self.conn
            .prepare("SELECT kind, employee_id, version FROM order_events WHERE order_id = ?1 ORDER BY id")
            .unwrap()
            .query_map([id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
            .unwrap()
            .map(std::result::Result::unwrap)
            .collect()
    }

    /// The numbers of the orders that are listed, with their business day.
    fn listed(&self) -> Vec<(i64, String)> {
        let list = orders::list(&self.conn, self.time.clock().moment()).unwrap();
        list.orders.into_iter().map(|order| (order.number, order.business_day.to_string())).collect()
    }

    /// What the database has for the order now.
    fn saved(&self, id: i64) -> Order {
        orders::find(&self.conn, id).unwrap()
    }
}

/// Every stored value of the order tables.
fn dump(conn: &Connection) -> Vec<String> {
    let mut rows = Vec::new();
    for table in ["orders", "order_lines", "order_events"] {
        let mut statement = conn.prepare(&format!("SELECT * FROM {table} ORDER BY rowid")).unwrap();
        let columns = statement.column_count();
        let mut found = statement.query([]).unwrap();
        while let Some(row) = found.next().unwrap() {
            let values: Vec<Value> = (0..columns).map(|i| row.get(i).unwrap()).collect();
            rows.push(format!("{table} {values:?}"));
        }
    }
    rows
}

fn lines(dishes: &[(i64, i64)]) -> Vec<NewLine> {
    dishes.iter().map(|&(item_id, quantity)| NewLine { item_id, quantity, note: String::new() }).collect()
}

fn with_note(mut order: NewOrder, line: usize, note: &str) -> NewOrder {
    order.lines[line].note = note.into();
    order
}

/// An edit that changes nothing.
fn edit_of(order: &Order) -> OrderEdit {
    OrderEdit {
        version: order.version,
        customer_name: order.customer_name.clone(),
        service: order.service,
        lines: order
            .lines
            .iter()
            .map(|line| NewLine { item_id: line.item_id, quantity: line.quantity, note: line.note.clone() })
            .collect(),
        total_centavos: order.total_centavos,
    }
}

/// The dishes of an order: which, how many, and at what price.
fn dishes(order: &Order) -> Vec<(i64, i64, i64)> {
    order.lines.iter().map(|line| (line.item_id, line.quantity, line.unit_price_centavos)).collect()
}

macro_rules! refused {
    ($result:expr, $error:pat, $why:expr) => {
        match $result {
            Ok(_) => panic!("accepted: {}", $why),
            Err(err) => assert!(matches!(err, $error), "{}: {err:?}", $why),
        }
    };
}

// --- 2.2 content ---

#[test]
fn an_order_is_saved_with_its_content_total_and_author() {
    let mut f = Fixture::new();
    let mut new = f.order("  Carla ", &[(SILPANCHO, 2), (API, 1)]);
    new.service = Service::Takeaway;
    let new = with_note(new, 0, "  uno sin cebolla ");
    let order = f.register(new);

    assert_eq!(
        serde_json::to_value(&order).unwrap(),
        json!({
            "id": 1,
            "businessDay": "2026-12-26",
            "number": 1,
            "customerName": "Carla",
            "service": "takeaway",
            "status": "new",
            "undone": false,
            "cancelReason": null,
            "finishedAt": null,
            "version": 1,
            "totalCentavos": 7650,
            "createdAt": f.time.clock().moment().at,
            "createdBy": { "id": ANA, "name": "Ana" },
            "lines": [
                { "itemId": SILPANCHO, "name": "Silpancho", "unitPriceCentavos": 3500, "quantity": 2, "note": "uno sin cebolla" },
                { "itemId": API, "name": "Api", "unitPriceCentavos": 650, "quantity": 1, "note": "" },
            ],
        })
    );
    assert_eq!(f.saved(order.id), order, "the returned order is the saved one");

    let event: (i64, String, Option<String>, String, i64, String, String, i64) = f
        .conn
        .query_row(
            "SELECT order_id, kind, from_status, to_status, version, customer_name, service, employee_id
             FROM order_events",
            [],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?, r.get(6)?, r.get(7)?)),
        )
        .unwrap();
    let text = |s: &str| s.to_owned();
    assert_eq!(event, (1, text("registered"), None, text("new"), 1, text("Carla"), text("takeaway"), ANA));
}

#[test]
fn each_limit_is_accepted_and_one_beyond_it_is_not() {
    let mut f = Fixture::new();
    let many: Vec<(i64, i64)> = (0..51).map(|n| (f.add_item(PLATOS, &format!("Plato {n}"), 100), 1)).collect();

    // Accented letters count as one character.
    let accepted = [
        f.order("C", &[(API, 1)]),
        f.order(&"ñ".repeat(40), &[(SILPANCHO, 99)]),
        f.order("Fernando", &many[..50]),
        with_note(f.order("Rosa", &[(CHAIRO, 1)]), 0, &"á".repeat(80)),
    ];
    for new in accepted {
        f.register(new);
    }

    let refusals = [
        ("no name", f.order("", &[(PIQUE, 1)])),
        ("only spaces", f.order("  \u{a0} ", &[(PIQUE, 1)])),
        ("a name of 41", f.order(&"ñ".repeat(41), &[(PIQUE, 1)])),
        ("no lines", f.order("Luz", &[])),
        ("51 lines", f.order("Luz", &many)),
        ("a quantity of 0", f.order("Luz", &[(PIQUE, 0)])),
        ("a negative quantity", f.order("Luz", &[(PIQUE, -1)])),
        ("a quantity of 100", f.order("Luz", &[(PIQUE, 100)])),
        ("a note of 81", with_note(f.order("Luz", &[(PIQUE, 1)]), 0, &"á".repeat(81))),
        ("the same dish twice", f.order("Luz", &[(PIQUE, 1), (API, 1), (PIQUE, 1)])),
    ];
    for (why, new) in refusals {
        refused!(f.try_register(new), OrderError::Invalid(_), why);
    }
}

#[test]
fn a_request_has_to_say_everything_and_nothing_else() {
    let whole = json!({
        "idempotencyKey": "0".repeat(32),
        "customerName": "Carla",
        "service": "dine_in",
        "lines": [{ "itemId": 1, "quantity": 1 }],
        "totalCentavos": 3500,
    });
    let parsed: NewOrder = serde_json::from_value(whole.clone()).unwrap();
    assert_eq!((parsed.lines[0].note.as_str(), parsed.confirmed_duplicate_id), ("", None));

    for field in ["idempotencyKey", "customerName", "service", "lines", "totalCentavos"] {
        let mut without = whole.clone();
        without.as_object_mut().unwrap().remove(field);
        assert!(serde_json::from_value::<NewOrder>(without).is_err(), "without {field}");
    }
    for (field, wrong) in [("service", json!("delivery")), ("service", json!(null)), ("employeeId", json!(2))] {
        let mut with = whole.clone();
        with[field] = wrong;
        assert!(serde_json::from_value::<NewOrder>(with.clone()).is_err(), "{with}");
    }
    for quantity in [json!(1.5), json!("2"), json!(null)] {
        let mut with = whole.clone();
        with["lines"][0]["quantity"] = quantity;
        assert!(serde_json::from_value::<NewOrder>(with.clone()).is_err(), "{with}");
    }
}

#[test]
fn a_later_change_of_the_menu_leaves_the_order_as_it_was() {
    let mut f = Fixture::new();
    let new = f.order("Carla", &[(SILPANCHO, 2)]);
    let order = f.register(new);
    f.change_item(
        SILPANCHO,
        ItemChanges {
            name: Some("Silpancho cochabambino".into()),
            price_centavos: Some(4000),
            active: Some(false),
            ..Default::default()
        },
    );
    assert_eq!(f.saved(order.id), order);
    assert_eq!((order.lines[0].name.as_str(), order.total_centavos), ("Silpancho", 7000));
}

#[test]
fn a_total_the_user_did_not_see_is_refused() {
    let mut f = Fixture::new();
    let new = f.order("Carla", &[(SILPANCHO, 1)]);
    f.set_price(SILPANCHO, 4000);
    refused!(f.try_register(new.clone()), OrderError::TotalChanged, "the old price");
    assert_eq!(f.register(NewOrder { total_centavos: 4000, ..new }).total_centavos, 4000);
}

// --- 2.3 daily number ---

#[test]
fn numbers_start_at_1_each_business_day() {
    let mut f = Fixture::new();
    for (local, number, day) in [
        ("2026-12-26T12:00:00", 1, "2026-12-26"),
        ("2026-12-26T12:00:00", 2, "2026-12-26"),
        ("2026-12-26T23:50:00", 3, "2026-12-26"),
        ("2026-12-27T00:30:00", 4, "2026-12-26"),
        ("2026-12-27T03:59:59.999", 5, "2026-12-26"),
        ("2026-12-27T04:00:00", 1, "2026-12-27"),
        ("2026-12-27T04:00:01", 2, "2026-12-27"),
    ] {
        f.time.set(local);
        let new = f.unique_order();
        let order = f.register(new);
        assert_eq!((order.number, order.business_day.to_string().as_str()), (number, day), "{local}");
    }
}

#[test]
fn a_refused_order_uses_no_number() {
    let mut f = Fixture::new();
    let new = f.unique_order();
    assert_eq!(f.register(new).number, 1);
    let new = f.unique_order();
    let wrong = NewOrder { total_centavos: 1, ..new.clone() };
    refused!(f.try_register(wrong), OrderError::TotalChanged, "a wrong total");
    assert_eq!(f.register(new).number, 2);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn orders_sent_together_get_every_number_once() {
    let f = Fixture::new();
    let requests = (0..20).map(|_| f.unique_order()).collect();
    let mut numbers: Vec<i64> =
        f.register_together(requests).await.into_iter().map(|saved| saved.unwrap().order.number).collect();
    numbers.sort();
    assert_eq!(numbers, (1..=20).collect::<Vec<_>>());
}

// --- 2.4 the same request again ---

#[test]
fn the_same_request_again_gives_the_saved_order() {
    let mut f = Fixture::new();
    let new = with_note(f.order("Carla", &[(SILPANCHO, 2), (API, 1)]), 1, "sin hielo");
    let order = f.register(new.clone());
    let before = dump(&f.conn);

    let again = |f: &mut Fixture, new: NewOrder, when: &str| {
        let saved = f.try_register(new).unwrap();
        assert!(!saved.changed, "{when}");
        assert_eq!(saved.order, order, "{when}");
        assert_eq!(dump(&f.conn), before, "{when}");
    };
    again(&mut f, new.clone(), "at once");
    again(&mut f, NewOrder { customer_name: " Carla ".into(), ..new.clone() }, "with spaces");
    f.set_price(SILPANCHO, 4000);
    again(&mut f, new.clone(), "after a price changed");
    again(&mut f, NewOrder { total_centavos: 8650, ..new.clone() }, "with the total at the new price");
    f.sell_out(API);
    again(&mut f, new.clone(), "after a dish sold out");
    f.time.set("2026-12-27T12:00:00");
    again(&mut f, new, "on the next day");
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn the_same_request_sent_together_is_saved_once() {
    let f = Fixture::new();
    let new = f.order("Carla", &[(SILPANCHO, 2)]);
    let results = f.register_together(vec![new; 10]).await;
    let saved: Vec<Saved> = results.into_iter().map(Result::unwrap).collect();
    assert_eq!(saved.iter().filter(|saved| saved.changed).count(), 1);
    assert!(saved.iter().all(|other| other.order == saved[0].order));
}

#[test]
fn the_same_key_with_other_content_is_refused_with_the_saved_order() {
    let mut f = Fixture::new();
    let new = f.order("Carla", &[(SILPANCHO, 2), (API, 1)]);
    let order = f.register(new.clone());
    let changed = |change: &dyn Fn(&mut NewOrder)| {
        let mut new = new.clone();
        change(&mut new);
        new
    };
    for (what, other) in [
        ("the name", changed(&|new| new.customer_name = "carla".into())),
        ("the service", changed(&|new| new.service = Service::Takeaway)),
        ("a quantity", changed(&|new| new.lines[0].quantity = 3)),
        ("a note", changed(&|new| new.lines[0].note = "sin cebolla".into())),
        ("one dish less", changed(&|new| new.lines.truncate(1))),
        ("another dish", changed(&|new| new.lines.push(NewLine { item_id: CHAIRO, quantity: 1, note: "".into() }))),
    ] {
        match f.try_register(other) {
            Err(OrderError::KeyUsed(saved)) => assert_eq!(*saved, order, "{what}"),
            other => panic!("{what}: {other:?}"),
        }
    }
}

#[test]
fn a_malformed_key_is_refused() {
    let mut f = Fixture::new();
    for key in ["", "abc", &"0".repeat(31), &"0".repeat(33), &"g".repeat(32), &"ñ".repeat(16)] {
        let new = NewOrder { idempotency_key: key.into(), ..f.unique_order() };
        refused!(f.try_register(new), OrderError::Invalid(_), key);
    }
}

// --- 2.5 availability ---

#[test]
fn only_dishes_that_are_visible_and_not_sold_out_can_be_ordered() {
    let mut f = Fixture::new();
    f.change_item(PIQUE, ItemChanges { active: Some(false), ..Default::default() });
    let new = f.order("Carla", &[(API, 1), (PIQUE, 1)]);
    refused!(f.try_register(new), OrderError::ItemUnavailable, "a hidden dish");

    f.sell_out(CHAIRO);
    let new = f.order("Carla", &[(API, 1), (CHAIRO, 1)]);
    refused!(f.try_register(new.clone()), OrderError::ItemUnavailable, "sold out today");
    f.time.set("2026-12-27T03:59:00");
    refused!(f.try_register(new.clone()), OrderError::ItemUnavailable, "still the same business day");
    f.time.set("2026-12-27T04:00:00");
    f.register(new);

    // The menu's rules don't let a visible dish be in a hidden category.
    f.conn.execute("UPDATE categories SET active = 0 WHERE id = ?1", [PLATOS]).unwrap();
    let new = f.order("Luz", &[(SILPANCHO, 1)]);
    refused!(f.try_register(new), OrderError::ItemUnavailable, "a hidden category");
}

#[test]
fn an_unknown_dish_is_not_found() {
    let mut f = Fixture::new();
    let new = f.order("Carla", &[(API, 1), (999, 1)]);
    refused!(f.try_register(new), OrderError::ItemNotFound, "item 999");
}

#[test]
fn a_dish_that_is_unavailable_is_said_before_a_price_that_changed() {
    let mut f = Fixture::new();
    let new = f.order("Carla", &[(API, 1), (CHAIRO, 1)]);
    f.set_price(API, 700);
    f.sell_out(CHAIRO);
    refused!(f.try_register(new), OrderError::ItemUnavailable, "both");
}

// --- 2.6 duplicates ---

macro_rules! duplicate_of {
    ($result:expr, $order:expr, $matched:expr, $why:expr) => {
        match $result {
            Err(OrderError::Duplicate { order, matched }) => {
                assert_eq!((order.id, matched), ($order.id, $matched), "{}", $why);
                assert_eq!(*order, $order, "{}", $why);
            }
            other => panic!("{}: {other:?}", $why),
        }
    };
}

#[test]
fn the_same_dishes_in_the_same_quantities_are_a_duplicate() {
    let mut f = Fixture::new();
    let new = f.order("José", &[(SILPANCHO, 2), (API, 1)]);
    let first = f.register(new);

    let mut same = with_note(f.order("Luz", &[(API, 1), (SILPANCHO, 2)]), 0, "sin hielo");
    same.service = Service::Takeaway;
    duplicate_of!(f.try_register(same), first, Match::Items, "another order, note and service");

    for dishes in [&[(SILPANCHO, 3), (API, 1)][..], &[(SILPANCHO, 2)], &[(SILPANCHO, 2), (API, 1), (CHAIRO, 1)], &[(SILPANCHO, 1), (API, 2)]] {
        let new = f.order(&format!("Cliente de {dishes:?}"), dishes);
        f.register(new);
    }
}

#[test]
fn the_same_name_is_a_duplicate_whatever_its_case_and_accents() {
    let mut f = Fixture::new();
    let new = f.order("José  María", &[(SILPANCHO, 2)]);
    let first = f.register(new);
    let same = f.order("jose maria", &[(API, 1)]);
    duplicate_of!(f.try_register(same), first, Match::Customer, "only the name");
    let both = f.order("JOSÉ MARÍA", &[(SILPANCHO, 2)]);
    duplicate_of!(f.try_register(both), first, Match::Items, "the dishes win when both match");
}

#[test]
fn the_newest_match_is_the_one_reported() {
    let mut f = Fixture::new();
    let new = f.order("Carla", &[(SILPANCHO, 1)]);
    f.register(new);
    let new = f.order("Luz", &[(API, 3)]);
    let newest = f.register(new);
    let new = f.unique_order();
    f.register(new);
    let both = f.order("Carla", &[(API, 3)]);
    duplicate_of!(f.try_register(both), newest, Match::Items, "the dishes of the second");
    let new = f.order("Luz", &[(SILPANCHO, 1)]);
    duplicate_of!(f.try_register(new), newest, Match::Customer, "the name of the second");
}

#[test]
fn an_order_counts_for_less_than_the_window() {
    let mut f = Fixture::new();
    f.time.set("2026-12-26T12:00:00");
    let new = f.order("Carla", &[(SILPANCHO, 1)]);
    let first = f.register(new);
    let again = f.order("Carla", &[(SILPANCHO, 1)]);
    f.time.set("2026-12-26T12:14:59.999");
    duplicate_of!(f.try_register(again.clone()), first, Match::Items, "just before 15 minutes");
    f.time.set("2026-12-26T12:15:00");
    f.register(again);
}

#[test]
fn an_order_of_the_previous_business_day_still_counts() {
    let mut f = Fixture::new();
    f.time.set("2026-12-27T03:55:00");
    let new = f.order("Carla", &[(SILPANCHO, 1)]);
    let first = f.register(new);
    f.time.set("2026-12-27T04:02:00");
    let new = f.order("Carla", &[(API, 1)]);
    duplicate_of!(f.try_register(new), first, Match::Customer, "across 04:00");
}

#[test]
fn undone_and_cancelled_orders_are_not_duplicates() {
    let mut f = Fixture::new();
    for cancelled in ["undone = 1", "cancel_reason = 'x'"] {
        let new = f.order("Carla", &[(SILPANCHO, 1)]);
        let order = f.register(new);
        f.conn
            .execute(&format!("UPDATE orders SET status = 'cancelled', {cancelled} WHERE id = ?1"), [order.id])
            .unwrap();
    }
    let new = f.order("Carla", &[(SILPANCHO, 1)]);
    f.register(new);
}

#[test]
fn an_order_from_the_future_counts_as_recent() {
    let mut f = Fixture::new();
    f.time.set("2026-12-28T12:00:00");
    let new = f.order("Carla", &[(SILPANCHO, 1)]);
    let first = f.register(new);
    f.time.set("2026-12-26T12:00:00");
    let new = f.order("Carla", &[(API, 1)]);
    duplicate_of!(f.try_register(new), first, Match::Customer, "the clock was set back");
}

#[test]
fn a_confirmed_duplicate_and_older_ones_do_not_ask_again_and_a_newer_one_does() {
    let mut f = Fixture::new();
    let new = f.order("Carla", &[(SILPANCHO, 1)]);
    f.register(new);
    let mut new = f.order("Carla", &[(API, 1)]);
    let warned = f.try_register(new.clone()).unwrap_err();
    let OrderError::Duplicate { order, .. } = warned else { panic!("{warned:?}") };
    new.confirmed_duplicate_id = Some(order.id);
    let second = f.register(new);

    // Another window registers a third one while the dialog about the second is open.
    let mut late = f.order("Carla", &[(CHAIRO, 1)]);
    duplicate_of!(f.try_register(late.clone()), second, Match::Customer, "the newest");
    let mut other_window = f.order("Carla", &[(PIQUE, 1)]);
    other_window.confirmed_duplicate_id = Some(second.id);
    let third = f.register(other_window);
    late.confirmed_duplicate_id = Some(second.id);
    duplicate_of!(f.try_register(late.clone()), third, Match::Customer, "a newer one");
    late.confirmed_duplicate_id = Some(third.id);
    f.register(late);
}

// --- 3.1 undo ---

const NOT_NEW: [Status; 4] = [Status::Preparing, Status::Ready, Status::Delivered, Status::Cancelled];

#[test]
fn an_undone_order_keeps_its_number_and_lines_and_is_marked() {
    let mut f = Fixture::new();
    let order = f.registered();
    let undone = f.undo(order.id).unwrap();
    assert!(undone.changed);
    let finished_at = Some(order.created_at);
    assert_eq!(undone.order, Order { status: Status::Cancelled, undone: true, finished_at, ..order.clone() });
    assert_eq!(f.saved(order.id), undone.order);
    assert_eq!(f.history(order.id), [("registered".into(), ANA, 1), ("undone".into(), LUIS, 1)]);

    let next = f.order(&order.customer_name, &[(SILPANCHO, 1)]);
    assert_eq!(f.register(next).number, order.number + 1);
}

#[test]
fn an_order_can_be_undone_for_30_seconds() {
    let mut f = Fixture::new();
    for (local, in_time) in [("2026-12-26T12:00:30", true), ("2026-12-26T12:00:30.001", false), ("2026-12-26T12:00:31", false)] {
        f.time.set("2026-12-26T12:00:00");
        let order = f.registered();
        f.time.set(local);
        if in_time {
            f.undo(order.id).unwrap();
        } else {
            refused!(f.undo(order.id), OrderError::UndoExpired, local);
            assert_eq!(f.saved(order.id).status, Status::New);
        }
    }
}

#[test]
fn an_order_that_was_edited_or_moved_on_can_not_be_undone() {
    let mut f = Fixture::new();
    let order = f.registered();
    f.edit(order.id, OrderEdit { customer_name: "Otra".into(), ..edit_of(&order) }).unwrap();
    refused!(f.undo(order.id), OrderError::NotEditable, "edited");
    for status in NOT_NEW {
        let order = f.registered();
        f.bring_to(order.id, status);
        refused!(f.undo(order.id), OrderError::NotEditable, format!("{status:?}"));
    }
}

#[test]
fn undoing_twice_succeeds_and_is_recorded_once() {
    let mut f = Fixture::new();
    let order = f.registered();
    let first = f.undo(order.id).unwrap();
    f.time.set("2026-12-26T13:00:00");
    let second = f.undo(order.id).unwrap();
    assert_eq!((second.changed, second.order), (false, first.order));
    assert_eq!(f.history(order.id).len(), 2);
}

#[test]
fn an_unknown_order_is_not_found() {
    let mut f = Fixture::new();
    let order = f.registered();
    refused!(f.undo(999), OrderError::NotFound, "undo");
    refused!(f.edit(999, edit_of(&order)), OrderError::NotFound, "edit");
}

// --- 3.2 edit ---

#[test]
fn an_edit_changes_what_was_asked_and_keeps_the_rest() {
    let mut f = Fixture::new();
    f.time.set("2026-12-27T03:58:00");
    let new = with_note(f.order("Carla", &[(SILPANCHO, 2), (CHAIRO, 1)]), 1, "poco picante");
    let order = f.register(new);
    f.time.set("2026-12-27T04:05:00");

    let edit = OrderEdit {
        version: 1,
        customer_name: " Karla ".into(),
        service: Service::Takeaway,
        lines: vec![
            NewLine { item_id: SILPANCHO, quantity: 1, note: " sin cebolla ".into() },
            NewLine { item_id: API, quantity: 3, note: "".into() },
        ],
        total_centavos: 3500 + 3 * 650,
    };
    let edited = f.edit(order.id, edit).unwrap();
    assert!(edited.changed);
    let edited = edited.order;
    assert_eq!(f.saved(order.id), edited, "the returned order is the saved one");
    assert_eq!((edited.customer_name.as_str(), edited.service, edited.version), ("Karla", Service::Takeaway, 2));
    assert_eq!(dishes(&edited), [(SILPANCHO, 1, 3500), (API, 3, 650)]);
    assert_eq!((edited.lines[0].note.as_str(), edited.total_centavos), ("sin cebolla", 5450));
    let kept = |order: &Order| {
        (order.id, order.number, order.business_day, order.created_at, order.created_by.clone(), order.status)
    };
    assert_eq!(kept(&edited), kept(&order), "also after 04:00");

    assert_eq!(f.history(order.id), [("registered".into(), ANA, 1), ("edited".into(), LUIS, 2)]);
    let old: Vec<(i64, i64, String)> = f
        .conn
        .prepare("SELECT item_id, quantity, note FROM order_lines WHERE order_id = ?1 AND version = 1 ORDER BY position")
        .unwrap()
        .query_map([order.id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
        .unwrap()
        .map(std::result::Result::unwrap)
        .collect();
    assert_eq!(old, [(SILPANCHO, 2, "".into()), (CHAIRO, 1, "poco picante".into())], "what it was before");

    // The new name is the one compared with the next orders.
    let same = f.order("KARLA", &[(PIQUE, 1)]);
    duplicate_of!(f.try_register(same), edited, Match::Customer, "the edited name");
}

#[test]
fn an_edit_without_changes_is_accepted_and_changes_nothing() {
    let mut f = Fixture::new();
    let order = f.registered();
    let before = dump(&f.conn);
    f.set_price(API, 700);
    f.sell_out(CHAIRO);
    let edit = OrderEdit { customer_name: format!(" {} ", order.customer_name), ..edit_of(&order) };
    let saved = f.edit(order.id, edit).unwrap();
    assert_eq!((saved.changed, &saved.order), (false, &order));
    assert_eq!(dump(&f.conn), before);
}

/// An order of 1 *Silpancho*, and the edit that adds 2 *Api* to it.
fn one_to_add_api_to(f: &mut Fixture) -> (Order, OrderEdit) {
    let new = f.order("Carla", &[(SILPANCHO, 1)]);
    let order = f.register(new);
    let more = OrderEdit { lines: lines(&[(SILPANCHO, 1), (API, 2)]), total_centavos: 3500 + 2 * 650, ..edit_of(&order) };
    (order, more)
}

#[test]
fn an_edit_whose_answer_was_lost_can_be_sent_again() {
    let mut f = Fixture::new();
    let (order, more) = one_to_add_api_to(&mut f);
    let edited = f.edit(order.id, more.clone()).unwrap().order;
    let before = dump(&f.conn);
    f.set_price(SILPANCHO, 4000);
    f.sell_out(API);
    let again = f.edit(order.id, more).unwrap();
    assert_eq!((again.changed, &again.order), (false, &edited));
    assert_eq!(dump(&f.conn), before);
}

#[test]
fn an_edit_has_the_limits_of_an_order_and_no_duplicate_check() {
    let mut f = Fixture::new();
    let first = f.registered();
    let order = f.registered();
    for (why, edit) in [
        ("no name", OrderEdit { customer_name: " ".into(), ..edit_of(&order) }),
        ("no dishes", OrderEdit { lines: vec![], total_centavos: 0, ..edit_of(&order) }),
        ("a quantity of 100", OrderEdit { lines: lines(&[(API, 100)]), ..edit_of(&order) }),
        ("a dish twice", OrderEdit { lines: lines(&[(API, 1), (API, 1)]), ..edit_of(&order) }),
    ] {
        refused!(f.edit(order.id, edit), OrderError::Invalid(_), why);
    }
    f.edit(order.id, OrderEdit { version: 1, ..edit_of(&first) }).unwrap();
}

#[test]
fn the_first_request_is_recognised_after_an_edit() {
    let mut f = Fixture::new();
    let new = f.order("Carla", &[(SILPANCHO, 2)]);
    let order = f.register(new.clone());
    let edit = OrderEdit { customer_name: "Karla".into(), lines: lines(&[(API, 1)]), total_centavos: 650, ..edit_of(&order) };
    let edited = f.edit(order.id, edit).unwrap().order;

    let again = f.try_register(new.clone()).unwrap();
    assert_eq!((again.changed, &again.order), (false, &edited), "as it is now");
    let as_edited = NewOrder { customer_name: "Karla".into(), lines: lines(&[(API, 1)]), ..new };
    assert!(matches!(f.try_register(as_edited), Err(OrderError::KeyUsed(saved)) if *saved == edited));
}

// --- 3.3 when an order can be edited ---

#[test]
fn only_a_new_order_can_be_edited() {
    let mut f = Fixture::new();
    for status in NOT_NEW {
        let order = f.registered();
        f.bring_to(order.id, status);
        let edit = OrderEdit { customer_name: "Otra".into(), ..edit_of(&order) };
        refused!(f.edit(order.id, edit), OrderError::NotEditable, format!("{status:?}"));
        refused!(f.edit(order.id, edit_of(&order)), OrderError::NotEditable, format!("{status:?}, without changes"));
    }
    let order = f.registered();
    f.undo(order.id).unwrap();
    refused!(f.edit(order.id, edit_of(&order)), OrderError::NotEditable, "undone");
}

#[test]
fn an_edit_of_an_older_version_is_refused() {
    let mut f = Fixture::new();
    let order = f.registered();
    let edited = f.edit(order.id, OrderEdit { customer_name: "Otra".into(), ..edit_of(&order) }).unwrap().order;
    refused!(f.edit(order.id, edit_of(&order)), OrderError::Changed, "version 1 of 2");
    let from_later = OrderEdit { version: 3, customer_name: "Luz".into(), ..edit_of(&edited) };
    refused!(f.edit(order.id, from_later), OrderError::Changed, "version 3 of 2");
    f.sell_out(PIQUE);
    let both = OrderEdit { lines: lines(&[(PIQUE, 1)]), total_centavos: 1, ..edit_of(&order) };
    refused!(f.edit(order.id, both), OrderError::Changed, "said before what is wrong with its content");
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn of_two_edits_sent_together_one_is_saved() {
    let mut f = Fixture::new();
    let order = f.registered();
    let (db, clock) = (Db::new(f.conn), f.time.clock());
    let tasks: Vec<_> = ["Rosa", "Luz"]
        .into_iter()
        .map(|name| {
            let edit = OrderEdit { customer_name: name.into(), ..edit_of(&order) };
            let (db, clock, id) = (db.clone(), clock.clone(), order.id);
            tokio::spawn(async move {
                let result = db.call(move |conn| Ok(orders::edit(conn, &clock, LUIS, id, edit))).await.unwrap();
                (name, result)
            })
        })
        .collect();
    let mut saved = Vec::new();
    for task in tasks {
        match task.await.unwrap() {
            (name, Ok(_)) => saved.push(name.to_owned()),
            (_, Err(err)) => assert!(matches!(err, OrderError::Changed), "{err:?}"),
        }
    }
    let now = db.call(move |conn| Ok(orders::find(conn, order.id).unwrap())).await.unwrap();
    assert_eq!((saved, now.version), (vec![now.customer_name], 2));
}

// --- 3.4 prices and availability of an edit ---

#[test]
fn a_dish_of_the_order_keeps_its_price_and_an_added_one_has_todays() {
    let mut f = Fixture::new();
    let new = f.order("Carla", &[(SILPANCHO, 1)]);
    let order = f.register(new);
    let changes = ItemChanges { name: Some("Silpancho grande".into()), price_centavos: Some(4000), ..Default::default() };
    f.change_item(SILPANCHO, changes);

    let edit = |order: &Order, dishes: &[(i64, i64)], total| OrderEdit {
        lines: lines(dishes),
        total_centavos: total,
        ..edit_of(order)
    };
    let menu_price = edit(&order, &[(SILPANCHO, 2), (API, 1)], 8650);
    refused!(f.edit(order.id, menu_price), OrderError::TotalChanged, "the menu's price");
    let order = f.edit(order.id, edit(&order, &[(SILPANCHO, 2), (API, 1)], 7650)).unwrap().order;
    assert_eq!(dishes(&order), [(SILPANCHO, 2, 3500), (API, 1, 650)]);
    assert_eq!(order.lines[0].name, "Silpancho");

    let order = f.edit(order.id, edit(&order, &[(API, 1)], 650)).unwrap().order;
    let order = f.edit(order.id, edit(&order, &[(API, 1), (SILPANCHO, 1)], 4650)).unwrap().order;
    assert_eq!(dishes(&order), [(API, 1, 650), (SILPANCHO, 1, 4000)], "added again");
    assert_eq!(order.lines[1].name, "Silpancho grande");
}

#[test]
fn a_dish_that_ran_out_can_stay_or_go_down_but_not_up() {
    for how in ["sold out", "hidden"] {
        let mut f = Fixture::new();
        let new = f.order("Carla", &[(CHAIRO, 2)]);
        let mut order = f.register(new);
        match how {
            "hidden" => f.change_item(CHAIRO, ItemChanges { active: Some(false), ..Default::default() }),
            _ => f.sell_out(CHAIRO),
        }
        let edit = |order: &Order, chairo: i64, api: i64| {
            let dishes = [(CHAIRO, chairo), (API, api)];
            let used: Vec<_> = dishes.into_iter().filter(|(_, quantity)| *quantity > 0).collect();
            OrderEdit { lines: lines(&used), total_centavos: chairo * 1800 + api * 650, ..edit_of(order) }
        };
        order = f.edit(order.id, edit(&order, 2, 1)).unwrap().order;
        refused!(f.edit(order.id, edit(&order, 3, 1)), OrderError::ItemUnavailable, how);
        order = f.edit(order.id, edit(&order, 1, 1)).unwrap().order;
        refused!(f.edit(order.id, edit(&order, 2, 1)), OrderError::ItemUnavailable, format!("{how}, 1 now"));
        order = f.edit(order.id, edit(&order, 0, 1)).unwrap().order;
        refused!(f.edit(order.id, edit(&order, 1, 1)), OrderError::ItemUnavailable, format!("{how}, none now"));
    }
}

#[test]
fn an_edit_with_an_unknown_dish_is_not_found() {
    let mut f = Fixture::new();
    let order = f.registered();
    let edit = OrderEdit { lines: lines(&[(999, 1)]), ..edit_of(&order) };
    refused!(f.edit(order.id, edit), OrderError::ItemNotFound, "item 999");
}

// --- 3.5 the list ---

#[test]
fn the_list_has_the_orders_of_today_the_newest_first() {
    let mut f = Fixture::new();
    assert_eq!(f.listed(), []);
    f.time.set("2026-12-25T12:00:00");
    f.registered();
    f.time.set("2026-12-26T12:00:00");
    let first = f.registered();
    let undone = f.registered();
    f.undo(undone.id).unwrap();
    let last = f.registered();
    let edit = OrderEdit { lines: lines(&[(SILPANCHO, 1), (API, 2)]), total_centavos: 4800, ..edit_of(&last) };
    f.edit(last.id, edit).unwrap();

    let list = orders::list(&f.conn, f.time.clock().moment()).unwrap();
    assert_eq!((list.business_day.to_string().as_str(), list.duplicate_minutes), ("2026-12-26", 15));
    let ids: Vec<i64> = list.orders.iter().map(|order| order.id).collect();
    assert_eq!(ids, [last.id, undone.id, first.id]);
    assert_eq!(dishes(&list.orders[0]), [(SILPANCHO, 1, 3500), (API, 2, 650)], "the current version");
    assert!(list.orders[1].undone);
}

#[test]
fn an_order_of_the_previous_day_is_listed_while_it_can_be_a_duplicate() {
    let mut f = Fixture::new();
    for local in ["2026-12-27T03:40:00", "2026-12-27T03:55:00"] {
        f.time.set(local);
        f.registered();
    }
    let day = |number: i64| (number, "2026-12-26".to_owned());
    f.time.set("2026-12-27T04:02:00");
    assert_eq!(f.listed(), [day(2)]);
    f.registered();
    f.time.set("2026-12-27T04:09:59");
    assert_eq!(f.listed(), [(1, "2026-12-27".into()), day(2)]);
    f.time.set("2026-12-27T04:10:00");
    assert_eq!(f.listed(), [(1, "2026-12-27".into())]);
}

#[test]
fn an_order_has_the_name_its_author_has_now() {
    let mut f = Fixture::new();
    let order = f.registered();
    let changes = EmployeeChanges { name: Some("Ana María".into()), active: Some(false), ..Default::default() };
    employees::write(&mut f.conn, |tx| {
        // Deactivating needs a manager to be there.
        tx.execute(
            "INSERT INTO employees (name, name_key, role, pin_hash) VALUES ('Marcelo', 'marcelo', 'manager', 'x')",
            [],
        )?;
        employees::update(tx, ANA, changes).map(|_| ())?;
        Ok::<_, EmployeeError>(())
    })
    .unwrap();
    let list = orders::list(&f.conn, f.time.clock().moment()).unwrap();
    assert_eq!((list.orders[0].id, list.orders[0].created_by.name.as_str()), (order.id, "Ana María"));
}

// --- order-queue 1.1 when an order was finished, and why ---

#[test]
fn only_a_finished_order_has_a_time_and_only_a_cancelled_one_a_reason() {
    let mut f = Fixture::new();
    let order = f.registered();
    assert_eq!((order.finished_at, &order.cancel_reason), (None, &None));
    let edit = OrderEdit { customer_name: "Otra".into(), ..edit_of(&order) };
    let edited = f.edit(order.id, edit).unwrap().order;
    assert_eq!((edited.finished_at, edited.cancel_reason), (None, None), "an edit is not the end");

    let order = f.registered();
    f.time.set("2026-12-26T12:00:07");
    let undone = f.undo(order.id).unwrap().order;
    assert_eq!((undone.finished_at, &undone.cancel_reason), (Some(f.time.clock().moment().at), &None));
    assert_eq!(f.saved(order.id), undone);
    let json = serde_json::to_value(&undone).unwrap();
    assert_eq!((&json["finishedAt"], &json["cancelReason"]), (&json!(undone.finished_at), &json!(null)));
}

// --- order-queue 1.2 moving an order on ---

const UNFINISHED: [Status; 3] = [Status::New, Status::Preparing, Status::Ready];

#[test]
fn an_order_moves_on_one_step_at_a_time() {
    let mut f = Fixture::new();
    let order = f.registered();
    for (second, to) in [(5, Status::Preparing), (6, Status::Ready), (7, Status::Delivered)] {
        f.time.set(&format!("2026-12-26T12:00:0{second}"));
        let moved = f.move_to(order.id, to).unwrap();
        assert!(moved.changed, "{to:?}");
        let finished_at = (to == Status::Delivered).then(|| f.time.clock().moment().at);
        assert_eq!(moved.order, Order { status: to, finished_at, ..order.clone() }, "nothing else changes");
        assert_eq!(f.saved(order.id), moved.order);
    }
    assert_eq!(f.kinds(order.id), ["registered", "moved", "moved", "moved"]);
}

#[test]
fn any_other_move_is_refused() {
    let mut f = Fixture::new();
    for (from, status) in STEPS.into_iter().chain([Status::Cancelled]).enumerate() {
        let order = f.registered();
        f.bring_to(order.id, status);
        for (to, target) in STEPS.into_iter().enumerate().skip(1) {
            let next = status != Status::Cancelled && to == from + 1;
            if target != status && !next {
                refused!(f.move_to(order.id, target), OrderError::StatusChanged, format!("{status:?} to {target:?}"));
            }
        }
        for target in [Status::New, Status::Cancelled] {
            refused!(f.move_to(order.id, target), OrderError::Invalid(_), format!("{status:?} to {target:?}"));
        }
    }
    let undone = f.registered();
    f.undo(undone.id).unwrap();
    refused!(f.move_to(undone.id, Status::Preparing), OrderError::StatusChanged, "undone");
    refused!(f.move_to(999, Status::Preparing), OrderError::NotFound, "an unknown order");
}

#[test]
fn moving_to_the_status_it_has_is_accepted_and_recorded_once() {
    let mut f = Fixture::new();
    let order = f.registered();
    for to in STEPS.into_iter().skip(1) {
        let first = f.move_to(order.id, to).unwrap().order;
        let before = dump(&f.conn);
        f.time.set("2026-12-26T13:00:00");
        let again = f.move_to(order.id, to).unwrap();
        assert_eq!((again.changed, again.order), (false, first), "{to:?}");
        assert_eq!(dump(&f.conn), before);
    }
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn the_same_move_sent_together_is_recorded_once() {
    let mut f = Fixture::new();
    let id = f.registered().id;
    let (db, clock) = (Db::new(f.conn), f.time.clock());
    let tasks: Vec<_> = [ANA, LUIS]
        .into_iter()
        .map(|employee| {
            let (db, clock) = (db.clone(), clock.clone());
            tokio::spawn(async move {
                let to = Status::Preparing;
                db.call(move |conn| Ok(orders::move_to(conn, &clock, employee, id, to))).await.unwrap().unwrap()
            })
        })
        .collect();
    let mut changed = Vec::new();
    for task in tasks {
        let saved = task.await.unwrap();
        assert_eq!(saved.order.status, Status::Preparing);
        changed.push(saved.changed);
    }
    changed.sort_unstable();
    assert_eq!(changed, [false, true]);
    let events = db.call(|conn| conn.query_row("SELECT count(*) FROM order_events", [], |r| r.get::<_, i64>(0)));
    assert_eq!(events.await.unwrap(), 2);
}

#[test]
fn an_order_of_the_previous_business_day_can_still_move() {
    let mut f = Fixture::new();
    let order = f.registered();
    f.bring_to(order.id, Status::Ready);
    f.time.set("2026-12-27T12:00:00");
    let moved = f.move_to(order.id, Status::Delivered).unwrap().order;
    assert_eq!((moved.status, moved.number, moved.business_day), (Status::Delivered, order.number, order.business_day));
}

// --- order-queue 1.3 undoing a move ---

#[test]
fn each_move_can_be_undone() {
    let mut f = Fixture::new();
    let order = f.registered();
    for (step, to) in STEPS.into_iter().enumerate().skip(1) {
        let before = f.saved(order.id);
        f.move_to(order.id, to).unwrap();
        let undone = f.undo_move(order.id, to).unwrap();
        assert!(undone.changed);
        assert_eq!((&undone.order, undone.order.status), (&before, STEPS[step - 1]), "{to:?}");
        assert_eq!(f.saved(order.id), before);
        f.move_to(order.id, to).unwrap();
    }
}

#[test]
fn a_move_can_be_undone_for_30_seconds() {
    let mut f = Fixture::new();
    for (local, in_time) in [("2026-12-26T12:10:30", true), ("2026-12-26T12:10:30.001", false), ("2026-12-26T12:10:31", false)] {
        f.time.set("2026-12-26T12:00:00");
        let order = f.registered();
        f.time.set("2026-12-26T12:10:00");
        f.move_to(order.id, Status::Preparing).unwrap();
        f.time.set(local);
        if in_time {
            assert_eq!(f.undo_move(order.id, Status::Preparing).unwrap().order.status, Status::New);
        } else {
            refused!(f.undo_move(order.id, Status::Preparing), OrderError::UndoExpired, local);
            assert_eq!(f.saved(order.id).status, Status::Preparing);
        }
    }
}

#[test]
fn a_move_can_not_be_undone_after_something_else_happened() {
    let mut f = Fixture::new();
    let order = f.registered();
    for from in STEPS.into_iter().chain([Status::Cancelled]) {
        refused!(f.undo_move(order.id, from), OrderError::StatusChanged, format!("never moved, {from:?}"));
    }
    f.bring_to(order.id, Status::Ready);
    refused!(f.undo_move(order.id, Status::Preparing), OrderError::StatusChanged, "moved on");
    f.time.set("2026-12-26T12:05:00");
    refused!(f.undo_move(order.id, Status::Preparing), OrderError::StatusChanged, "moved on, and late");
    f.time.set("2026-12-26T12:00:00");

    // Only one step back.
    f.undo_move(order.id, Status::Ready).unwrap();
    refused!(f.undo_move(order.id, Status::Preparing), OrderError::StatusChanged, "a second step back");
    assert_eq!(f.saved(order.id).status, Status::Preparing);

    f.move_to(order.id, Status::Ready).unwrap();
    f.cancel(order.id, "El cliente se fue").unwrap();
    refused!(f.undo_move(order.id, Status::Ready), OrderError::StatusChanged, "cancelled");
    refused!(f.undo_move(999, Status::Ready), OrderError::NotFound, "an unknown order");
}

#[test]
fn undoing_a_move_twice_succeeds_and_is_recorded_once() {
    let mut f = Fixture::new();
    let order = f.registered();
    f.move_to(order.id, Status::Preparing).unwrap();
    let first = f.undo_move(order.id, Status::Preparing).unwrap().order;
    f.time.set("2026-12-26T13:00:00");
    let again = f.undo_move(order.id, Status::Preparing).unwrap();
    assert_eq!((again.changed, again.order), (false, first));
    assert_eq!(f.kinds(order.id), ["registered", "moved", "move_undone"]);
}

#[test]
fn an_order_that_is_new_again_can_be_edited_and_undone() {
    let mut f = Fixture::new();
    let new_again = |f: &mut Fixture| {
        f.time.set("2026-12-26T12:00:00");
        let order = f.registered();
        f.time.set("2026-12-26T12:00:10");
        f.move_to(order.id, Status::Preparing).unwrap();
        f.undo_move(order.id, Status::Preparing).unwrap().order
    };
    let order = new_again(&mut f);
    f.time.set("2026-12-26T12:00:30");
    assert!(f.undo(order.id).unwrap().order.undone, "within 30 seconds of the registration");

    let order = new_again(&mut f);
    f.time.set("2026-12-26T12:00:31");
    refused!(f.undo(order.id), OrderError::UndoExpired, "the time is not counted from the move");
    let edit = OrderEdit { customer_name: "Otra".into(), ..edit_of(&order) };
    assert_eq!(f.edit(order.id, edit).unwrap().order.version, 2);
    refused!(f.undo_move(order.id, Status::Preparing), OrderError::StatusChanged, "edited since");
}

// --- order-queue 1.4 cancelling ---

#[test]
fn an_order_in_progress_can_be_cancelled_with_a_reason() {
    let mut f = Fixture::new();
    for status in UNFINISHED {
        let order = f.registered();
        let before = f.bring_to(order.id, status);
        f.time.set("2026-12-26T12:03:00");
        let cancelled = f.cancel(order.id, "  El cliente se fue ").unwrap();
        assert!(cancelled.changed);
        let expected = Order {
            status: Status::Cancelled,
            cancel_reason: Some("El cliente se fue".into()),
            finished_at: Some(f.time.clock().moment().at),
            ..before
        };
        assert_eq!(cancelled.order, expected, "{status:?}: number and lines are kept, and it is not undone");
        assert_eq!(f.saved(order.id), expected);
        f.time.set("2026-12-26T12:00:00");
    }
}

#[test]
fn a_cancellation_needs_a_reason_of_up_to_80_characters() {
    let mut f = Fixture::new();
    let order = f.registered();
    for reason in ["", "   ", "\u{a0}", &"ñ".repeat(81)] {
        refused!(f.cancel(order.id, reason), OrderError::Invalid(_), reason);
    }
    for reason in ["x".to_owned(), format!(" {} ", "ñ".repeat(80))] {
        let order = f.registered();
        let cancelled = f.cancel(order.id, &reason).unwrap().order;
        assert_eq!(cancelled.cancel_reason.as_deref(), Some(reason.trim()));
    }
}

#[test]
fn a_finished_order_can_not_be_cancelled() {
    let mut f = Fixture::new();
    let order = f.registered();
    f.bring_to(order.id, Status::Delivered);
    refused!(f.cancel(order.id, "El cliente se fue"), OrderError::StatusChanged, "delivered");

    let order = f.registered();
    f.undo(order.id).unwrap();
    refused!(f.cancel(order.id, "El cliente se fue"), OrderError::StatusChanged, "undone");

    let order = f.registered();
    let first = f.cancel(order.id, "El cliente se fue").unwrap().order;
    refused!(f.cancel(order.id, "Pedido repetido"), OrderError::StatusChanged, "another reason");
    f.time.set("2026-12-26T13:00:00");
    let again = f.cancel(order.id, " El cliente se fue").unwrap();
    assert_eq!((again.changed, again.order), (false, first), "the same reason again");
    assert_eq!(f.kinds(order.id), ["registered", "cancelled"]);
    refused!(f.cancel(999, "El cliente se fue"), OrderError::NotFound, "an unknown order");
}

#[test]
fn a_cancelled_order_does_not_change_again() {
    let mut f = Fixture::new();
    let order = f.registered();
    let cancelled = f.cancel(order.id, "El cliente se fue").unwrap().order;
    refused!(f.undo(order.id), OrderError::NotEditable, "undo");
    refused!(f.edit(order.id, edit_of(&order)), OrderError::NotEditable, "edit");
    refused!(f.move_to(order.id, Status::Preparing), OrderError::StatusChanged, "move");
    refused!(f.undo_move(order.id, Status::Cancelled), OrderError::StatusChanged, "undo as if it were a move");
    assert_eq!(f.saved(order.id), cancelled);
}

#[test]
fn a_cancelled_order_is_not_a_duplicate() {
    let mut f = Fixture::new();
    let new = f.order("Doña Elena", &[(SILPANCHO, 2)]);
    let order = f.register(new);
    f.cancel(order.id, "El cliente se fue").unwrap();
    let again = f.order("Doña Elena", &[(SILPANCHO, 2)]);
    assert_eq!(f.register(again).number, order.number + 1);
}

// --- order-queue 1.5 the history ---

#[test]
fn the_history_says_who_did_what_and_when() {
    let mut f = Fixture::new();
    let id = f.registered().id;
    let clock = f.time.clock();
    f.time.set("2026-12-26T12:01:00");
    orders::move_to(&mut f.conn, &clock, ANA, id, Status::Preparing).unwrap();
    f.time.set("2026-12-26T12:01:05");
    orders::undo_move(&mut f.conn, &clock, ANA, id, Status::Preparing).unwrap();
    f.time.set("2026-12-26T12:02:00");
    let edit = OrderEdit { customer_name: "Otra".into(), ..edit_of(&f.saved(id)) };
    f.edit(id, edit).unwrap();
    f.time.set("2026-12-26T12:03:00");
    f.cancel(id, "El cliente se fue").unwrap();

    let (new, preparing) = (Status::New, Status::Preparing);
    let event = |kind: &str, employee, from, to| (kind.to_owned(), employee, from, to);
    assert_eq!(
        f.events(id),
        [
            event("registered", ANA, None, new),
            event("moved", ANA, Some(new), preparing),
            event("move_undone", ANA, Some(preparing), new),
            event("edited", LUIS, Some(new), new),
            event("cancelled", LUIS, Some(new), Status::Cancelled),
        ]
    );
    let times: Vec<String> = f
        .conn
        .prepare("SELECT at FROM order_events WHERE order_id = ?1 ORDER BY id")
        .unwrap()
        .query_map([id], |r| r.get(0))
        .unwrap()
        .map(std::result::Result::unwrap)
        .collect();
    let times: Vec<_> = times.iter().map(|text| common::at(text)).collect();
    let expected = ["12:00:00", "12:01:00", "12:01:05", "12:02:00", "12:03:00"].map(|time| {
        f.time.set(&format!("2026-12-26T{time}"));
        f.time.clock().moment().at
    });
    assert_eq!(times, expected);
}

// --- order-queue 2.1 searching ---

/// What [`Fixture::found`] gives when there are no more.
fn all(orders: &[(i64, &str)]) -> (Vec<(i64, String)>, bool) {
    (orders.iter().map(|&(number, name)| (number, name.to_owned())).collect(), false)
}

#[test]
fn a_number_is_found_on_every_day_with_todays_first() {
    let mut f = Fixture::new();
    f.numbered("2026-12-24T12:00:00", 12, "Rosa");
    f.numbered("2026-12-25T12:00:00", 12, "Luz");
    f.numbered("2026-12-26T12:00:00", 12, "Carla");
    f.numbered("2026-12-26T12:01:00", 13, "Marta");
    for text in ["12", "#12", "  12 "] {
        assert_eq!(f.found(text), all(&[(12, "Carla"), (12, "Luz"), (12, "Rosa")]), "{text}");
    }
    let order = orders::search(&f.conn, f.time.clock().moment(), "13").unwrap().orders.remove(0);
    assert_eq!(order, f.saved(order.id), "whole, with its dishes");
}

#[test]
fn just_after_the_day_starts_todays_number_is_still_first() {
    let mut f = Fixture::new();
    f.numbered("2026-12-27T03:50:00", 1, "Carla");
    f.numbered("2026-12-27T04:02:00", 1, "Luz");
    f.time.set("2026-12-27T04:05:00");
    assert_eq!(f.found("#1"), all(&[(1, "Luz"), (1, "Carla")]));
    let found = orders::search(&f.conn, f.time.clock().moment(), "#1").unwrap().orders;
    let days: Vec<String> = found.iter().map(|order| order.business_day.to_string()).collect();
    assert_eq!(days, ["2026-12-27", "2026-12-26"]);
}

#[test]
fn a_number_is_not_found_inside_another_one() {
    let mut f = Fixture::new();
    for (number, name) in [(1, "Rosa"), (12, "Luz"), (112, "Carla")] {
        f.numbered("2026-12-26T12:00:00", number, name);
    }
    assert_eq!(f.found("12"), all(&[(12, "Luz")]));
    assert_eq!(f.found("2"), all(&[]));
}

#[test]
fn a_number_also_finds_names_unless_it_has_a_hash() {
    let mut f = Fixture::new();
    f.numbered("2026-12-25T12:00:00", 4, "Rosa");
    f.numbered("2026-12-26T12:00:00", 4, "Luis");
    f.numbered("2026-12-26T12:01:00", 9, "Mesa 4");
    // Those of today go first, also when only the name matches.
    assert_eq!(f.found("4"), all(&[(4, "Luis"), (9, "Mesa 4"), (4, "Rosa")]));
    assert_eq!(f.found("#4"), all(&[(4, "Luis"), (4, "Rosa")]));
}

#[test]
fn part_of_a_name_is_enough_whatever_its_case_and_accents() {
    let mut f = Fixture::new();
    let undone = f.numbered("2026-12-26T12:00:00", 1, "Doña Elena");
    f.undo(undone).unwrap();
    let cancelled = f.numbered("2026-12-26T12:00:00", 2, "Elena Ríos");
    f.cancel(cancelled, "El cliente se fue").unwrap();
    f.numbered("2026-12-26T12:00:00", 3, "Helen");
    for text in ["elena", "ELENA", " Eléna "] {
        assert_eq!(f.found(text), all(&[(2, "Elena Ríos"), (1, "Doña Elena")]), "{text}");
    }
    assert_eq!(f.found("dona  ele"), all(&[(1, "Doña Elena")]));
    assert_eq!(f.found("rios"), all(&[(2, "Elena Ríos")]));
    assert_eq!(f.found("marta"), all(&[]));
}

#[test]
fn a_character_that_means_something_elsewhere_is_only_itself() {
    let mut f = Fixture::new();
    for (number, name) in [(1, "Rosa"), (2, "Luz 50%"), (3, "a_b"), (4, "Mesa #7")] {
        f.numbered("2026-12-26T12:00:00", number, name);
    }
    assert_eq!(f.found("%"), all(&[(2, "Luz 50%")]));
    assert_eq!(f.found("_"), all(&[(3, "a_b")]));
    assert_eq!(f.found("#"), all(&[(4, "Mesa #7")]));
    assert_eq!(f.found("'"), all(&[]));
}

#[test]
fn a_number_too_long_to_be_one_only_finds_names() {
    let mut f = Fixture::new();
    let long = "99999999999999999999";
    f.numbered("2026-12-26T12:00:00", 1, long);
    assert_eq!(f.found(long), all(&[(1, long)]));
    assert_eq!(f.found(&format!("#{long}")), all(&[]));
}

#[test]
fn a_search_gives_up_to_50_orders_and_says_if_there_are_more() {
    let mut f = Fixture::new();
    for number in 1..=50 {
        f.numbered("2026-12-26T12:00:00", number, &format!("Ana {number}"));
    }
    let (found, more) = f.found("ana");
    assert_eq!((found.len(), more), (50, false));
    f.numbered("2026-12-26T12:00:00", 51, "Ana 51");
    let (found, more) = f.found("ana");
    assert_eq!((found.len(), more), (50, true));
    assert_eq!((found[0].0, found[49].0), (51, 2), "the oldest is left out");
}

#[test]
fn a_search_without_text_is_refused() {
    let mut f = Fixture::new();
    f.registered();
    // The last one is an accent without its letter.
    for text in ["", "   ", "\u{301}"] {
        let result = orders::search(&f.conn, f.time.clock().moment(), text);
        refused!(result, OrderError::Invalid(_), format!("{text:?}"));
    }
}

// --- talonarios: a PDF in the history, and the orders of a day ---

#[test]
fn each_pdf_is_recorded_with_the_status_the_order_has() {
    let mut fixture = Fixture::new();
    for status in [Status::New, Status::Ready, Status::Delivered, Status::Cancelled] {
        let id = fixture.registered().id;
        fixture.bring_to(id, status);
        fixture.save_pdf(id).unwrap();
        fixture.save_pdf(id).unwrap();
        let saved = ("pdf_saved".to_owned(), LUIS, Some(status), status);
        assert!(fixture.events(id).ends_with(&[saved.clone(), saved]));
    }
}

#[test]
fn an_order_stays_as_it_was_after_a_pdf() {
    let mut fixture = Fixture::new();
    for status in [Status::New, Status::Ready, Status::Delivered, Status::Cancelled] {
        fixture.time.set("2026-12-26T12:00:00");
        let id = fixture.registered().id;
        let order = fixture.bring_to(id, status);
        fixture.time.set("2026-12-26T12:08:00");
        fixture.save_pdf(id).unwrap();
        assert_eq!(fixture.saved(id), order, "also when it was finished");
    }
}

#[test]
fn each_pdf_has_its_time() {
    let mut fixture = Fixture::new();
    let id = fixture.registered().id;
    fixture.time.set("2026-12-26T12:08:00");
    fixture.save_pdf(id).unwrap();
    fixture.time.set("2026-12-26T12:09:00");
    fixture.save_pdf(id).unwrap();
    let times = "SELECT count(DISTINCT at) FROM order_events WHERE kind = 'pdf_saved'";
    assert_eq!(fixture.conn.query_row(times, [], |row| row.get::<_, i64>(0)).unwrap(), 2);
}

#[test]
fn a_pdf_of_an_unknown_order_is_not_recorded() {
    assert!(matches!(Fixture::new().save_pdf(999), Err(OrderError::NotFound)));
}

#[test]
fn a_move_can_be_undone_after_a_pdf_within_its_30_seconds() {
    let mut fixture = Fixture::new();
    let id = fixture.registered().id;
    fixture.move_to(id, Status::Preparing).unwrap();
    fixture.time.set("2026-12-26T12:00:20");
    fixture.save_pdf(id).unwrap();
    fixture.time.set("2026-12-26T12:00:31");
    assert!(matches!(fixture.undo_move(id, Status::Preparing), Err(OrderError::UndoExpired)), "from the move, not the PDF");
    fixture.time.set("2026-12-26T12:00:30");
    assert_eq!(fixture.undo_move(id, Status::Preparing).unwrap().order.status, Status::New);
    assert_eq!(fixture.kinds(id), ["registered", "moved", "pdf_saved", "move_undone"]);
}

#[test]
fn the_same_undo_is_recognised_after_a_pdf() {
    let mut fixture = Fixture::new();
    let id = fixture.registered().id;
    fixture.move_to(id, Status::Preparing).unwrap();
    fixture.undo_move(id, Status::Preparing).unwrap();
    fixture.save_pdf(id).unwrap();
    assert!(!fixture.undo_move(id, Status::Preparing).unwrap().changed);
    assert_eq!(fixture.kinds(id), ["registered", "moved", "move_undone", "pdf_saved"]);
}

#[test]
fn a_registration_can_be_undone_after_a_pdf() {
    let mut fixture = Fixture::new();
    let id = fixture.registered().id;
    fixture.save_pdf(id).unwrap();
    assert!(fixture.undo(id).unwrap().order.undone);
}

/// The number of each order of a day, with its status and whether it was undone.
fn of_day(fixture: &Fixture, day: &str) -> Vec<(i64, Status, bool)> {
    let orders = orders::of_day(&fixture.conn, day.parse().unwrap()).unwrap();
    orders.iter().map(|order| (order.number, order.status, order.undone)).collect()
}

#[test]
fn the_orders_of_a_day_go_by_number_whatever_happened_to_them() {
    let mut fixture = Fixture::new();
    let ids = [fixture.registered().id, fixture.registered().id, fixture.registered().id];
    fixture.bring_to(ids[0], Status::Cancelled);
    fixture.undo(ids[1]).unwrap();
    let expected = [(1, Status::Cancelled, false), (2, Status::Cancelled, true), (3, Status::New, false)];
    assert_eq!(of_day(&fixture, "2026-12-26"), expected);
}

#[test]
fn an_order_after_midnight_is_only_in_its_business_day() {
    let mut fixture = Fixture::new();
    fixture.time.set("2026-12-21T00:30:00");
    fixture.registered();
    fixture.time.set("2026-12-21T04:00:00");
    fixture.registered();
    let first = [(1, Status::New, false)];
    assert_eq!((of_day(&fixture, "2026-12-20"), of_day(&fixture, "2026-12-21")), (first.to_vec(), first.to_vec()));
    assert_eq!(of_day(&fixture, "2026-12-22"), []);
}
