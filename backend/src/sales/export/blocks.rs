//! What *Resumen* says, block by block. Its columns always mean the same, so
//! that the amounts are one below the other.

use chrono::{NaiveDate, NaiveDateTime};

use super::labels;
use crate::orders::Service;
use crate::sales::Report;
use crate::sales::cancelled::{Cancelled, Reason};
use crate::sales::dishes::{Category, Dish, Menu, Sold};
use crate::sales::timeline::{Bar, Timeline, Unit};
use crate::sales::totals::{Amount, Hour, Services};

const HOURS_IN_DAY: usize = 24;

pub(super) enum Value {
    Empty,
    Text(String),
    Day(NaiveDate),
    Moment(NaiveDateTime),
    /// Of the total, from 0 to 1.
    Share(f64),
    Count(i64),
    Centavos(i64),
}

/// What it is about, what it is compared with, how many, and how much.
pub(super) type Row = [Value; 4];

pub(super) struct Block {
    pub title: &'static str,
    /// None when there is nothing below them.
    pub headings: Option<[&'static str; 4]>,
    pub rows: Vec<Row>,
}

/// As *Ventas*, without what only repeats that nothing was sold.
pub(super) fn of(report: &Report) -> Vec<Block> {
    let cancelled = cancelled(&report.cancelled);
    if report.totals.sold.orders == 0 {
        return vec![cancelled];
    }
    let totals = &report.totals;
    let mut blocks: Vec<_> = report.timeline.iter().map(timeline).collect();
    blocks.extend([by_hour(&totals.hours), by_category(&report.menu, totals.sold), by_service(totals.services)]);
    blocks.extend([dishes(&report.menu), cancelled]);
    blocks
}

fn timeline(timeline: &Timeline) -> Block {
    let bars = timeline.bars.iter();
    match timeline.unit {
        Unit::Day => block(labels::BY_DAY, [labels::DAY, "", labels::ORDERS, labels::AMOUNT], bars.map(a_day)),
        Unit::Month => block(labels::BY_MONTH, [labels::FROM, labels::TO, labels::ORDERS, labels::AMOUNT], bars.map(a_month)),
    }
}

fn a_day(bar: &Bar) -> Row {
    with_amount(Value::Day(bar.from), Value::Empty, bar.amount)
}

fn a_month(bar: &Bar) -> Row {
    with_amount(Value::Day(bar.from), Value::Day(bar.to), bar.amount)
}

fn by_hour(hours: &[Hour]) -> Block {
    let name = |hour: usize| text(&labels::hour_range(hour, (hour + 1) % HOURS_IN_DAY));
    let rows = hours.iter().map(|hour| with_amount(name(hour.hour), Value::Empty, hour.amount));
    block(labels::BY_HOUR, [labels::TIME, "", labels::ORDERS, labels::AMOUNT], rows)
}

fn by_category(menu: &Menu, sold: Amount) -> Block {
    let row = |category: &Category| {
        let share = Value::Share(category.sold.total_centavos as f64 / sold.total_centavos.max(1) as f64);
        with_quantity(&category.name, share, category.sold)
    };
    block(labels::BY_CATEGORY, [labels::CATEGORY, labels::SHARE, labels::QUANTITY, labels::AMOUNT], menu.categories.iter().map(row))
}

fn by_service(Services { dine_in, takeaway }: Services) -> Block {
    let row = |(service, amount)| with_amount(text(labels::service(service)), Value::Empty, amount);
    let both = [(Service::DineIn, dine_in), (Service::Takeaway, takeaway)];
    block(labels::SERVICE, [labels::SERVICE, "", labels::ORDERS, labels::AMOUNT], both.map(row))
}

fn dishes(menu: &Menu) -> Block {
    let row = |dish: &Dish| {
        let category = menu.categories.iter().find(|category| category.id == dish.category_id);
        with_quantity(&dish.name, category.map_or(Value::Empty, |category| text(&category.name)), dish.sold)
    };
    block(labels::DISHES, [labels::DISH, labels::CATEGORY, labels::QUANTITY, labels::AMOUNT], menu.dishes.iter().map(row))
}

fn cancelled(Cancelled { orders, reasons, others }: &Cancelled) -> Block {
    if *orders == 0 {
        let none = [text(labels::NONE_CANCELLED), Value::Empty, Value::Empty, Value::Empty];
        return Block { title: labels::CANCELLED, headings: None, rows: vec![none] };
    }
    let others = (*others > 0).then(|| counted(labels::OTHER_REASONS, *others));
    let all = counted(labels::TOTAL, *orders);
    block(labels::CANCELLED, [labels::REASON, "", labels::ORDERS, ""], reasons.iter().map(a_reason).chain(others).chain([all]))
}

fn a_reason(Reason { reason, orders }: &Reason) -> Row {
    counted(reason.as_deref().unwrap_or(labels::UNDONE), *orders)
}

fn counted(name: &str, orders: i64) -> Row {
    [text(name), Value::Empty, Value::Count(orders), Value::Empty]
}

fn with_quantity(name: &str, second: Value, sold: Sold) -> Row {
    [text(name), second, Value::Count(sold.quantity), Value::Centavos(sold.total_centavos)]
}

fn with_amount(first: Value, second: Value, amount: Amount) -> Row {
    [first, second, Value::Count(amount.orders), Value::Centavos(amount.total_centavos)]
}

pub(super) fn text(text: &str) -> Value {
    Value::Text(text.into())
}

fn block(title: &'static str, headings: [&'static str; 4], rows: impl IntoIterator<Item = Row>) -> Block {
    Block { title, headings: Some(headings), rows: rows.into_iter().collect() }
}
