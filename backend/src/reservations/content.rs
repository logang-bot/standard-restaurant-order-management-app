//! What a reservation says, and the limits of each part.

use chrono::{Days, NaiveDate};
use serde::Deserialize;

use super::time::Time;
use super::{LAST_DAY, Result, invalid};
use crate::text::valid_text;

const MAX_CUSTOMER_NAME: usize = 40;
const MAX_PHONE: usize = 20;
const MIN_PHONE_DIGITS: usize = 7;
const PHONE_SIGNS: &str = " +-()";
const MAX_NOTE: usize = 200;
const MAX_PEOPLE: i64 = 200;
const MAX_TABLES: usize = 20;

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct NewReservation {
    /// Made with the form, so sending it again doesn't save it again.
    pub idempotency_key: String,
    pub customer_name: String,
    pub phone: String,
    pub day: NaiveDate,
    pub time: Time,
    /// `None` when the customer didn't say how many.
    #[serde(default)]
    pub people: Option<i64>,
    pub table_ids: Vec<i64>,
    #[serde(default)]
    pub note: String,
}

/// The reservation as it should be, whole.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ReservationChange {
    /// The version the user started from.
    pub version: i64,
    pub customer_name: String,
    pub phone: String,
    pub day: NaiveDate,
    pub time: Time,
    #[serde(default)]
    pub people: Option<i64>,
    pub table_ids: Vec<i64>,
    #[serde(default)]
    pub note: String,
}

/// What the user decides about a reservation. Once checked, it is within the
/// limits, without spaces around its texts and with its tables by ID.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) struct Content {
    pub customer_name: String,
    pub phone: String,
    pub day: NaiveDate,
    pub time: Time,
    pub people: Option<i64>,
    pub tables: Vec<i64>,
    pub note: String,
}

impl Content {
    pub fn checked(self) -> Result<Self> {
        if self.people.is_some_and(|people| !(1..=MAX_PEOPLE).contains(&people)) {
            return Err(invalid(format!("people must be from 1 to {MAX_PEOPLE}")));
        }
        Ok(Self {
            customer_name: valid_name(&self.customer_name)?,
            phone: valid_phone(&self.phone)?,
            tables: valid_tables(self.tables)?,
            note: valid_text("note", &self.note, MAX_NOTE).map_err(invalid)?,
            ..self
        })
    }
}

impl From<NewReservation> for Content {
    fn from(new: NewReservation) -> Self {
        Self {
            customer_name: new.customer_name,
            phone: new.phone,
            day: new.day,
            time: new.time,
            people: new.people,
            tables: new.table_ids,
            note: new.note,
        }
    }
}

impl From<ReservationChange> for Content {
    fn from(change: ReservationChange) -> Self {
        Self {
            customer_name: change.customer_name,
            phone: change.phone,
            day: change.day,
            time: change.time,
            people: change.people,
            tables: change.table_ids,
            note: change.note,
        }
    }
}

/// Only its digits, to search it however it is written.
pub(super) fn digits_of(phone: &str) -> String {
    phone.chars().filter(char::is_ascii_digit).collect()
}

pub(super) fn is_phone(text: &str) -> bool {
    text.chars().all(|c| c.is_ascii_digit() || PHONE_SIGNS.contains(c))
}

/// From today to a year later.
pub(super) fn check_day(day: NaiveDate, today: NaiveDate) -> Result<()> {
    if (today..=last_day(today)).contains(&day) {
        Ok(())
    } else {
        Err(invalid(format!("day must be from today to {LAST_DAY} days later")))
    }
}

pub(super) fn last_day(today: NaiveDate) -> NaiveDate {
    today + Days::new(LAST_DAY)
}

fn valid_name(name: &str) -> Result<String> {
    let name = valid_text("customerName", name, MAX_CUSTOMER_NAME).map_err(invalid)?;
    if name.is_empty() { Err(invalid("customerName is required")) } else { Ok(name) }
}

fn valid_phone(phone: &str) -> Result<String> {
    let phone = valid_text("phone", phone, MAX_PHONE).map_err(invalid)?;
    if is_phone(&phone) && digits_of(&phone).len() >= MIN_PHONE_DIGITS {
        Ok(phone)
    } else {
        Err(invalid(format!("phone must have at least {MIN_PHONE_DIGITS} digits, and only digits, spaces and + - ( )")))
    }
}

fn valid_tables(mut tables: Vec<i64>) -> Result<Vec<i64>> {
    let given = tables.len();
    tables.sort_unstable();
    tables.dedup();
    if tables.len() == given && (1..=MAX_TABLES).contains(&given) {
        Ok(tables)
    } else {
        Err(invalid(format!("a reservation has 1 to {MAX_TABLES} different tables")))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn carla() -> Content {
        Content {
            customer_name: "Carla".into(),
            phone: "70712345".into(),
            day: "2026-12-26".parse().unwrap(),
            time: "20:00".parse().unwrap(),
            people: Some(6),
            tables: vec![4],
            note: "cumpleaños".into(),
        }
    }

    fn is_ok(content: Content) -> bool {
        content.checked().is_ok()
    }

    #[test]
    fn spaces_around_the_texts_do_not_count() {
        let typed = Content { customer_name: "  Carla ".into(), phone: " 70712345 ".into(), note: " cumpleaños\n".into(), ..carla() };
        assert_eq!(typed.checked().unwrap(), carla());
    }

    #[test]
    fn a_name_has_1_to_40_characters() {
        let named = |name: String| Content { customer_name: name, ..carla() };
        assert!(is_ok(named("ñ".repeat(40))));
        assert!(!is_ok(named("ñ".repeat(41))));
        assert!(!is_ok(named("   ".into())));
    }

    #[test]
    fn a_note_has_up_to_200_characters() {
        let noted = |note: String| Content { note, ..carla() };
        assert!(is_ok(noted(String::new())));
        assert!(is_ok(noted("ñ".repeat(200))));
        assert!(!is_ok(noted("ñ".repeat(201))));
    }

    #[test]
    fn people_are_1_to_200_or_unknown() {
        let with = |people| Content { people, ..carla() };
        assert!([None, Some(1), Some(200)].into_iter().all(|people| is_ok(with(people))));
        assert!([Some(0), Some(201), Some(-1)].into_iter().all(|people| !is_ok(with(people))));
    }

    #[test]
    fn a_phone_number_is_kept_as_it_was_typed() {
        for phone in ["70712345", "2 241 5566", "+591 (2) 241-5566", "1234567", "+591 (2) 241-5566 12"] {
            assert_eq!(Content { phone: phone.into(), ..carla() }.checked().unwrap().phone, phone);
        }
    }

    #[test]
    fn a_phone_number_has_7_digits_and_no_other_signs() {
        for phone in ["", "7071", "123456", "Carla", "70712345 ext 2"] {
            assert!(!is_ok(Content { phone: phone.into(), ..carla() }), "{phone}");
        }
        assert!(!is_ok(Content { phone: "1".repeat(21), ..carla() }));
    }

    #[test]
    fn a_reservation_has_1_to_20_different_tables() {
        let at = |tables: Vec<i64>| Content { tables, ..carla() };
        assert!(is_ok(at((1..=20).collect())));
        assert!(!is_ok(at((1..=21).collect())));
        assert!(!is_ok(at(vec![])));
        assert!(!is_ok(at(vec![4, 5, 4])));
        assert_eq!(at(vec![5, 4]).checked().unwrap().tables, [4, 5]);
    }

    #[test]
    fn a_day_is_from_today_to_a_year_later() {
        let today: NaiveDate = "2026-12-21".parse().unwrap();
        let can = |day: &str| check_day(day.parse().unwrap(), today).is_ok();
        assert!(can("2026-12-21") && can("2027-12-21"));
        assert!(!can("2026-12-20") && !can("2027-12-22"));
    }
}
