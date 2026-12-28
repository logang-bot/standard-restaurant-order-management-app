//! Times of the clock, to the minute, within a business day.

use std::fmt::{self, Display, Formatter};
use std::str::FromStr;

use chrono::{NaiveDate, NaiveDateTime, NaiveTime};
use serde::de::Error;
use serde::{Deserialize, Deserializer, Serialize, Serializer};

use crate::business_day::{DEFAULT_START, time_within};

pub(super) const DAY_MINUTES: i64 = 24 * 60;

const TIME: &str = "%H:%M";
const LOCAL: &str = "%Y-%m-%dT%H:%M";

/// A time of the day, such as `20:00`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Time(NaiveTime);

impl Time {
    /// Minutes since the business day started, so 01:00 comes after 23:00. The
    /// only place that knows it.
    pub(super) fn minute(self) -> i64 {
        (self.0 - DEFAULT_START).num_minutes().rem_euclid(DAY_MINUTES)
    }
}

impl FromStr for Time {
    type Err = &'static str;

    fn from_str(text: &str) -> Result<Self, Self::Err> {
        let parsed = NaiveTime::parse_from_str(text, TIME).ok().filter(|_| text.len() == 5);
        parsed.map(Self).ok_or("a time must look like 20:00")
    }
}

impl Display for Time {
    fn fmt(&self, f: &mut Formatter<'_>) -> fmt::Result {
        self.0.format(TIME).fmt(f)
    }
}

impl Serialize for Time {
    fn serialize<S: Serializer>(&self, to: S) -> Result<S::Ok, S::Error> {
        to.collect_str(self)
    }
}

impl<'de> Deserialize<'de> for Time {
    fn deserialize<D: Deserializer<'de>>(input: D) -> Result<Self, D::Error> {
        String::deserialize(input)?.parse().map_err(D::Error::custom)
    }
}

/// When a reservation is, as the clock on the wall says it: "at eight" stays at
/// eight if the laptop's time zone is corrected.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub struct StartsAt(NaiveDateTime);

impl StartsAt {
    pub fn new(day: NaiveDate, time: Time) -> Self {
        Self(time_within(day, time.0, DEFAULT_START))
    }

    pub fn time(self) -> Time {
        Time(self.0.time())
    }
}

impl FromStr for StartsAt {
    type Err = chrono::ParseError;

    fn from_str(text: &str) -> Result<Self, Self::Err> {
        NaiveDateTime::parse_from_str(text, LOCAL).map(Self)
    }
}

impl Display for StartsAt {
    fn fmt(&self, f: &mut Formatter<'_>) -> fmt::Result {
        self.0.format(LOCAL).fmt(f)
    }
}

impl Serialize for StartsAt {
    fn serialize<S: Serializer>(&self, to: S) -> Result<S::Ok, S::Error> {
        to.collect_str(self)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_time_is_written_with_two_digits_and_a_colon() {
        assert_eq!("20:00".parse::<Time>().unwrap().to_string(), "20:00");
        for wrong in ["8:00", "20", "2000", "24:00", "12:60", "20:00:00", "ocho", ""] {
            assert!(wrong.parse::<Time>().is_err(), "{wrong}");
        }
    }

    #[test]
    fn the_minutes_of_a_day_start_at_four() {
        let minute = |time: &str| time.parse::<Time>().unwrap().minute();
        assert_eq!([minute("04:00"), minute("23:00"), minute("01:00"), minute("03:59")], [0, 1140, 1260, 1439]);
    }

    #[test]
    fn a_reservation_after_midnight_has_the_next_date() {
        let at = |time: &str| StartsAt::new("2026-12-26".parse().unwrap(), time.parse().unwrap());
        assert_eq!(at("20:00").to_string(), "2026-12-26T20:00");
        assert_eq!(at("00:30").to_string(), "2026-12-27T00:30");
        assert!(at("23:00") < at("00:30"));
        assert_eq!("2026-12-27T00:30".parse::<StartsAt>().unwrap().time(), "00:30".parse().unwrap());
    }
}
