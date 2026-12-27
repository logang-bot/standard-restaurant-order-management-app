//! The ticket of each order, the restaurant's "talonario": what it says, how it
//! fits the paper, its PDF, and the check that a day has every number.

pub mod control;
pub mod file;
pub mod format;
mod labels;
pub mod layout;
pub mod paper;
pub mod pdf;
pub mod settings;
mod wrap;

use chrono::{DateTime, NaiveDate, Utc};
use rusqlite::Connection;
use serde::Serialize;

use crate::orders::{self, Order, OrderError, Service, Status};
use crate::settings::restaurant_name;
use format::printable;
use layout::{Line, layout};
use paper::Paper;
use settings::TicketSettings;

/// A ticket ready for any output.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Document {
    pub paper_mm: Paper,
    pub columns: usize,
    pub lines: Vec<Line>,
}

/// What a ticket says. Its texts only have characters that can be printed.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Ticket {
    pub restaurant: Restaurant,
    /// Why it was cancelled, if it was.
    pub void_reason: Option<String>,
    pub number: Number,
    pub customer: String,
    pub takeaway: bool,
    pub dishes: Vec<Dish>,
    pub total_centavos: i64,
    pub served_by: String,
}

/// What every ticket of the restaurant says.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Restaurant {
    /// In capitals.
    pub name: Option<String>,
    pub header: Vec<String>,
    pub footer: Vec<String>,
}

/// What identifies a ticket: its number within a business day, and when it was
/// registered.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Number {
    pub daily: i64,
    pub business_day: NaiveDate,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Dish {
    pub quantity: i64,
    pub name: String,
    /// Of all of them.
    pub amount_centavos: i64,
    pub note: String,
}

impl Ticket {
    fn new(order: &Order, restaurant: Restaurant) -> Self {
        Self {
            restaurant,
            void_reason: void_reason(order),
            number: Number::new(order),
            customer: printable(&order.customer_name),
            takeaway: order.service == Service::Takeaway,
            dishes: order.lines.iter().map(Dish::new).collect(),
            total_centavos: order.total_centavos,
            served_by: printable(&order.created_by.name),
        }
    }
}

impl Restaurant {
    fn new(name: Option<String>, settings: &TicketSettings) -> Self {
        Self {
            name: name.map(|name| printable(&name.to_uppercase())),
            header: printable_lines(settings.header.as_str()),
            footer: printable_lines(settings.footer.as_str()),
        }
    }
}

impl Number {
    fn new(order: &Order) -> Self {
        Self { daily: order.number, business_day: order.business_day, created_at: order.created_at }
    }
}

impl Dish {
    fn new(line: &orders::Line) -> Self {
        Self {
            quantity: line.quantity,
            name: printable(&line.name),
            amount_centavos: line.quantity * line.unit_price_centavos,
            note: printable(&line.note),
        }
    }
}

/// The ticket of an order of any day, as the order is now.
pub fn of_order(conn: &Connection, id: i64) -> Result<Document, OrderError> {
    let order = orders::find(conn, id)?;
    let settings = settings::load(conn)?;
    let ticket = Ticket::new(&order, Restaurant::new(restaurant_name(conn)?, &settings));
    let paper = settings.paper_mm;
    Ok(Document { paper_mm: paper, columns: paper.columns(), lines: layout(&ticket, paper) })
}

fn printable_lines(text: &str) -> Vec<String> {
    text.lines().map(printable).collect()
}

fn void_reason(order: &Order) -> Option<String> {
    let reason = order.cancel_reason.as_deref().unwrap_or(labels::UNDONE);
    (order.status == Status::Cancelled).then(|| printable(reason))
}
