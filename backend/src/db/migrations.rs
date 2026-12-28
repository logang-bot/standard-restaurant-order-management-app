//! Versioned schema migrations.
//!
//! The schema version is SQLite's `user_version`. Every pending migration is
//! applied in its own transaction together with the version bump, so a failure
//! leaves the database at the last migration that succeeded.

use rusqlite::Connection;

use super::DbError;

/// One numbered migration shipped inside the app.
#[derive(Debug, Clone, Copy)]
pub struct Migration {
    /// Schema version the database has after this migration. Versions start
    /// at 1 and increase by one.
    pub version: u32,
    pub name: &'static str,
    /// SQL to run. Only statements that are valid inside a transaction.
    pub sql: &'static str,
}

/// Every migration this app version knows, in order.
pub const MIGRATIONS: &[Migration] = &[
    Migration {
        version: 1,
        name: "baseline",
        sql: include_str!("../../migrations/0001_baseline.sql"),
    },
    Migration {
        version: 2,
        name: "settings",
        sql: include_str!("../../migrations/0002_settings.sql"),
    },
    Migration {
        version: 3,
        name: "menu",
        sql: include_str!("../../migrations/0003_menu.sql"),
    },
    Migration {
        version: 4,
        name: "employees",
        sql: include_str!("../../migrations/0004_employees.sql"),
    },
    Migration {
        version: 5,
        name: "orders",
        sql: include_str!("../../migrations/0005_orders.sql"),
    },
    Migration {
        version: 6,
        name: "reservations",
        sql: include_str!("../../migrations/0006_reservations.sql"),
    },
];

/// The schema version a fully migrated database has with this list.
pub fn latest_version(migrations: &[Migration]) -> u32 {
    migrations.last().map_or(0, |m| m.version)
}

/// Reads the database's current schema version.
pub fn schema_version(conn: &Connection) -> rusqlite::Result<u32> {
    conn.query_row("PRAGMA user_version", [], |row| row.get(0))
}

/// Fails with [`DbError::TooNew`] if the database was created by a newer app
/// version. Performs no writes.
pub fn ensure_not_too_new(conn: &Connection, migrations: &[Migration]) -> Result<u32, DbError> {
    let found = schema_version(conn).map_err(DbError::Open)?;
    let latest = latest_version(migrations);
    if found > latest {
        return Err(DbError::TooNew { found, latest });
    }
    Ok(found)
}

/// Applies every migration newer than the database's schema version, in
/// order, each in its own transaction. Returns the resulting schema version.
pub fn migrate(conn: &mut Connection, migrations: &[Migration]) -> Result<u32, DbError> {
    assert_well_ordered(migrations);
    let start = ensure_not_too_new(conn, migrations)?;
    let mut current = start;

    for migration in migrations.iter().filter(|m| m.version > start) {
        let failed = |source| DbError::MigrationFailed {
            version: migration.version,
            name: migration.name,
            source,
        };
        let tx = conn
            .transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)
            .map_err(failed)?;
        tx.execute_batch(migration.sql).map_err(failed)?;
        // PRAGMA does not accept bound parameters; the version is a u32.
        tx.execute_batch(&format!("PRAGMA user_version = {}", migration.version))
            .map_err(failed)?;
        tx.commit().map_err(failed)?;
        tracing::info!(version = migration.version, name = migration.name, "migration applied");
        current = migration.version;
    }
    Ok(current)
}

fn assert_well_ordered(migrations: &[Migration]) {
    for (index, migration) in migrations.iter().enumerate() {
        assert_eq!(
            migration.version as usize,
            index + 1,
            "migration versions must start at 1 and increase by one"
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn shipped_migrations_are_well_ordered() {
        assert_well_ordered(MIGRATIONS);
        assert_eq!(latest_version(MIGRATIONS), MIGRATIONS.len() as u32);
    }
}
