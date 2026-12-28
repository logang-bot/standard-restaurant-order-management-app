//! A restaurant with tables, to take reservations in.

use backend::Clock;
use backend::db::{self, MIGRATIONS};
use backend::reservations::read::Reader;
use backend::reservations::{
    self, Desk, Hours, NewReservation, Reservation, ReservationChange, ReservationError, Saved, Status,
};
use rusqlite::Connection;
use serde_json::json;

use super::SetTime;

pub const ANA: i64 = 1;
pub const LUIS: i64 = 2;

pub const MESA_1: i64 = 1;
pub const MESA_4: i64 = 2;
pub const MESA_5: i64 = 3;
pub const TERRAZA: i64 = 4;

pub const PEOPLE_AND_TABLES: &str = "
    INSERT INTO employees (name, name_key, role) VALUES ('Ana', 'ana', 'receptionist'), ('Luis', 'luis', 'receptionist');
    INSERT INTO dining_tables (name, name_key, seats, sort_order)
    VALUES ('Mesa 1', 'mesa 1', 4, 0), ('Mesa 4', 'mesa 4', 6, 1), ('Mesa 5', 'mesa 5', 6, 2), ('Terraza', 'terraza', 8, 3);";

pub type Answer<T = Saved> = Result<T, ReservationError>;

pub struct Restaurant {
    pub conn: Connection,
    pub time: SetTime,
    clock: Clock,
    folder: tempfile::TempDir,
    keys: u32,
}

impl Restaurant {
    /// At that local time.
    pub fn at(local: &str) -> Self {
        let folder = tempfile::tempdir().unwrap();
        let conn = db::open_and_migrate(folder.path(), MIGRATIONS).unwrap();
        conn.execute_batch(PEOPLE_AND_TABLES).unwrap();
        let time = SetTime::new(local);
        Self { conn, clock: time.clock(), time, folder, keys: 0 }
    }

    /// On Monday 21 December at three in the afternoon.
    pub fn open() -> Self {
        Self::at("2026-12-21T15:00:00")
    }

    /// Another connection to the same database, as another window has.
    pub fn second_connection(&self) -> Connection {
        db::open_and_migrate(self.folder.path(), MIGRATIONS).unwrap()
    }

    pub fn clock(&self) -> Clock {
        self.clock.clone()
    }

    pub fn desk(&mut self, employee: i64) -> Desk<'_> {
        Desk { conn: &mut self.conn, clock: &self.clock, employee }
    }

    pub fn take(&mut self, new: NewReservation) -> Answer {
        reservations::take(self.desk(ANA), new)
    }

    /// Takes [`carla`]'s with some changes and a key of its own.
    pub fn book(&mut self, change: impl FnOnce(&mut NewReservation)) -> Reservation {
        let mut new = self.another();
        change(&mut new);
        self.take(new).unwrap().reservation
    }

    /// [`carla`]'s with a key of its own.
    pub fn another(&mut self) -> NewReservation {
        self.keys += 1;
        NewReservation { idempotency_key: format!("{:032x}", self.keys), ..carla() }
    }

    pub fn change(&mut self, id: i64, change: ReservationChange) -> Answer {
        reservations::change(self.desk(ANA), id, change)
    }

    pub fn move_to(&mut self, id: i64, to: Status) -> Answer {
        reservations::move_to(self.desk(ANA), id, to)
    }

    pub fn undo(&mut self, id: i64, from: Status) -> Answer {
        reservations::undo(self.desk(ANA), id, from)
    }

    pub fn reader(&self) -> Reader<'_> {
        Reader { conn: &self.conn, today: self.clock.today() }
    }

    pub fn find(&self, id: i64) -> Reservation {
        self.reader().find(id).unwrap()
    }

    pub fn hide(&self, table: i64) {
        self.conn.execute("UPDATE dining_tables SET active = 0 WHERE id = ?1", [table]).unwrap();
    }

    pub fn count(&self, table: &str) -> i64 {
        self.conn.query_row(&format!("SELECT count(*) FROM {table}"), [], |row| row.get(0)).unwrap()
    }
}

/// *Carla*, 70712345, for 6 on Saturday 26 December at 20:00, at *Mesa 4*.
pub fn carla() -> NewReservation {
    NewReservation {
        idempotency_key: "c".repeat(32),
        customer_name: "Carla".into(),
        phone: "70712345".into(),
        day: "2026-12-26".parse().unwrap(),
        time: "20:00".parse().unwrap(),
        people: Some(6),
        table_ids: vec![MESA_4],
        note: "cumpleaños".into(),
    }
}

/// A change that leaves a reservation as it is.
pub fn same(reservation: &Reservation) -> ReservationChange {
    ReservationChange {
        version: reservation.version,
        customer_name: reservation.customer_name.clone(),
        phone: reservation.phone.clone(),
        day: reservation.business_day,
        time: reservation.starts_at.time(),
        people: reservation.people,
        table_ids: tables_of(reservation),
        note: reservation.note.clone(),
    }
}

pub fn tables_of(reservation: &Reservation) -> Vec<i64> {
    reservation.tables.iter().map(|table| table.id).collect()
}

/// `None` for a shift that is off.
pub fn hours(lunch: Option<(&str, &str)>, dinner: Option<(&str, &str)>) -> Hours {
    let shift = |times: Option<(&str, &str)>, (starts, ends): (&str, &str)| {
        let (starts, ends) = times.unwrap_or((starts, ends));
        json!({ "open": times.is_some(), "starts": starts, "ends": ends })
    };
    let hours = json!({ "lunch": shift(lunch, ("11:00", "16:00")), "dinner": shift(dinner, ("18:00", "23:00")) });
    serde_json::from_value(hours).unwrap()
}

pub const LUNCH: Option<(&str, &str)> = Some(("11:00", "16:00"));
pub const DINNER: Option<(&str, &str)> = Some(("18:00", "23:00"));

/// The names of the tables that a refusal says can't be had.
pub fn unavailable(answer: Answer) -> Vec<String> {
    match answer {
        Err(ReservationError::TableUnavailable(tables)) => tables.into_iter().map(|table| table.name).collect(),
        other => panic!("{other:?}"),
    }
}

pub fn is_invalid<T>(answer: &Answer<T>) -> bool {
    matches!(answer, Err(ReservationError::Invalid(_)))
}

pub fn is_outside_hours(answer: &Answer) -> bool {
    matches!(answer, Err(ReservationError::OutsideHours(_)))
}
