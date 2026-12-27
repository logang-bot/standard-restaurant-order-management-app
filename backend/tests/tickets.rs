//! tickets spec: the ticket of an order in the database.

mod common;

use backend::db::{self, MIGRATIONS};
use backend::employees::{self, EmployeeChanges};
use backend::menu::{self, ItemChanges, NewCategory, NewItem};
use backend::orders::{self, NewLine, NewOrder, Order, OrderEdit, OrderError, Service, Status};
use backend::settings::{RestaurantName, set_restaurant_name};
use backend::tickets::paper::Paper;
use backend::tickets::settings::{self, TicketSettings, TicketText};
use backend::tickets::{self, Document};
use common::SetTime;
use rusqlite::Connection;

const ANA: i64 = 1;
const LUIS: i64 = 2;
/// Bs 18,00, with the short name *Hamb.*
const BURGER: i64 = 1;
/// Bs 8,00.
const COLA: i64 = 2;

const EMPLOYEES: &str = "INSERT INTO employees (name, name_key, role)
    VALUES ('Ana', 'ana', 'receptionist'), ('Luis', 'luis', 'receptionist');";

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
        conn.execute_batch(EMPLOYEES).unwrap();
        let mut fixture = Self { _tmp: tmp, conn, time: SetTime::new("2026-12-20T12:41:00") };
        fixture.menu(|tx| menu::create_category(tx, NewCategory { name: "Platos".into(), color: "red".into() }));
        fixture.add_item(("Hamburguesa clásica", "Hamb."), 1800);
        fixture.add_item(("Coca-Cola", ""), 800);
        fixture
    }

    fn add_item(&mut self, (name, short_name): (&str, &str), price_centavos: i64) {
        let (name, short_name) = (name.into(), short_name.into());
        let new = NewItem { name, short_name, category_id: 1, price_centavos, ..Default::default() };
        let today = self.time.clock().today();
        self.menu(|tx| menu::create_item(tx, new, today));
    }

    fn menu(&mut self, change: impl FnOnce(&Connection) -> Result<i64, menu::MenuError>) {
        menu::write(&mut self.conn, self.time.clock().today(), change).unwrap();
    }

    fn register(&mut self, new: NewOrder) -> Order {
        orders::register(&mut self.conn, &self.time.clock(), ANA, new).unwrap().order
    }

    /// Leaves one burger in it, as *Luis*.
    fn edit_to_one_burger(&mut self, order: &Order) {
        let edit = OrderEdit {
            version: order.version,
            customer_name: order.customer_name.clone(),
            service: order.service,
            lines: vec![line(BURGER, 1, "")],
            total_centavos: 1800,
        };
        orders::edit(&mut self.conn, &self.time.clock(), LUIS, order.id, edit).unwrap();
    }

    fn save(&self, settings: &TicketSettings) {
        settings::save(&self.conn, settings).unwrap();
    }

    fn document(&self, id: i64) -> Document {
        tickets::of_order(&self.conn, id).unwrap()
    }

    /// What the ticket says on 58 mm paper, with one space between texts.
    fn said(&self, id: i64) -> Vec<String> {
        self.save(&printed("", "", Paper::Mm58));
        let lines = self.document(id).lines;
        lines.iter().map(|line| line.text.split_whitespace().collect::<Vec<_>>().join(" ")).collect()
    }
}

fn printed(header: &str, footer: &str, paper_mm: Paper) -> TicketSettings {
    let text = |text| TicketText::parse(text).unwrap();
    TicketSettings { header: text(header), footer: text(footer), paper_mm }
}

fn line(item_id: i64, quantity: i64, note: &str) -> NewLine {
    NewLine { item_id, quantity, note: note.into() }
}

/// 2 burgers and 1 cola without ice, for *Carla*: Bs 44,00.
fn carla(key: u32) -> NewOrder {
    NewOrder {
        idempotency_key: format!("{key:032x}"),
        customer_name: "Carla".into(),
        service: Service::DineIn,
        lines: vec![line(BURGER, 2, ""), line(COLA, 1, "sin hielo")],
        total_centavos: 4400,
        confirmed_duplicate_id: None,
    }
}

/// The same again, although it looks like a duplicate of `order`.
fn after(order: &Order, key: u32) -> NewOrder {
    NewOrder { confirmed_duplicate_id: Some(order.id), ..carla(key) }
}

const RULE: &str = "--------------------------------";

/// Everything the ticket of *Carla* says.
const TYPICAL: [&str; 9] = [
    "Talonario N° 1 20/12 12:41",
    "Cliente: Carla",
    RULE,
    "2 Hamburguesa clásica Bs 36,00",
    "1 Coca-Cola Bs 8,00",
    "sin hielo",
    RULE,
    "TOTAL Bs 44,00",
    "Atendido por: Ana",
];

#[test]
fn a_typical_ticket_says_everything_about_the_order() {
    let mut fixture = Fixture::new();
    let order = fixture.register(carla(1));
    assert_eq!(fixture.said(order.id), TYPICAL);
}

#[test]
fn the_restaurants_name_and_texts_go_around_it() {
    let mut fixture = Fixture::new();
    let order = fixture.register(carla(1));
    set_restaurant_name(&fixture.conn, &RestaurantName::parse("Pensión Doña Rosa").unwrap()).unwrap();
    fixture.save(&printed("Av. 6 de Agosto 1234\nTel. 2 241 5566", "Gracias 🍔", Paper::Mm80));
    let document = fixture.document(order.id);
    let lines: Vec<&str> = document.lines.iter().map(|line| line.text.trim()).collect();
    assert_eq!(lines[..3], ["PENSIÓN DOÑA ROSA", "Av. 6 de Agosto 1234", "Tel. 2 241 5566"]);
    assert_eq!(lines.last(), Some(&"Gracias ?"));
    assert_eq!((document.paper_mm, document.columns), (Paper::Mm80, 48));
    assert_eq!(document.lines[3].text.len(), 48);
}

#[test]
fn an_edited_order_has_its_new_dishes_and_its_old_number_and_time() {
    let mut fixture = Fixture::new();
    let order = fixture.register(carla(1));
    fixture.time.set("2026-12-20T12:55:00");
    fixture.edit_to_one_burger(&order);
    let said = fixture.said(order.id);
    assert_eq!(said[0], "Talonario N° 1 20/12 12:41");
    assert_eq!(said[3..], ["1 Hamburguesa clásica Bs 18,00", RULE, "TOTAL Bs 18,00", "Atendido por: Ana"]);
}

#[test]
fn a_later_change_of_the_menu_or_the_short_name_does_not_show() {
    let mut fixture = Fixture::new();
    let order = fixture.register(carla(1));
    let today = fixture.time.clock().today();
    let short_name = Some("H2".into());
    let changes = ItemChanges { name: Some("Doble".into()), price_centavos: Some(2500), short_name, ..Default::default() };
    fixture.menu(|tx| menu::update_item(tx, BURGER, changes, today));
    assert_eq!(fixture.said(order.id), TYPICAL);
}

#[test]
fn only_an_order_to_take_away_says_so() {
    let mut fixture = Fixture::new();
    let here = fixture.register(carla(1));
    let away = fixture.register(NewOrder { service: Service::Takeaway, ..after(&here, 2) });
    assert_eq!(fixture.said(away.id)[1..3], ["Cliente: Carla", "Para llevar"]);
    assert_eq!(fixture.said(here.id), TYPICAL);
}

#[test]
fn a_character_that_can_not_be_printed_stays_in_the_order() {
    let mut fixture = Fixture::new();
    let order = fixture.register(NewOrder { customer_name: "Carla 🍔".into(), ..carla(1) });
    assert_eq!(fixture.said(order.id)[1], "Cliente: Carla ?");
    assert_eq!(orders::find(&fixture.conn, order.id).unwrap().customer_name, "Carla 🍔");
}

#[test]
fn a_cancelled_order_says_why_above_its_number() {
    let mut fixture = Fixture::new();
    let order = fixture.register(carla(1));
    let clock = fixture.time.clock();
    orders::cancel(&mut fixture.conn, &clock, LUIS, order.id, "El cliente se fue").unwrap();
    let said = fixture.said(order.id);
    assert_eq!(said[..4], ["*** ANULADO ***", "Motivo: El cliente se fue", RULE, "Talonario N° 1 20/12 12:41"]);
    assert!(said.contains(&"TOTAL Bs 44,00".to_owned()));
}

#[test]
fn an_undone_order_has_a_reason_of_its_own() {
    let mut fixture = Fixture::new();
    let order = fixture.register(carla(1));
    let clock = fixture.time.clock();
    orders::undo(&mut fixture.conn, &clock, ANA, order.id).unwrap();
    assert_eq!(fixture.said(order.id)[..2], ["*** ANULADO ***", "Motivo: Deshecho al registrar"]);
}

#[test]
fn every_other_status_says_nothing() {
    let mut fixture = Fixture::new();
    let order = fixture.register(carla(1));
    let before = fixture.said(order.id);
    let clock = fixture.time.clock();
    for status in [Status::Preparing, Status::Ready, Status::Delivered] {
        orders::move_to(&mut fixture.conn, &clock, ANA, order.id, status).unwrap();
        assert_eq!(fixture.said(order.id), before, "{status:?}");
    }
}

#[test]
fn it_has_the_name_its_author_has_now() {
    let mut fixture = Fixture::new();
    let order = fixture.register(carla(1));
    let changes = EmployeeChanges { name: Some("Ana María".into()), ..Default::default() };
    employees::update(&fixture.conn, ANA, changes).unwrap();
    assert_eq!(fixture.said(order.id).last().unwrap(), "Atendido por: Ana María");
}

#[test]
fn an_order_keeps_its_business_day_whenever_it_is_read() {
    let mut fixture = Fixture::new();
    fixture.time.set("2026-12-21T00:30:00");
    let late = fixture.register(carla(1));
    fixture.time.set("2026-12-21T04:00:00");
    let early = fixture.register(after(&late, 2));
    fixture.time.set("2026-12-28T09:00:00");
    assert_eq!(fixture.said(late.id)[0], "Talonario N° 1 20/12 00:30");
    assert_eq!(fixture.said(early.id)[0], "Talonario N° 1 21/12 04:00");
}

#[test]
fn an_unknown_order_has_no_ticket() {
    let fixture = Fixture::new();
    assert!(matches!(tickets::of_order(&fixture.conn, 999), Err(OrderError::NotFound)));
}
