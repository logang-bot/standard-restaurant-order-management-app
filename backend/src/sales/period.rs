//! The days that a request for the sales is about.

use chrono::{Datelike, Days, NaiveDate};
use serde::{Deserialize, Serialize};

/// A period by its name. What it means depends on the current business day.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Named {
    Today,
    Yesterday,
    ThisWeek,
    ThisMonth,
    LastMonth,
}

/// What a request says: a name, or a first and a last day. Nothing is today.
#[derive(Debug, Clone, Copy, Default, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Asked {
    pub period: Option<Named>,
    pub from: Option<NaiveDate>,
    pub to: Option<NaiveDate>,
}

/// Business days, both ends included. The first one is never after the last.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct Period {
    pub from: NaiveDate,
    pub to: NaiveDate,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, thiserror::Error)]
pub enum PeriodError {
    #[error("either a period or two days, not both")]
    NameAndDays,
    #[error("from and to go together")]
    OneDayMissing,
    #[error("from is after to")]
    Backwards,
    #[error("to is after the current business day")]
    AfterToday,
}

impl Asked {
    pub fn resolve(self, today: NaiveDate) -> Result<Period, PeriodError> {
        match (self.period, self.from, self.to) {
            (named, None, None) => Ok(named.unwrap_or(Named::Today).as_of(today)),
            (None, Some(from), Some(to)) => Period::chosen(from, to, today),
            (Some(_), _, _) => Err(PeriodError::NameAndDays),
            _ => Err(PeriodError::OneDayMissing),
        }
    }
}

impl Named {
    fn as_of(self, today: NaiveDate) -> Period {
        let yesterday = today - Days::new(1);
        match self {
            Self::Today => Period { from: today, to: today },
            Self::Yesterday => Period { from: yesterday, to: yesterday },
            Self::ThisWeek => Period { from: monday_of(today), to: today },
            Self::ThisMonth => Period { from: first_of_month(today), to: today },
            Self::LastMonth => month_before(today),
        }
    }
}

fn monday_of(day: NaiveDate) -> NaiveDate {
    day - Days::new(day.weekday().num_days_from_monday().into())
}

pub(super) fn first_of_month(day: NaiveDate) -> NaiveDate {
    day - Days::new(day.day0().into())
}

fn month_before(day: NaiveDate) -> Period {
    let to = first_of_month(day) - Days::new(1);
    Period { from: first_of_month(to), to }
}

impl Period {
    fn chosen(from: NaiveDate, to: NaiveDate, today: NaiveDate) -> Result<Self, PeriodError> {
        if from > to {
            return Err(PeriodError::Backwards);
        }
        if to > today {
            return Err(PeriodError::AfterToday);
        }
        Ok(Self { from, to })
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn day(text: &str) -> NaiveDate {
        text.parse().unwrap()
    }

    fn named(period: Named, today: &str) -> [String; 2] {
        let asked = Asked { period: Some(period), ..Asked::default() };
        let Period { from, to } = asked.resolve(day(today)).unwrap();
        [from.to_string(), to.to_string()]
    }

    fn range(from: Option<&str>, to: Option<&str>) -> Asked {
        Asked { period: None, from: from.map(day), to: to.map(day) }
    }

    /// Each day, with the one before it, the Monday of its week and the month
    /// before it. The first three are a Monday, a Wednesday and a Sunday.
    const AS_OF: [(&str, &str, &str, [&str; 2]); 6] = [
        ("2026-12-28", "2026-12-27", "2026-12-28", ["2026-11-01", "2026-11-30"]),
        ("2026-12-30", "2026-12-29", "2026-12-28", ["2026-11-01", "2026-11-30"]),
        ("2026-12-27", "2026-12-26", "2026-12-21", ["2026-11-01", "2026-11-30"]),
        ("2027-01-01", "2026-12-31", "2026-12-28", ["2026-12-01", "2026-12-31"]),
        ("2027-03-31", "2027-03-30", "2027-03-29", ["2027-02-01", "2027-02-28"]),
        ("2028-03-01", "2028-02-29", "2028-02-28", ["2028-02-01", "2028-02-29"]),
    ];

    #[test]
    fn a_name_means_the_days_it_has_as_of_today() {
        for (today, yesterday, monday, last_month) in AS_OF {
            let first = format!("{}-01", &today[..7]);
            assert_eq!(named(Named::Today, today), [today, today]);
            assert_eq!(named(Named::Yesterday, today), [yesterday, yesterday], "{today}");
            assert_eq!(named(Named::ThisWeek, today), [monday, today], "{today}");
            assert_eq!(named(Named::ThisMonth, today), [first.as_str(), today], "{today}");
            assert_eq!(named(Named::LastMonth, today), last_month, "{today}");
        }
    }

    #[test]
    fn nothing_is_today() {
        let today = day("2026-12-20");
        assert_eq!(Asked::default().resolve(today), Ok(Period { from: today, to: today }));
    }

    #[test]
    fn chosen_days_can_be_one_and_can_end_today() {
        let today = day("2026-12-20");
        for (from, to) in [("2026-12-01", "2026-12-10"), ("2026-12-10", "2026-12-10"), ("2024-02-29", "2026-12-20")] {
            let period = range(Some(from), Some(to)).resolve(today);
            assert_eq!(period, Ok(Period { from: day(from), to: day(to) }));
        }
    }

    /// The first day, the last one, and why they are refused.
    const REFUSED: [(Option<&str>, Option<&str>, PeriodError); 4] = [
        (Some("2026-12-20"), Some("2026-12-10"), PeriodError::Backwards),
        (Some("2026-12-01"), Some("2026-12-21"), PeriodError::AfterToday),
        (Some("2026-12-01"), None, PeriodError::OneDayMissing),
        (None, Some("2026-12-01"), PeriodError::OneDayMissing),
    ];

    #[test]
    fn days_that_make_no_period_are_refused() {
        for (from, to, expected) in REFUSED {
            assert_eq!(range(from, to).resolve(day("2026-12-20")), Err(expected), "{from:?} to {to:?}");
        }
    }

    #[test]
    fn a_name_and_days_are_refused() {
        for to in [None, Some("2026-12-10")] {
            let asked = Asked { period: Some(Named::Today), ..range(Some("2026-12-01"), to) };
            assert_eq!(asked.resolve(day("2026-12-20")), Err(PeriodError::NameAndDays));
        }
    }

    #[test]
    fn a_name_or_a_day_that_does_not_exist_is_not_read() {
        let read = serde_json::from_value::<Asked>;
        assert!(read(json!({ "period": "last_month" })).is_ok());
        assert!(read(json!({ "from": "2026-02-28", "to": "2026-03-01" })).is_ok());
        for wrong in [json!({ "period": "ayer" }), json!({ "from": "2026-02-30" }), json!({ "to": "20/12" }), json!({ "day": "2026-12-20" })] {
            assert!(read(wrong.clone()).is_err(), "{wrong}");
        }
    }
}
