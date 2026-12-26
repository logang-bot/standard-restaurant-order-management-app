//! The employees and every rule that keeps the list usable.
//!
//! As in [`crate::menu`], an update is judged by its *result*, and changes
//! run through [`write`], which makes them all-or-nothing. PINs arrive here
//! already hashed, because hashing must not hold the database lock.

use rusqlite::{Connection, OptionalExtension, Row, TransactionBehavior, params};
use serde::{Deserialize, Serialize};

use crate::settings;
use crate::text::name_key;

/// Published after every saved change to the employees or the PIN settings.
pub const ACCESS_CHANGED: &str = "access.changed";

const MAX_NAME: usize = 40;

#[derive(Debug, thiserror::Error)]
pub enum EmployeeError {
    #[error("{0}")]
    Invalid(String),
    #[error("another active employee has that name")]
    NameTaken,
    #[error("there would be no active manager")]
    LastManager,
    #[error("the first employee has to be a manager")]
    FirstManagerNeeded,
    #[error("a manager needs a PIN")]
    ManagerNeedsPin,
    #[error("no such employee")]
    NotFound,
    #[error("employee query failed: {0}")]
    Db(#[from] rusqlite::Error),
}

type Result<T> = std::result::Result<T, EmployeeError>;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Role {
    Receptionist,
    Manager,
}

impl Role {
    fn as_str(self) -> &'static str {
        match self {
            Self::Receptionist => "receptionist",
            Self::Manager => "manager",
        }
    }
}

/// An employee as everyone may see it: whether there is a PIN, not its hash.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Employee {
    pub id: i64,
    pub name: String,
    pub role: Role,
    pub active: bool,
    pub has_pin: bool,
}

/// Everything the windows need to know about who can use the app.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AccessData {
    /// Active ones first, each group by name. Inactive ones included.
    pub employees: Vec<Employee>,
    /// There is an active manager, so Administrar asks for a PIN.
    pub has_manager: bool,
    pub require_pin: bool,
    pub idle_lock_minutes: Option<u32>,
    /// The PIN-free mode is in effect, as in [`pin_free`].
    pub pin_free: bool,
    pub hide_after_minutes: u32,
}

#[derive(Debug, Clone)]
pub struct NewEmployee {
    pub name: String,
    pub role: Role,
    pub pin_hash: Option<String>,
}

/// What to change in an employee; `None` leaves it as it is.
#[derive(Debug, Clone, Default)]
pub struct EmployeeChanges {
    pub name: Option<String>,
    pub role: Option<Role>,
    pub active: Option<bool>,
    /// `Some(None)` removes the PIN.
    pub pin_hash: Option<Option<String>>,
}

/// Runs one change in a transaction. Returns what it gives and the data after
/// it; a refusal changes nothing.
pub fn write<T, E: From<rusqlite::Error>>(
    conn: &mut Connection,
    change: impl FnOnce(&Connection) -> std::result::Result<T, E>,
) -> std::result::Result<(T, AccessData), E> {
    // Rolled back when dropped by an early return.
    let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let result = change(&tx)?;
    let data = load(&tx)?;
    tx.commit()?;
    Ok((result, data))
}

pub fn load(conn: &Connection) -> rusqlite::Result<AccessData> {
    let employees: Vec<Employee> = conn
        .prepare(
            "SELECT id, name, role, active, pin_hash IS NOT NULL FROM employees
             ORDER BY active DESC, name_key, id",
        )?
        .query_map([], read)?
        .collect::<rusqlite::Result<_>>()?;
    Ok(AccessData {
        has_manager: employees.iter().any(|e| e.active && e.role == Role::Manager),
        employees,
        require_pin: settings::require_pin(conn)?,
        idle_lock_minutes: settings::idle_lock_minutes(conn)?,
        pin_free: pin_free(conn)?,
        hide_after_minutes: settings::hide_after_minutes(conn)?,
    })
}

fn read(row: &Row) -> rusqlite::Result<Employee> {
    let role: String = row.get(2)?;
    Ok(Employee {
        id: row.get(0)?,
        name: row.get(1)?,
        role: if role == Role::Manager.as_str() { Role::Manager } else { Role::Receptionist },
        active: row.get(3)?,
        has_pin: row.get(4)?,
    })
}

pub fn find(conn: &Connection, id: i64) -> Result<Employee> {
    conn.query_row(
        "SELECT id, name, role, active, pin_hash IS NOT NULL FROM employees WHERE id = ?1",
        [id],
        read,
    )
    .optional()?
    .ok_or(EmployeeError::NotFound)
}

pub fn has_manager(conn: &Connection) -> rusqlite::Result<bool> {
    conn.query_row(
        "SELECT EXISTS (SELECT 1 FROM employees WHERE active = 1 AND role = 'manager')",
        [],
        |row| row.get(0),
    )
}

/// Whether anyone can manage without a PIN. A saved mode has no effect while
/// there is no active manager, whose PIN protects what isn't free.
pub fn pin_free(conn: &Connection) -> rusqlite::Result<bool> {
    Ok(settings::pin_free(conn)? && has_manager(conn)?)
}

pub fn pin_hash(conn: &Connection, id: i64) -> rusqlite::Result<Option<String>> {
    conn.query_row("SELECT pin_hash FROM employees WHERE id = ?1", [id], |row| row.get(0))
}

/// Every active manager's ID and PIN hash.
pub fn manager_hashes(conn: &Connection) -> rusqlite::Result<Vec<(i64, String)>> {
    conn.prepare("SELECT id, pin_hash FROM employees WHERE active = 1 AND role = 'manager' ORDER BY id")?
        .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))?
        .collect()
}

pub fn create(conn: &Connection, new: NewEmployee) -> Result<i64> {
    let employee = Employee {
        id: 0,
        name: valid_name(&new.name)?,
        role: new.role,
        active: true,
        has_pin: new.pin_hash.is_some(),
    };
    if employee.role != Role::Manager && !has_manager(conn)? {
        return Err(EmployeeError::FirstManagerNeeded);
    }
    check(conn, &employee)?;
    conn.execute(
        "INSERT INTO employees (name, name_key, role, pin_hash) VALUES (?1, ?2, ?3, ?4)",
        params![employee.name, name_key(&employee.name), employee.role.as_str(), new.pin_hash],
    )?;
    Ok(conn.last_insert_rowid())
}

pub fn update(conn: &Connection, id: i64, changes: EmployeeChanges) -> Result<i64> {
    let mut employee = find(conn, id)?;
    let was_manager = employee.active && employee.role == Role::Manager;
    if let Some(name) = changes.name {
        employee.name = valid_name(&name)?;
    }
    if let Some(role) = changes.role {
        employee.role = role;
    }
    if let Some(active) = changes.active {
        employee.active = active;
    }
    let pin_hash = match changes.pin_hash {
        Some(pin_hash) => pin_hash,
        None => pin_hash(conn, id)?,
    };
    employee.has_pin = pin_hash.is_some();
    check(conn, &employee)?;
    conn.execute(
        "UPDATE employees SET name = ?2, name_key = ?3, role = ?4, active = ?5, pin_hash = ?6 WHERE id = ?1",
        params![
            id,
            employee.name,
            name_key(&employee.name),
            employee.role.as_str(),
            employee.active,
            pin_hash
        ],
    )?;
    // Checked on the saved result; the caller's transaction undoes it.
    if was_manager && !has_manager(conn)? {
        return Err(EmployeeError::LastManager);
    }
    Ok(id)
}

/// Checks an employee as they would be saved. A new one has ID 0.
fn check(conn: &Connection, employee: &Employee) -> Result<()> {
    if employee.role == Role::Manager && !employee.has_pin {
        return Err(EmployeeError::ManagerNeedsPin);
    }
    if !employee.active {
        return Ok(());
    }
    let taken = conn.query_row(
        "SELECT EXISTS (SELECT 1 FROM employees WHERE active = 1 AND name_key = ?1 AND id <> ?2)",
        params![name_key(&employee.name), employee.id],
        |row| row.get(0),
    )?;
    if taken { Err(EmployeeError::NameTaken) } else { Ok(()) }
}

fn valid_name(name: &str) -> Result<String> {
    let name = name.trim();
    if !(1..=MAX_NAME).contains(&name.chars().count()) {
        return Err(EmployeeError::Invalid(format!("name must have 1 to {MAX_NAME} characters")));
    }
    Ok(name.to_owned())
}
