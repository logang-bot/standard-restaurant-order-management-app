//! One change to the data, whole or not at all.

use rusqlite::{Connection, TransactionBehavior};

use crate::business_day::{Clock, Moment};

/// Runs one change in a transaction, with the moment it happens at. It is
/// rolled back when it is dropped by an early return.
pub(crate) fn write<T, E: From<rusqlite::Error>>(
    conn: &mut Connection,
    clock: &Clock,
    change: impl FnOnce(&Connection, Moment) -> Result<T, E>,
) -> Result<T, E> {
    let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let result = change(&tx, clock.moment())?;
    tx.commit()?;
    Ok(result)
}
