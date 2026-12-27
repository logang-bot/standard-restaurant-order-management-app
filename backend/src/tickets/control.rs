//! The numbers of a business day, and whether any is missing.

use chrono::NaiveDate;
use rusqlite::Connection;
use serde::Serialize;

use crate::orders::{self, Order};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Day {
    pub business_day: NaiveDate,
    /// The current business day.
    pub today: NaiveDate,
    /// By number.
    pub orders: Vec<Order>,
    pub missing: Vec<Gap>,
}

/// Numbers without an order, both ends included. As ranges, because a single
/// wrong number would otherwise be thousands of them.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Gap {
    pub from: i64,
    pub to: i64,
}

/// The day that was chosen, or the current one.
pub fn day(conn: &Connection, today: NaiveDate, chosen: Option<NaiveDate>) -> rusqlite::Result<Day> {
    let business_day = chosen.unwrap_or(today);
    let orders = orders::of_day(conn, business_day)?;
    let missing = gaps(orders.iter().map(|order| order.number));
    Ok(Day { business_day, today, orders, missing })
}

/// What is missing between 1 and the last of `numbers`, which go up.
fn gaps(numbers: impl Iterator<Item = i64>) -> Vec<Gap> {
    let mut expected = 1;
    let mut missing = Vec::new();
    for number in numbers {
        if number > expected {
            missing.push(Gap { from: expected, to: number - 1 });
        }
        expected = number + 1;
    }
    missing
}

#[cfg(test)]
mod tests {
    use super::*;

    fn missing(numbers: &[i64]) -> Vec<(i64, i64)> {
        gaps(numbers.iter().copied()).iter().map(|gap| (gap.from, gap.to)).collect()
    }

    #[test]
    fn a_gap_is_what_has_no_order_up_to_the_last_one() {
        assert_eq!(missing(&[]), []);
        assert_eq!(missing(&[1, 2, 3]), []);
        assert_eq!(missing(&[1, 3]), [(2, 2)]);
        assert_eq!(missing(&[1, 2, 4, 8]), [(3, 3), (5, 7)]);
        assert_eq!(missing(&[2, 3]), [(1, 1)]);
        assert_eq!(missing(&[1, 2, 9999]), [(3, 9998)]);
    }
}
