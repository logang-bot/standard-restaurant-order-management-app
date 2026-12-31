//! How much was sold: in all, for here or to take away, and in each hour. All
//! of it comes from one list of sales, so the parts always add up.

use chrono::{DateTime, Local, NaiveDate, NaiveTime, Timelike, Utc};
use rusqlite::{Connection, Row};
use serde::Serialize;

use super::period::Period;
use crate::db::columns::parsed;
use crate::orders::Service;

const HOURS_IN_DAY: usize = 24;

/// What makes `orders o` a sale of the days `?1` to `?2`: that it wasn't
/// cancelled, whatever its status. Undoing it also cancels it.
pub(super) const SOLD: &str = "o.business_day BETWEEN ?1 AND ?2 AND o.status <> 'cancelled'";

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Totals {
    #[serde(flatten)]
    pub sold: Amount,
    /// For each order, rounded to the nearest centavo. `None` without orders.
    pub average_centavos: Option<i64>,
    pub services: Services,
    pub hours: Vec<Hour>,
}

/// An order that counts, as it is now.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Sale {
    pub day: NaiveDate,
    pub at: DateTime<Utc>,
    pub service: Service,
    pub total_centavos: i64,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Amount {
    pub orders: i64,
    pub total_centavos: i64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Services {
    pub dine_in: Amount,
    pub takeaway: Amount,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct Hour {
    /// From 0 to 23, in the laptop's time.
    pub hour: usize,
    #[serde(flatten)]
    pub amount: Amount,
}

impl Totals {
    /// Of a business day that starts at `start`, or of several.
    pub fn of(sales: &[Sale], start: NaiveTime) -> Self {
        let sold = Amount::of(sales);
        let average_centavos = sold.average_centavos();
        Self { sold, average_centavos, services: Services::of(sales), hours: by_hour(sales, start) }
    }
}

impl Amount {
    fn of<'a>(sales: impl IntoIterator<Item = &'a Sale>) -> Self {
        sales.into_iter().fold(Self::default(), |sum, sale| sum.plus(Self::from(sale)))
    }

    pub(super) fn plus(self, other: Self) -> Self {
        Self { orders: self.orders + other.orders, total_centavos: self.total_centavos + other.total_centavos }
    }

    fn average_centavos(self) -> Option<i64> {
        (self.orders > 0).then(|| (self.total_centavos + self.orders / 2) / self.orders)
    }
}

impl From<&Sale> for Amount {
    fn from(sale: &Sale) -> Self {
        Self { orders: 1, total_centavos: sale.total_centavos }
    }
}

impl Services {
    fn of(sales: &[Sale]) -> Self {
        let of = |service| Amount::of(sales.iter().filter(|sale| sale.service == service));
        Self { dine_in: of(Service::DineIn), takeaway: of(Service::Takeaway) }
    }
}

/// Every sale of the period, in no order.
pub(super) fn sales_in(conn: &Connection, period: Period) -> rusqlite::Result<Vec<Sale>> {
    let query = format!("SELECT o.business_day, o.created_at, o.service, o.total_centavos FROM orders o WHERE {SOLD}");
    conn.prepare(&query)?.query_map([period.from.to_string(), period.to.to_string()], read_sale)?.collect()
}

fn read_sale(row: &Row) -> rusqlite::Result<Sale> {
    Ok(Sale { day: parsed(row, 0)?, at: parsed(row, 1)?, service: row.get(2)?, total_centavos: row.get(3)? })
}

/// Each hour from the first one with sales to the last, in the order of a
/// business day that starts at `start`.
fn by_hour(sales: &[Sale], start: NaiveTime) -> Vec<Hour> {
    let opening = start.hour() as usize;
    let mut places = [Amount::default(); HOURS_IN_DAY];
    for sale in sales {
        let place = (hour_of(sale) + HOURS_IN_DAY - opening) % HOURS_IN_DAY;
        places[place] = places[place].plus(sale.into());
    }
    let hours = places.into_iter().enumerate();
    let hours = hours.map(|(place, amount)| Hour { hour: (place + opening) % HOURS_IN_DAY, amount });
    without_empty_ends(hours.collect())
}

fn hour_of(sale: &Sale) -> usize {
    sale.at.with_timezone(&Local).hour() as usize
}

fn without_empty_ends(hours: Vec<Hour>) -> Vec<Hour> {
    let has_sales = |hour: &Hour| hour.amount.orders > 0;
    let first = hours.iter().position(has_sales).unwrap_or(hours.len());
    let after_last = hours.iter().rposition(has_sales).map_or(first, |last| last + 1);
    hours[first..after_last].to_vec()
}
