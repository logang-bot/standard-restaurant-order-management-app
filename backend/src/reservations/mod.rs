//! The reservations that customers make by phone, and the rules they obey,
//! whichever window sends them.
//!
//! As with the orders, each change is one immediate transaction with one reading
//! of the clock, and a refusal changes nothing.

pub mod book;
pub mod content;
pub mod day;
pub mod day_hours;
mod history;
mod holding;
pub mod hours;
pub mod read;
pub mod search;
pub mod status;
pub mod time;

use chrono::{DateTime, NaiveDate, Utc};
use serde::Serialize;

use crate::db::columns::text_enum;
use crate::orders::Author;

pub use book::{change, take};
pub use content::{NewReservation, ReservationChange};
pub use history::Desk;
pub use hours::Hours;
pub use status::{move_to, undo};
pub use time::{StartsAt, Time};

/// Published after every saved change to a reservation or to the hours.
pub const RESERVATIONS_CHANGED: &str = "reservations.changed";

/// How many days from today can be reserved.
pub const LAST_DAY: u64 = 365;

/// How long a change of status can be undone. The window offers it for 5
/// seconds; the rest is for a slow click or a slow laptop.
const UNDO_SECONDS: i64 = 30;

#[derive(Debug, thiserror::Error)]
pub enum ReservationError {
    #[error("{0}")]
    Invalid(String),
    #[error("a table is hidden, or held by another reservation")]
    TableUnavailable(Vec<ReservedTable>),
    #[error("no reservations are taken at that time")]
    OutsideHours(Box<Hours>),
    #[error("{count} reservations would be left out of the hours")]
    HoursLeaveOut { count: usize, day: NaiveDate },
    #[error("that key belongs to reservation {}, which is different", .0.id)]
    KeyUsed(Box<Reservation>),
    #[error("the reservation is not booked any more")]
    NotEditable,
    #[error("the reservation has changed since that version")]
    Changed(Box<Reservation>),
    #[error("the reservation can not go from the status it has to that one")]
    StatusChanged,
    #[error("that was done more than {UNDO_SECONDS} seconds ago")]
    UndoExpired,
    #[error("no such reservation")]
    NotFound,
    #[error("no such table")]
    TableNotFound,
    #[error("reservation query failed: {0}")]
    Db(#[from] rusqlite::Error),
}

type Result<T> = std::result::Result<T, ReservationError>;

fn invalid(message: impl Into<String>) -> ReservationError {
    ReservationError::Invalid(message.into())
}

text_enum!(
    /// Decided by the time and the hours of the day when it is taken, and kept
    /// even if they change: its tables stay promised for the same one.
    Shift { Lunch = "lunch", Dinner = "dinner" }
);

text_enum!(Status { Booked = "booked", Arrived = "arrived", NoShow = "no_show", Cancelled = "cancelled" });

impl Status {
    /// Whether nobody else can have its tables.
    fn holds_tables(self) -> bool {
        matches!(self, Self::Booked | Self::Arrived)
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Reservation {
    pub id: i64,
    pub business_day: NaiveDate,
    pub shift: Shift,
    pub starts_at: StartsAt,
    /// Its shift is off, or doesn't include its time any more. Only for what is
    /// still to come.
    pub outside_hours: bool,
    pub customer_name: String,
    pub phone: String,
    /// `None` when the customer didn't say how many.
    pub people: Option<i64>,
    pub note: String,
    /// In the manager's order.
    pub tables: Vec<ReservedTable>,
    pub status: Status,
    /// Goes up with each change.
    pub version: i64,
    pub created_at: DateTime<Utc>,
    pub created_by: Author,
}

/// A table with the name and the seats it has now.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ReservedTable {
    pub id: i64,
    pub name: String,
    pub seats: i64,
}

/// A reservation after a request that was accepted.
#[derive(Debug)]
pub struct Saved {
    pub reservation: Reservation,
    /// `false` when it already was like that.
    pub changed: bool,
}
