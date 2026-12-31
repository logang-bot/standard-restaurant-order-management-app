//! The sales of each day or month of a period, also of those without any.

use std::collections::BTreeMap;

use chrono::{Days, Months, NaiveDate};
use serde::Serialize;

use super::period::{Period, first_of_month};
use super::totals::{Amount, Sale};

/// The most that is shown by day: any two whole months.
const MAX_DAYS: i64 = 62;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Unit {
    Day,
    Month,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Timeline {
    pub unit: Unit,
    pub bars: Vec<Bar>,
}

/// A day, or the days of a month that are in the period.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Bar {
    pub from: NaiveDate,
    pub to: NaiveDate,
    #[serde(flatten)]
    pub amount: Amount,
}

impl Timeline {
    /// `None` for a single day, whose total already says it. It doesn't begin
    /// before `first_order`, the day of the first order that the app has.
    pub fn of(sales: &[Sale], period: Period, first_order: Option<NaiveDate>) -> Option<Self> {
        if period.from == period.to {
            return None;
        }
        let used = Period { from: period.from.max(first_order.unwrap_or(period.from)), to: period.to };
        let unit = if (used.to - used.from).num_days() < MAX_DAYS { Unit::Day } else { Unit::Month };
        let by_day = amounts_by_day(sales);
        let bars = spans(used, unit).into_iter().map(|span| Bar::of(span, &by_day)).collect();
        Some(Self { unit, bars })
    }
}

impl Bar {
    fn of(Period { from, to }: Period, by_day: &BTreeMap<NaiveDate, Amount>) -> Self {
        let amount = by_day.range(from..=to).fold(Amount::default(), |sum, (_, amount)| sum.plus(*amount));
        Self { from, to, amount }
    }
}

fn amounts_by_day(sales: &[Sale]) -> BTreeMap<NaiveDate, Amount> {
    let mut by_day = BTreeMap::<NaiveDate, Amount>::new();
    for sale in sales {
        let amount = by_day.entry(sale.day).or_default();
        *amount = amount.plus(sale.into());
    }
    by_day
}

/// The days or months of a period, in order. None if it ends before it starts.
fn spans(period: Period, unit: Unit) -> Vec<Period> {
    let mut spans = Vec::new();
    let mut from = period.from;
    while from <= period.to {
        let to = last_day(from, unit).min(period.to);
        spans.push(Period { from, to });
        from = to + Days::new(1);
    }
    spans
}

fn last_day(day: NaiveDate, unit: Unit) -> NaiveDate {
    match unit {
        Unit::Day => day,
        Unit::Month => first_of_month(day) + Months::new(1) - Days::new(1),
    }
}
