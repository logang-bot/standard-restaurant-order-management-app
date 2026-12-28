//! When reservations are taken: lunch and dinner, each on or off, with its start
//! and its end. The usual hours and those of one day obey the same rules.

use std::ops::Range;

use rusqlite::Connection;
use serde::{Deserialize, Serialize};

use super::{Result, Shift};
use super::time::{DAY_MINUTES, Time};
use crate::settings::{get, set};

const USUAL_HOURS: &str = "reservations.hours";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(try_from = "UncheckedHours")]
pub struct Hours {
    pub lunch: ShiftHours,
    pub dinner: ShiftHours,
}

/// One that is off keeps its times for when it is turned on again.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ShiftHours {
    pub open: bool,
    pub starts: Time,
    /// Not included. Up to 04:00, the end of the business day.
    pub ends: Time,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct UncheckedHours {
    lunch: ShiftHours,
    dinner: ShiftHours,
}

impl Hours {
    /// The shift that a time belongs to, if any.
    pub fn shift_at(&self, time: Time) -> Option<Shift> {
        [Shift::Lunch, Shift::Dinner].into_iter().find(|shift| self.include(*shift, time))
    }

    pub fn include(&self, shift: Shift, time: Time) -> bool {
        let hours = match shift {
            Shift::Lunch => self.lunch,
            Shift::Dinner => self.dinner,
        };
        hours.open && hours.minutes().contains(&time.minute())
    }
}

impl Default for Hours {
    fn default() -> Self {
        let open = |starts: &str, ends: &str| ShiftHours {
            open: true,
            starts: starts.parse().expect("a valid time"),
            ends: ends.parse().expect("a valid time"),
        };
        Self { lunch: open("11:00", "16:00"), dinner: open("18:00", "23:00") }
    }
}

impl TryFrom<UncheckedHours> for Hours {
    type Error = &'static str;

    fn try_from(UncheckedHours { lunch, dinner }: UncheckedHours) -> std::result::Result<Self, Self::Error> {
        if lunch.minutes().is_empty() || dinner.minutes().is_empty() {
            return Err("a shift must end after it starts, by 04:00 at the latest");
        }
        if lunch.open && dinner.open && lunch.minutes().end > dinner.minutes().start {
            return Err("lunch must end before dinner starts");
        }
        Ok(Self { lunch, dinner })
    }
}

impl ShiftHours {
    fn minutes(&self) -> Range<i64> {
        let end = match self.ends.minute() {
            0 => DAY_MINUTES,
            minute => minute,
        };
        self.starts.minute()..end
    }
}

/// The hours of every day without its own. The default ones when they were never
/// saved or can't be read.
pub fn usual(conn: &Connection) -> rusqlite::Result<Hours> {
    Ok(get(conn, USUAL_HOURS)?.and_then(|text| serde_json::from_str(&text).ok()).unwrap_or_default())
}

/// Gives `true`: there was something to save.
pub(super) fn save_usual(conn: &Connection, hours: &Hours) -> Result<bool> {
    set(conn, USUAL_HOURS, &to_json(hours))?;
    Ok(true)
}

pub(super) fn to_json(hours: &Hours) -> String {
    serde_json::to_string(hours).expect("hours always serialise")
}

#[cfg(test)]
mod tests {
    use serde_json::{Value, json};

    use super::*;
    use crate::db::{MIGRATIONS, open_and_migrate};

    type Times = (bool, &'static str, &'static str);
    const LUNCH: Times = (true, "11:00", "16:00");
    const DINNER: Times = (true, "18:00", "23:00");

    fn unchecked(lunch: Times, dinner: Times) -> Value {
        let shift = |(open, starts, ends): Times| json!({ "open": open, "starts": starts, "ends": ends });
        json!({ "lunch": shift(lunch), "dinner": shift(dinner) })
    }

    fn hours(lunch: Times, dinner: Times) -> Option<Hours> {
        serde_json::from_value(unchecked(lunch, dinner)).ok()
    }

    fn shift_at(hours: &Hours, time: &str) -> Option<Shift> {
        hours.shift_at(time.parse().unwrap())
    }

    #[test]
    fn the_default_hours_are_those_of_the_spec() {
        assert_eq!(Hours::default(), hours(LUNCH, DINNER).unwrap());
    }

    #[test]
    fn a_shift_ends_after_it_starts() {
        assert!(hours((true, "16:00", "11:00"), DINNER).is_none());
        assert!(hours((true, "12:00", "12:00"), DINNER).is_none());
        assert!(hours((false, "16:00", "11:00"), DINNER).is_none(), "also when it is off");
        assert!(hours((true, "11:00", "11:01"), DINNER).is_some());
    }

    #[test]
    fn a_shift_ends_by_four() {
        assert!(hours(LUNCH, (true, "19:00", "01:00")).is_some());
        assert!(hours(LUNCH, (true, "19:00", "04:00")).is_some());
        assert!(hours(LUNCH, (true, "19:00", "04:01")).is_none());
        assert!(hours(LUNCH, (true, "03:00", "04:00")).is_some());
    }

    #[test]
    fn lunch_ends_before_dinner_unless_one_is_off() {
        assert!(hours((true, "11:00", "19:00"), DINNER).is_none());
        assert!(hours((true, "11:00", "17:00"), (true, "17:00", "23:00")).is_some());
        assert!(hours((true, "11:00", "20:00"), (false, "18:00", "23:00")).is_some());
        assert!(hours((false, "11:00", "20:00"), DINNER).is_some());
        assert!(hours((false, "11:00", "16:00"), (false, "18:00", "23:00")).is_some());
    }

    #[test]
    fn a_time_belongs_to_the_shift_that_includes_it_without_its_end() {
        let usual = Hours::default();
        assert!(["11:00", "15:59"].iter().all(|time| shift_at(&usual, time) == Some(Shift::Lunch)));
        assert!(["18:00", "22:59"].iter().all(|time| shift_at(&usual, time) == Some(Shift::Dinner)));
        assert!(["10:59", "16:00", "17:59", "23:00", "00:30"].iter().all(|time| shift_at(&usual, time).is_none()));
    }

    #[test]
    fn a_late_dinner_goes_on_after_midnight() {
        let late = hours(LUNCH, (true, "18:00", "04:00")).unwrap();
        assert!(["23:00", "00:30", "03:59"].iter().all(|time| shift_at(&late, time) == Some(Shift::Dinner)));
        assert_eq!(shift_at(&late, "04:00"), None);
    }

    #[test]
    fn a_shift_that_is_off_takes_no_time() {
        let no_dinner = hours(LUNCH, (false, "18:00", "23:00")).unwrap();
        assert_eq!(shift_at(&no_dinner, "20:00"), None);
        assert_eq!(shift_at(&no_dinner, "13:00"), Some(Shift::Lunch));
    }

    #[test]
    fn one_shift_right_after_the_other_shares_no_time() {
        let joined = hours((true, "11:00", "17:00"), (true, "17:00", "23:00")).unwrap();
        assert_eq!(shift_at(&joined, "16:59"), Some(Shift::Lunch));
        assert_eq!(shift_at(&joined, "17:00"), Some(Shift::Dinner));
    }

    #[test]
    fn the_usual_hours_are_the_default_until_they_can_be_read() {
        let folder = tempfile::tempdir().unwrap();
        let conn = open_and_migrate(folder.path(), MIGRATIONS).unwrap();
        assert_eq!(usual(&conn).unwrap(), Hours::default());
        for unreadable in ["", "{}", &unchecked((true, "16:00", "11:00"), DINNER).to_string()] {
            set(&conn, USUAL_HOURS, unreadable).unwrap();
            assert_eq!(usual(&conn).unwrap(), Hours::default(), "{unreadable}");
        }
        let late = hours(LUNCH, (true, "19:00", "01:00")).unwrap();
        save_usual(&conn, &late).unwrap();
        assert_eq!(usual(&conn).unwrap(), late);
    }
}
