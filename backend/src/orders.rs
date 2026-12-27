//! The orders and the rules they obey, whichever window sends them.
//!
//! Each change opens its own immediate transaction and reads the clock inside
//! it, so two requests are always handled one after the other, and an order's
//! time and business day come from the same moment. A refusal changes nothing.

use std::collections::{BTreeMap, HashSet};

use chrono::{DateTime, NaiveDate, TimeDelta, Utc};
use rusqlite::types::{Assign, FromSql, FromSqlError, FromSqlResult, ToSql, ValueRef};
use rusqlite::{Connection, OptionalExtension, Row, TransactionBehavior, params};
use serde::{Deserialize, Serialize};

use crate::business_day::{Clock, Moment};
use crate::settings::{self, QueueOrder};
use crate::text::name_key;

/// Published after every saved change to an order, or to which ones are
/// listed.
pub const ORDERS_CHANGED: &str = "orders.changed";

const MAX_CUSTOMER_NAME: usize = 40;
const MAX_LINES: usize = 50;
const MAX_QUANTITY: i64 = 99;
const MAX_NOTE: usize = 80;
const MAX_REASON: usize = 80;
/// How many orders a search gives.
const MAX_FOUND: usize = 50;
/// How long a registration or a move can be undone. The window offers it for 8
/// and 5 seconds; the rest is for a slow click or a slow laptop. Without a
/// limit it would be a way to cancel an order without a reason, or to go
/// backwards.
const UNDO_SECONDS: i64 = 30;
/// 16 random bytes.
const KEY_LENGTH: usize = 32;

#[derive(Debug, thiserror::Error)]
pub enum OrderError {
    #[error("{0}")]
    Invalid(String),
    #[error("that key belongs to order {}, which is different", .0.id)]
    KeyUsed(Box<Order>),
    #[error("a dish is hidden or sold out")]
    ItemUnavailable,
    #[error("the total is not the one of the lines")]
    TotalChanged,
    #[error("order {} looks the same", order.id)]
    Duplicate { order: Box<Order>, matched: Match },
    #[error("the order is not new any more, or was edited")]
    NotEditable,
    #[error("the order has changed since that version")]
    Changed,
    #[error("the order can not go from the status it has to that one")]
    StatusChanged,
    #[error("that was done more than {UNDO_SECONDS} seconds ago")]
    UndoExpired,
    #[error("no such order")]
    NotFound,
    #[error("no such item")]
    ItemNotFound,
    #[error("order query failed: {0}")]
    Db(#[from] rusqlite::Error),
}

type Result<T> = std::result::Result<T, OrderError>;

/// An enum with the same text in the database and in JSON.
macro_rules! text_enum {
    ($(#[$doc:meta])* $name:ident { $($variant:ident = $text:literal),+ $(,)? }) => {
        $(#[$doc])*
        #[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
        pub enum $name {
            $(#[serde(rename = $text)] $variant),+
        }

        impl ToSql for $name {
            fn to_sql(&self, to: Assign) -> rusqlite::Result<()> {
                match self { $(Self::$variant => $text),+ }.to_sql(to)
            }
        }

        impl FromSql for $name {
            fn column_result(value: ValueRef<'_>) -> FromSqlResult<Self> {
                match value.as_str()? {
                    $($text => Ok(Self::$variant),)+
                    _ => Err(FromSqlError::InvalidType),
                }
            }
        }
    };
}

text_enum!(Service { DineIn = "dine_in", Takeaway = "takeaway" });

text_enum!(Status {
    New = "new",
    Preparing = "preparing",
    Ready = "ready",
    Delivered = "delivered",
    Cancelled = "cancelled",
});

text_enum!(
    /// What happened to an order. The list the database column refers to.
    EventKind {
        Registered = "registered",
        Edited = "edited",
        Undone = "undone",
        Moved = "moved",
        MoveUndone = "move_undone",
        Cancelled = "cancelled",
        PdfSaved = "pdf_saved",
    }
);

/// The events that something happened to the order with. Saving its ticket as a
/// PDF is recorded, but changes neither when it was finished nor what can be
/// undone.
const HAPPENED: &str = "kind <> 'pdf_saved'";

/// Why an order looks like another one.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Match {
    /// The same dishes in the same quantities, whatever the name.
    Items,
    Customer,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Order {
    pub id: i64,
    pub business_day: NaiveDate,
    /// Its number within the business day.
    pub number: i64,
    pub customer_name: String,
    pub service: Service,
    pub status: Status,
    /// Cancelled by undoing the registration.
    pub undone: bool,
    /// Why it was cancelled, unless it was undone.
    pub cancel_reason: Option<String>,
    /// When it was delivered or cancelled. `None` while it is in progress.
    pub finished_at: Option<DateTime<Utc>>,
    /// Goes up with each edit.
    pub version: i64,
    pub total_centavos: i64,
    pub created_at: DateTime<Utc>,
    pub created_by: Author,
    pub lines: Vec<Line>,
}

/// The employee who registered an order, with the name they have now.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Author {
    pub id: i64,
    pub name: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Line {
    pub item_id: i64,
    /// The name and price the dish had when it was added to the order.
    pub name: String,
    pub unit_price_centavos: i64,
    pub quantity: i64,
    pub note: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct NewOrder {
    /// Made with the order, so sending it again doesn't save it again.
    pub idempotency_key: String,
    pub customer_name: String,
    pub service: Service,
    pub lines: Vec<NewLine>,
    /// The total the user saw.
    pub total_centavos: i64,
    /// The order the user was warned about.
    #[serde(default)]
    pub confirmed_duplicate_id: Option<i64>,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct NewLine {
    pub item_id: i64,
    pub quantity: i64,
    #[serde(default)]
    pub note: String,
}

/// The order as it should be, whole: the total has to match all of it.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct OrderEdit {
    /// The version the user started from.
    pub version: i64,
    pub customer_name: String,
    pub service: Service,
    pub lines: Vec<NewLine>,
    /// The total the user saw.
    pub total_centavos: i64,
}

/// What *Pedidos de hoy* shows.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OrderList {
    pub business_day: NaiveDate,
    /// For how long an order counts for the duplicate warning.
    pub duplicate_minutes: u32,
    /// How the window groups them.
    pub queue_order: QueueOrder,
    /// The newest first.
    pub orders: Vec<Order>,
}

/// What a search found.
#[derive(Debug, Serialize)]
pub struct Found {
    pub orders: Vec<Order>,
    /// There are more than those.
    pub more: bool,
}

/// An order after a request that was accepted.
#[derive(Debug)]
pub struct Saved {
    pub order: Order,
    /// `false` when it already was like that.
    pub changed: bool,
}

/// Who saved the ticket of which order as a PDF.
#[derive(Debug, Clone, Copy)]
pub struct PdfSaved {
    pub order: i64,
    pub employee: i64,
}

/// What the user decides about an order, within the limits and without spaces
/// around its texts.
#[derive(PartialEq)]
struct Content {
    customer_name: String,
    service: Service,
    lines: Vec<NewLine>,
}

impl Content {
    fn check(customer_name: &str, service: Service, lines: Vec<NewLine>) -> Result<Self> {
        let customer_name = valid_text("customerName", customer_name, MAX_CUSTOMER_NAME)?;
        if customer_name.is_empty() {
            return Err(invalid("customerName is required"));
        }
        if !(1..=MAX_LINES).contains(&lines.len()) {
            return Err(invalid(format!("an order has 1 to {MAX_LINES} lines")));
        }
        let mut items = HashSet::new();
        let lines = lines
            .into_iter()
            .map(|line| {
                if !(1..=MAX_QUANTITY).contains(&line.quantity) {
                    return Err(invalid(format!("quantity must be from 1 to {MAX_QUANTITY}")));
                }
                if !items.insert(line.item_id) {
                    return Err(invalid(format!("item {} is in two lines", line.item_id)));
                }
                Ok(NewLine { note: valid_text("note", &line.note, MAX_NOTE)?, ..line })
            })
            .collect::<Result<_>>()?;
        Ok(Self { customer_name, service, lines })
    }
}

/// Runs one change in a transaction, with the moment it happens at.
fn write<T>(
    conn: &mut Connection,
    clock: &Clock,
    change: impl FnOnce(&Connection, Moment) -> Result<T>,
) -> Result<T> {
    // Rolled back when dropped by an early return.
    let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let result = change(&tx, clock.moment())?;
    tx.commit()?;
    Ok(result)
}

/// Saves a new order as `employee`.
///
/// The order of the checks decides which refusal the user sees. The key goes
/// first: an order that was saved is returned even if a dish sold out since,
/// and is not a duplicate of itself.
pub fn register(conn: &mut Connection, clock: &Clock, employee: i64, new: NewOrder) -> Result<Saved> {
    let key = valid_key(new.idempotency_key)?;
    let content = Content::check(&new.customer_name, new.service, new.lines)?;
    write(conn, clock, |tx, now| {
        if let Some(order) = select(tx, "o.idempotency_key = ?1", [&key])?.pop() {
            return if registered_content(tx, order.id)? == content {
                Ok(Saved { order, changed: false })
            } else {
                Err(OrderError::KeyUsed(Box::new(order)))
            };
        }
        let lines = priced(tx, now.today, &content.lines, &[])?;
        let total = check_total(&lines, new.total_centavos)?;
        check_duplicates(tx, now, &content.customer_name, &lines, new.confirmed_duplicate_id)?;
        tx.execute(
            "INSERT INTO orders (idempotency_key, business_day, daily_number, customer_name, customer_key,
                                 service, total_centavos, created_by, created_at)
             VALUES (?1, ?2, (SELECT coalesce(max(daily_number), 0) + 1 FROM orders WHERE business_day = ?2),
                     ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                key,
                now.today.to_string(),
                content.customer_name,
                name_key(&content.customer_name),
                content.service,
                total,
                employee,
                settings::format_time(now.at),
            ],
        )?;
        let id = tx.last_insert_rowid();
        insert_lines(tx, id, 1, &lines)?;
        record(tx, id, EventKind::Registered, None, employee, now)?;
        Ok(Saved { order: find(tx, id)?, changed: true })
    })
}

/// What the order was when it was registered. A late retry has to be recognised
/// also after an edit.
fn registered_content(conn: &Connection, order: i64) -> rusqlite::Result<Content> {
    let (customer_name, service) = conn.query_row(
        "SELECT customer_name, service FROM order_events WHERE order_id = ?1 AND kind = ?2",
        params![order, EventKind::Registered],
        |row| Ok((row.get(0)?, row.get(1)?)),
    )?;
    let lines = lines_of(conn, order, 1)?
        .into_iter()
        .map(|line| NewLine { item_id: line.item_id, quantity: line.quantity, note: line.note })
        .collect();
    Ok(Content { customer_name, service, lines })
}

/// Refuses an order that looks like a recent one, except `confirmed` and the
/// ones before it: the user was shown the newest, and wants this one anyway.
///
/// By time and not by business day, so an order at 03:55 still counts at
/// 04:02. One from the future counts too: the laptop's clock was set back, and
/// a warning too many is better than a duplicate.
fn check_duplicates(
    conn: &Connection,
    now: Moment,
    customer_name: &str,
    lines: &[Line],
    confirmed: Option<i64>,
) -> Result<()> {
    let recent = select(
        conn,
        "o.status <> 'cancelled' AND o.created_at > ?1 AND o.id > ?2",
        params![duplicate_cutoff(conn, now)?, confirmed.unwrap_or(0)],
    )?;
    let customer = name_key(customer_name);
    let dishes = quantities(lines);
    for order in recent {
        let matched = if quantities(&order.lines) == dishes {
            Match::Items
        } else if name_key(&order.customer_name) == customer {
            Match::Customer
        } else {
            continue;
        };
        return Err(OrderError::Duplicate { order: Box::new(order), matched });
    }
    Ok(())
}

/// Orders created after this time are recent enough to be a duplicate.
fn duplicate_cutoff(conn: &Connection, now: Moment) -> rusqlite::Result<String> {
    let minutes = settings::duplicate_minutes(conn)?;
    Ok(settings::format_time(now.at - TimeDelta::minutes(minutes.into())))
}

fn quantities(lines: &[Line]) -> BTreeMap<i64, i64> {
    lines.iter().map(|line| (line.item_id, line.quantity)).collect()
}

/// Changes an order that is still new, as `employee`. Its number, its day, and
/// when and by whom it was registered stay.
///
/// Without a duplicate check: the order already passed it, and a correction
/// brings it closer to what the customer said.
pub fn edit(conn: &mut Connection, clock: &Clock, employee: i64, id: i64, edit: OrderEdit) -> Result<Saved> {
    let content = Content::check(&edit.customer_name, edit.service, edit.lines)?;
    write(conn, clock, |tx, now| {
        let order = find(tx, id)?;
        if order.status != Status::New {
            return Err(OrderError::NotEditable);
        }
        if order.version != edit.version {
            return Err(OrderError::Changed);
        }
        let lines = priced(tx, now.today, &content.lines, &order.lines)?;
        let total = check_total(&lines, edit.total_centavos)?;
        if (&content.customer_name, content.service, &lines) == (&order.customer_name, order.service, &order.lines) {
            return Ok(Saved { order, changed: false });
        }
        let version = order.version + 1;
        tx.execute(
            "UPDATE orders SET customer_name = ?2, customer_key = ?3, service = ?4, total_centavos = ?5, version = ?6
             WHERE id = ?1",
            params![
                id,
                content.customer_name,
                name_key(&content.customer_name),
                content.service,
                total,
                version,
            ],
        )?;
        insert_lines(tx, id, version, &lines)?;
        record(tx, id, EventKind::Edited, Some(order.status), employee, now)?;
        Ok(Saved { order: find(tx, id)?, changed: true })
    })
}

/// Cancels an order that was just registered, as `employee`. One that was
/// already undone stays as it is, so a lost answer can be asked for again.
pub fn undo(conn: &mut Connection, clock: &Clock, employee: i64, id: i64) -> Result<Saved> {
    write(conn, clock, |tx, now| {
        let order = find(tx, id)?;
        if order.undone {
            return Ok(Saved { order, changed: false });
        }
        if order.status != Status::New || order.version != 1 {
            return Err(OrderError::NotEditable);
        }
        if now.at - order.created_at > TimeDelta::seconds(UNDO_SECONDS) {
            return Err(OrderError::UndoExpired);
        }
        tx.execute("UPDATE orders SET status = ?2, undone = 1 WHERE id = ?1", params![id, Status::Cancelled])?;
        record(tx, id, EventKind::Undone, Some(order.status), employee, now)?;
        Ok(Saved { order: find(tx, id)?, changed: true })
    })
}

/// Moves an order on to its next status, as `employee`.
///
/// The request says where the order should go, not "one step more". So one that
/// arrives twice, or from two windows, never moves it further than someone
/// asked.
pub fn move_to(conn: &mut Connection, clock: &Clock, employee: i64, id: i64, to: Status) -> Result<Saved> {
    let from = match to {
        Status::Preparing => Status::New,
        Status::Ready => Status::Preparing,
        Status::Delivered => Status::Ready,
        // Reached by undoing a move, and with a reason.
        Status::New | Status::Cancelled => return Err(invalid("an order can't be moved to that status")),
    };
    write(conn, clock, |tx, now| {
        let order = find(tx, id)?;
        if order.status == to {
            return Ok(Saved { order, changed: false });
        }
        if order.status != from {
            return Err(OrderError::StatusChanged);
        }
        set_status(tx, id, to)?;
        record(tx, id, EventKind::Moved, Some(from), employee, now)?;
        Ok(Saved { order: find(tx, id)?, changed: true })
    })
}

/// Undoes the move that led to the status `from`, as `employee`, while it is
/// the last thing that happened to the order. One that was already undone stays
/// as it is, so a lost answer can be asked for again.
pub fn undo_move(conn: &mut Connection, clock: &Clock, employee: i64, id: i64, from: Status) -> Result<Saved> {
    write(conn, clock, |tx, now| {
        let order = find(tx, id)?;
        let last = last_event(tx, id)?;
        if last.kind == EventKind::MoveUndone && last.from == Some(from) {
            return Ok(Saved { order, changed: false });
        }
        let (EventKind::Moved, true, Some(before)) = (last.kind, last.to == from, last.from) else {
            return Err(OrderError::StatusChanged);
        };
        if now.at - last.at > TimeDelta::seconds(UNDO_SECONDS) {
            return Err(OrderError::UndoExpired);
        }
        set_status(tx, id, before)?;
        record(tx, id, EventKind::MoveUndone, Some(from), employee, now)?;
        Ok(Saved { order: find(tx, id)?, changed: true })
    })
}

/// Cancels an order in progress, as `employee`. Doing it again with the same
/// reason succeeds, so a lost answer can be asked for again. With another one
/// it doesn't: the user would think that theirs was saved.
pub fn cancel(conn: &mut Connection, clock: &Clock, employee: i64, id: i64, reason: &str) -> Result<Saved> {
    let reason = valid_text("reason", reason, MAX_REASON)?;
    if reason.is_empty() {
        return Err(invalid("reason is required"));
    }
    write(conn, clock, |tx, now| {
        let order = find(tx, id)?;
        if order.cancel_reason.as_ref() == Some(&reason) {
            return Ok(Saved { order, changed: false });
        }
        if matches!(order.status, Status::Delivered | Status::Cancelled) {
            return Err(OrderError::StatusChanged);
        }
        tx.execute(
            "UPDATE orders SET status = ?2, cancel_reason = ?3 WHERE id = ?1",
            params![id, Status::Cancelled, reason],
        )?;
        record(tx, id, EventKind::Cancelled, Some(order.status), employee, now)?;
        Ok(Saved { order: find(tx, id)?, changed: true })
    })
}

/// Adds a PDF of its ticket to the history of an order.
pub fn record_pdf(conn: &mut Connection, clock: &Clock, saved: PdfSaved) -> Result<()> {
    write(conn, clock, |tx, now| {
        let order = find(tx, saved.order)?;
        record(tx, order.id, EventKind::PdfSaved, Some(order.status), saved.employee, now)?;
        Ok(())
    })
}

fn set_status(conn: &Connection, order: i64, status: Status) -> rusqlite::Result<()> {
    conn.execute("UPDATE orders SET status = ?2 WHERE id = ?1", params![order, status])?;
    Ok(())
}

/// The orders of the business day, and the earlier ones that still count for
/// the duplicate warning: it offers to go to the existing order.
pub fn list(conn: &Connection, now: Moment) -> rusqlite::Result<OrderList> {
    Ok(OrderList {
        business_day: now.today,
        duplicate_minutes: settings::duplicate_minutes(conn)?,
        queue_order: settings::queue_order(conn)?,
        orders: select(
            conn,
            "o.business_day = ?1 OR o.created_at > ?2",
            [now.today.to_string(), duplicate_cutoff(conn, now)?],
        )?,
    })
}

/// Every order of a business day, by its number.
pub fn of_day(conn: &Connection, day: NaiveDate) -> rusqlite::Result<Vec<Order>> {
    select_by(conn, "o.business_day = ?1", "o.daily_number", [day.to_string()])
}

/// `lines` with a name and a price: the ones a dish `had` in the order, or
/// today's for a new one. What goes beyond the quantity it had needs a dish
/// that can be ordered; the kitchen already counts on the rest.
fn priced(conn: &Connection, today: NaiveDate, lines: &[NewLine], had: &[Line]) -> Result<Vec<Line>> {
    lines
        .iter()
        .map(|line| {
            let item = find_item(conn, line.item_id, today)?;
            let kept = had.iter().find(|kept| kept.item_id == line.item_id);
            if line.quantity > kept.map_or(0, |kept| kept.quantity) && !item.available {
                return Err(OrderError::ItemUnavailable);
            }
            let (name, unit_price_centavos) = match kept {
                Some(kept) => (kept.name.clone(), kept.unit_price_centavos),
                None => (item.name, item.price_centavos),
            };
            Ok(Line {
                item_id: line.item_id,
                name,
                unit_price_centavos,
                quantity: line.quantity,
                note: line.note.clone(),
            })
        })
        .collect()
}

/// The total of `lines`, if it is the one the user saw.
fn check_total(lines: &[Line], seen: i64) -> Result<i64> {
    let total = lines.iter().map(|line| line.quantity * line.unit_price_centavos).sum();
    if total == seen { Ok(total) } else { Err(OrderError::TotalChanged) }
}

fn insert_lines(conn: &Connection, order: i64, version: i64, lines: &[Line]) -> rusqlite::Result<()> {
    let mut insert = conn.prepare_cached(
        "INSERT INTO order_lines (order_id, version, position, item_id, item_name, unit_price_centavos,
                                  quantity, note)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
    )?;
    for (position, line) in lines.iter().enumerate() {
        insert.execute(params![
            order,
            version,
            position as i64,
            line.item_id,
            line.name,
            line.unit_price_centavos,
            line.quantity,
            line.note,
        ])?;
    }
    Ok(())
}

/// Adds what just happened to the order's history, as the order is now.
fn record(
    conn: &Connection,
    order: i64,
    kind: EventKind,
    from: Option<Status>,
    employee: i64,
    now: Moment,
) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT INTO order_events (order_id, kind, from_status, to_status, version, customer_name, service,
                                   employee_id, at)
         SELECT id, ?2, ?3, status, version, customer_name, service, ?4, ?5 FROM orders WHERE id = ?1",
        params![order, kind, from, employee, settings::format_time(now.at)],
    )?;
    Ok(())
}

/// The orders of any day with that number, or with that text in the name.
/// Those of today go first, then the ones found by number, then the newest.
///
/// It looks through the whole table, but only reads the lines and the history
/// of the orders it gives: the text can match most of them.
pub fn search(conn: &Connection, now: Moment, text: &str) -> Result<Found> {
    let key = name_key(text);
    if key.is_empty() {
        return Err(invalid("text is required"));
    }
    let digits = key.strip_prefix('#').unwrap_or(&key);
    let is_number = !digits.is_empty() && digits.bytes().all(|byte| byte.is_ascii_digit());
    // One that is too long for a number is none's.
    let number: Option<i64> = if is_number { digits.parse().ok() } else { None };
    let name = (!is_number || digits.len() == key.len()).then_some(&key);

    let best_first = "o.business_day = ?3 DESC, o.daily_number IS ?1 DESC, o.id DESC";
    let mut orders = select_by(
        conn,
        &format!(
            "o.id IN (SELECT o.id FROM orders o WHERE o.daily_number IS ?1 OR instr(o.customer_key, ?2)
                      ORDER BY {best_first} LIMIT {})",
            MAX_FOUND + 1
        ),
        best_first,
        params![number, name, now.today.to_string()],
    )?;
    let more = orders.len() > MAX_FOUND;
    orders.truncate(MAX_FOUND);
    Ok(Found { orders, more })
}

/// One entry of an order's history.
struct Event {
    kind: EventKind,
    from: Option<Status>,
    to: Status,
    at: DateTime<Utc>,
}

/// The last thing that happened to an order. By ID, as in [`select`].
fn last_event(conn: &Connection, order: i64) -> rusqlite::Result<Event> {
    conn.query_row(
        &format!(
            "SELECT kind, from_status, to_status, at FROM order_events
             WHERE order_id = ?1 AND {HAPPENED} ORDER BY id DESC LIMIT 1"
        ),
        [order],
        |row| Ok(Event { kind: row.get(0)?, from: row.get(1)?, to: row.get(2)?, at: parsed(row, 3)? }),
    )
}

pub fn find(conn: &Connection, id: i64) -> Result<Order> {
    select(conn, "o.id = ?1", [id])?.pop().ok_or(OrderError::NotFound)
}

/// The orders that match a condition on `orders o`, the newest first. By ID
/// and not by time, which goes back when someone corrects the laptop's clock.
fn select(conn: &Connection, condition: &str, params: impl rusqlite::Params) -> rusqlite::Result<Vec<Order>> {
    select_by(conn, condition, "o.id DESC", params)
}

/// The same in another order.
///
/// Nothing happens to an order after it is finished, except undoing it, so its
/// last event says when that was.
fn select_by(
    conn: &Connection,
    condition: &str,
    order_by: &str,
    params: impl rusqlite::Params,
) -> rusqlite::Result<Vec<Order>> {
    let mut orders: Vec<Order> = conn
        .prepare_cached(&format!(
            "SELECT o.id, o.business_day, o.daily_number, o.customer_name, o.service, o.status, o.undone,
                    o.version, o.total_centavos, o.created_at, e.id, e.name, o.cancel_reason,
                    CASE WHEN o.status IN ('delivered', 'cancelled') THEN
                        (SELECT at FROM order_events WHERE order_id = o.id AND {HAPPENED} ORDER BY id DESC LIMIT 1) END
             FROM orders o JOIN employees e ON e.id = o.created_by
             WHERE {condition} ORDER BY {order_by}"
        ))?
        .query_map(params, read_order)?
        .collect::<rusqlite::Result<_>>()?;
    for order in &mut orders {
        order.lines = lines_of(conn, order.id, order.version)?;
    }
    Ok(orders)
}

fn lines_of(conn: &Connection, order: i64, version: i64) -> rusqlite::Result<Vec<Line>> {
    conn.prepare_cached(
        "SELECT item_id, item_name, unit_price_centavos, quantity, note FROM order_lines
         WHERE order_id = ?1 AND version = ?2 ORDER BY position",
    )?
    .query_map([order, version], read_line)?
    .collect()
}

/// Without its lines.
fn read_order(row: &Row) -> rusqlite::Result<Order> {
    Ok(Order {
        id: row.get(0)?,
        business_day: parsed(row, 1)?,
        number: row.get(2)?,
        customer_name: row.get(3)?,
        service: row.get(4)?,
        status: row.get(5)?,
        undone: row.get(6)?,
        version: row.get(7)?,
        total_centavos: row.get(8)?,
        created_at: parsed(row, 9)?,
        created_by: Author { id: row.get(10)?, name: row.get(11)? },
        cancel_reason: row.get(12)?,
        finished_at: match row.get_ref(13)? {
            ValueRef::Null => None,
            _ => Some(parsed(row, 13)?),
        },
        lines: Vec::new(),
    })
}

fn read_line(row: &Row) -> rusqlite::Result<Line> {
    Ok(Line {
        item_id: row.get(0)?,
        name: row.get(1)?,
        unit_price_centavos: row.get(2)?,
        quantity: row.get(3)?,
        note: row.get(4)?,
    })
}

/// A date or a time, which are stored as text.
fn parsed<T>(row: &Row, column: usize) -> rusqlite::Result<T>
where
    T: std::str::FromStr<Err: std::error::Error + Send + Sync + 'static>,
{
    row.get_ref(column)?.as_str()?.parse().map_err(|err| {
        rusqlite::Error::FromSqlConversionFailure(column, rusqlite::types::Type::Text, Box::new(err))
    })
}

/// A dish as the menu has it now.
struct MenuItem {
    name: String,
    price_centavos: i64,
    /// Visible, and not sold out today.
    available: bool,
}

fn find_item(conn: &Connection, id: i64, today: NaiveDate) -> Result<MenuItem> {
    conn.query_row(
        "SELECT i.name, i.price_centavos, i.active AND c.active AND i.sold_out_on IS NOT ?2
         FROM menu_items i JOIN categories c ON c.id = i.category_id WHERE i.id = ?1",
        params![id, today.to_string()],
        |row| Ok(MenuItem { name: row.get(0)?, price_centavos: row.get(1)?, available: row.get(2)? }),
    )
    .optional()?
    .ok_or(OrderError::ItemNotFound)
}

fn valid_key(key: String) -> Result<String> {
    if key.len() == KEY_LENGTH && key.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        Ok(key)
    } else {
        Err(invalid(format!("idempotencyKey must have {KEY_LENGTH} hexadecimal digits")))
    }
}

fn invalid(message: impl Into<String>) -> OrderError {
    OrderError::Invalid(message.into())
}

/// The text without surrounding spaces, if it isn't too long.
fn valid_text(field: &str, text: &str, max: usize) -> Result<String> {
    let text = text.trim();
    if text.chars().count() > max {
        return Err(invalid(format!("{field} must have at most {max} characters")));
    }
    Ok(text.to_owned())
}
