//! Finding a reservation of any day, for the customer who doesn't remember it.

use rusqlite::params;
use serde::Serialize;

use super::content::{digits_of, is_phone};
use super::read::{Reader, Wanted};
use super::{Reservation, Result, invalid};
use crate::text::name_key;

/// How many reservations a search gives.
const MAX_FOUND: usize = 50;

/// What a search found.
#[derive(Debug, Serialize)]
pub struct Found {
    pub reservations: Vec<Reservation>,
    /// There are more than those.
    pub more: bool,
}

/// The reservations with that text in the name or, when it can be part of a phone
/// number, with those digits in it. From today on first, the soonest first, and
/// then the past ones, the latest first.
pub fn search(reader: Reader, text: &str) -> Result<Found> {
    let key = name_key(text);
    if key.is_empty() {
        return Err(invalid("text is required"));
    }
    let digits = Some(digits_of(text)).filter(|digits| is_phone(text.trim()) && !digits.is_empty());
    let mut reservations = reader.select(&best_first(), params![key, digits, reader.today.to_string(), MAX_FOUND as i64 + 1])?;
    let more = reservations.len() > MAX_FOUND;
    reservations.truncate(MAX_FOUND);
    Ok(Found { reservations, more })
}

fn best_first() -> Wanted<'static> {
    Wanted {
        condition: "instr(r.customer_key, ?1) OR instr(r.phone_digits, ?2)",
        order_by: "r.business_day >= ?3 DESC, CASE WHEN r.business_day >= ?3 THEN r.starts_at END, r.starts_at DESC, r.id LIMIT ?4",
    }
}
