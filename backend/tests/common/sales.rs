//! A restaurant that sells, at the times that a test says.

use backend::db::{self, MIGRATIONS};
use backend::menu::{self, ItemChanges, NewCategory, NewItem};
use backend::orders::{self, NewLine, NewOrder, Order, OrderEdit, Service};
use backend::sales::export::{self, Contents};
use backend::sales::period::Period;
use backend::sales::{Report, report};
use rusqlite::Connection;

use super::SetTime;

const ANA: i64 = 1;
pub const LUIS: i64 = 2;

pub const PLATOS: i64 = 1;
pub const BEBIDAS: i64 = 2;
pub const POSTRES: i64 = 3;

/// Bs 35,00, of *Platos*.
pub const SILPANCHO: i64 = 1;
/// Bs 80,00, of *Platos*.
pub const PIQUE: i64 = 2;
/// Bs 5,00, of *Postres*.
pub const API: i64 = 3;
/// Bs 10,00, of *Bebidas*.
pub const JUGO: i64 = 4;
/// Of *Platos*. Its price is whatever an order has to add up to.
const VARIOS: i64 = 5;

pub struct Shop {
    pub conn: Connection,
    pub time: SetTime,
    _folder: tempfile::TempDir,
    keys: u32,
}

impl Shop {
    pub fn open() -> Self {
        let folder = tempfile::tempdir().unwrap();
        let mut conn = db::open_and_migrate(folder.path(), MIGRATIONS).unwrap();
        fill(&mut conn);
        Self { conn, time: SetTime::new("2026-12-20T12:00:00"), _folder: folder, keys: 0 }
    }

    /// Registers an order for here at that local time: how many of each dish.
    pub fn sell(&mut self, at: &str, dishes: &[(i64, i64)]) -> Order {
        self.register(at, Service::DineIn, dishes)
    }

    pub fn take_away(&mut self, at: &str, dishes: &[(i64, i64)]) -> Order {
        self.register(at, Service::Takeaway, dishes)
    }

    /// The same for an order of that amount, whatever it has.
    pub fn sell_for(&mut self, at: &str, centavos: i64) -> Order {
        self.change(VARIOS, ItemChanges { price_centavos: Some(centavos), ..Default::default() });
        self.sell(at, &[(VARIOS, 1)])
    }

    pub fn edit(&mut self, order: &Order, dishes: &[(i64, i64)]) {
        let (version, customer_name, service) = (order.version, order.customer_name.clone(), order.service);
        let edit = OrderEdit { version, customer_name, service, lines: lines(dishes), total_centavos: self.total(dishes) };
        orders::edit(&mut self.conn, &self.time.clock(), ANA, order.id, edit).unwrap();
    }

    pub fn move_to(&mut self, order: &Order, status: orders::Status) {
        orders::move_to(&mut self.conn, &self.time.clock(), ANA, order.id, status).unwrap();
    }

    pub fn cancel(&mut self, order: &Order, reason: &str) {
        self.cancel_as(ANA, order, reason);
    }

    pub fn cancel_as(&mut self, employee: i64, order: &Order, reason: &str) {
        orders::cancel(&mut self.conn, &self.time.clock(), employee, order.id, reason).unwrap();
    }

    pub fn undo(&mut self, order: &Order) {
        orders::undo(&mut self.conn, &self.time.clock(), ANA, order.id).unwrap();
    }

    pub fn change(&mut self, item: i64, changes: ItemChanges) {
        let today = self.time.clock().today();
        menu::write(&mut self.conn, today, |tx| menu::update_item(tx, item, changes, today)).unwrap();
    }

    /// The sales of those days, both included.
    pub fn report(&self, from: &str, to: &str) -> Report {
        let period = Period { from: from.parse().unwrap(), to: to.parse().unwrap() };
        report(&self.conn, period.to, period).unwrap()
    }

    pub fn day(&self, day: &str) -> Report {
        self.report(day, day)
    }

    /// What a file with those days would have, if it were made now.
    pub fn contents(&self, from: &str, to: &str) -> Contents {
        let period = Period { from: from.parse().unwrap(), to: to.parse().unwrap() };
        export::read(&self.conn, self.time.clock().moment(), period).unwrap()
    }

    /// Two orders in a row are never taken for a duplicate.
    fn register(&mut self, at: &str, service: Service, dishes: &[(i64, i64)]) -> Order {
        self.time.set(at);
        self.keys += 1;
        let new = NewOrder { service, ..self.new_order(dishes) };
        orders::register(&mut self.conn, &self.time.clock(), ANA, new).unwrap().order
    }

    fn new_order(&self, dishes: &[(i64, i64)]) -> NewOrder {
        NewOrder {
            idempotency_key: format!("{:032x}", self.keys),
            customer_name: format!("Cliente {}", self.keys),
            service: Service::DineIn,
            lines: lines(dishes),
            total_centavos: self.total(dishes),
            confirmed_duplicate_id: Some(i64::MAX),
        }
    }

    /// With the prices of the menu.
    fn total(&self, dishes: &[(i64, i64)]) -> i64 {
        let price = "SELECT price_centavos FROM menu_items WHERE id = ?1";
        let price = |item: i64| self.conn.query_row(price, [item], |row| row.get::<_, i64>(0)).unwrap();
        dishes.iter().map(|(item, quantity)| price(*item) * quantity).sum()
    }
}

const CATEGORIES: [(&str, &str); 3] = [("Platos", "red"), ("Bebidas", "blue"), ("Postres", "pink")];
const DISHES: [(&str, i64, i64); 5] = [
    ("Silpancho", PLATOS, 3500),
    ("Pique macho", PLATOS, 8000),
    ("Api", POSTRES, 500),
    ("Jugo", BEBIDAS, 1000),
    ("Varios", PLATOS, 100),
];

const EMPLOYEES: &str = "INSERT INTO employees (name, name_key, role)
    VALUES ('Ana', 'ana', 'receptionist'), ('Luis', 'luis', 'receptionist')";

/// The menu, and the receptionists *Ana*, who registers every order, and *Luis*.
fn fill(conn: &mut Connection) {
    let today = "2026-12-20".parse().unwrap();
    conn.execute_batch(EMPLOYEES).unwrap();
    for (name, color) in CATEGORIES {
        let new = NewCategory { name: name.into(), color: color.into() };
        menu::write(conn, today, |tx| menu::create_category(tx, new)).unwrap();
    }
    for (name, category_id, price_centavos) in DISHES {
        let new = NewItem { name: name.into(), category_id, price_centavos, ..Default::default() };
        menu::write(conn, today, |tx| menu::create_item(tx, new, today)).unwrap();
    }
}

fn lines(dishes: &[(i64, i64)]) -> Vec<NewLine> {
    dishes.iter().map(|&(item_id, quantity)| NewLine { item_id, quantity, note: String::new() }).collect()
}
