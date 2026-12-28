//! The rules of the restaurant's tables. What the endpoints do with them is in
//! `tables_http.rs`.

use backend::db::{self, MIGRATIONS};
use backend::dining_tables::{self, DiningTable, NewTable, TableChanges, TableError, TableUpdate};
use rusqlite::Connection;

struct Room {
    _tmp: tempfile::TempDir,
    conn: Connection,
}

impl Room {
    fn new() -> Self {
        let tmp = tempfile::tempdir().unwrap();
        let conn = db::open_and_migrate(tmp.path(), MIGRATIONS).unwrap();
        Self { _tmp: tmp, conn }
    }

    /// *Mesa 1* (1), *Mesa 2* (2) and *Terraza* (3), of 4 seats.
    fn furnished() -> Self {
        let room = Self::new();
        for name in ["Mesa 1", "Mesa 2", "Terraza"] {
            room.add(name, 4).unwrap();
        }
        room
    }

    fn add(&self, name: &str, seats: i64) -> Result<i64, TableError> {
        dining_tables::create(&self.conn, NewTable { name: name.into(), seats })
    }

    fn change(&self, id: i64, changes: TableChanges) -> Result<i64, TableError> {
        dining_tables::update(&self.conn, TableUpdate { id, changes, today: "2026-12-21".parse().unwrap() })
    }

    fn rename(&self, id: i64, name: &str) -> Result<i64, TableError> {
        self.change(id, TableChanges { name: Some(name.into()), ..Default::default() })
    }

    fn show(&self, id: i64, active: bool) -> Result<i64, TableError> {
        self.change(id, TableChanges { active: Some(active), ..Default::default() })
    }

    fn tables(&self) -> Vec<DiningTable> {
        dining_tables::list(&self.conn).unwrap()
    }

    fn names(&self) -> Vec<String> {
        self.tables().into_iter().map(|table| table.name).collect()
    }
}

fn is_invalid<T: std::fmt::Debug>(result: Result<T, TableError>) -> bool {
    matches!(result, Err(TableError::Invalid(_)))
}

fn is_taken<T: std::fmt::Debug>(result: Result<T, TableError>) -> bool {
    matches!(result, Err(TableError::NameTaken))
}

#[test]
fn a_table_has_a_name_and_seats() {
    let room = Room::new();
    let id = room.add("  Mesa 4 ", 6).unwrap();
    assert_eq!(room.tables(), [DiningTable { id, name: "Mesa 4".into(), seats: 6, active: true }]);
}

#[test]
fn a_name_has_1_to_20_characters_without_counting_the_spaces_around_it() {
    let room = Room::new();
    room.add(&format!("  {}  ", "ñ".repeat(20)), 4).unwrap();
    assert!(is_invalid(room.add(&"ñ".repeat(21), 4)));
    assert!(is_invalid(room.add("", 4)));
    assert!(is_invalid(room.add("   ", 4)));
    assert!(is_invalid(room.rename(1, "   ")));
    assert_eq!(room.tables().len(), 1);
}

#[test]
fn a_table_has_1_to_50_seats() {
    let room = Room::new();
    room.add("Mesa 1", 1).unwrap();
    room.add("Mesa 2", 50).unwrap();
    assert!(is_invalid(room.add("Mesa 3", 0)));
    assert!(is_invalid(room.add("Mesa 3", 51)));
    for seats in [0, 51] {
        assert!(is_invalid(room.change(1, TableChanges { seats: Some(seats), ..Default::default() })));
    }
    assert_eq!(room.tables().iter().map(|table| table.seats).collect::<Vec<_>>(), [1, 50]);
}

#[test]
fn a_change_leaves_the_rest_as_it_was() {
    let room = Room::furnished();
    room.change(1, TableChanges { seats: Some(8), ..Default::default() }).unwrap();
    room.rename(1, "Patio").unwrap();
    assert_eq!(room.tables()[0], DiningTable { id: 1, name: "Patio".into(), seats: 8, active: true });
}

#[test]
fn two_visible_tables_do_not_have_the_same_name() {
    let room = Room::furnished();
    assert!(is_taken(room.add("TERRAZA", 4)));
    assert!(is_taken(room.add("terrazá", 4)));
    assert!(is_taken(room.add("Mesa   1", 4)));
    assert!(is_taken(room.rename(2, "mesa 1")));
    room.rename(1, "MESA 1").unwrap();
    assert_eq!(room.names(), ["MESA 1", "Mesa 2", "Terraza"]);
}

#[test]
fn the_name_of_a_hidden_table_can_be_used_until_it_is_shown_again() {
    let room = Room::furnished();
    room.show(3, false).unwrap();
    let another = room.add("Terraza", 2).unwrap();
    assert!(is_taken(room.show(3, true)));
    room.rename(another, "Terraza 2").unwrap();
    room.show(3, true).unwrap();
    assert!(room.tables().iter().all(|table| table.active));
}

#[test]
fn a_hidden_table_keeps_its_place_in_the_list() {
    let room = Room::furnished();
    room.show(2, false).unwrap();
    let shown: Vec<_> = room.tables().into_iter().map(|table| (table.name, table.active)).collect();
    assert_eq!(shown, [("Mesa 1".into(), true), ("Mesa 2".into(), false), ("Terraza".into(), true)]);
}

#[test]
fn a_new_table_goes_last_and_can_be_moved() {
    let room = Room::furnished();
    dining_tables::place(&room.conn, 3, Some(1)).unwrap();
    assert_eq!(room.names(), ["Terraza", "Mesa 1", "Mesa 2"]);
    dining_tables::place(&room.conn, 3, None).unwrap();
    assert_eq!(room.names(), ["Mesa 1", "Mesa 2", "Terraza"]);
    dining_tables::place(&room.conn, 1, Some(3)).unwrap();
    assert_eq!(room.names(), ["Mesa 2", "Mesa 1", "Terraza"]);
    room.add("Patio", 4).unwrap();
    assert_eq!(room.names(), ["Mesa 2", "Mesa 1", "Terraza", "Patio"]);
}

#[test]
fn a_table_is_not_placed_before_an_unknown_one() {
    let room = Room::furnished();
    assert!(is_invalid(dining_tables::place(&room.conn, 1, Some(99))));
    assert_eq!(room.names(), ["Mesa 1", "Mesa 2", "Terraza"]);
}

#[test]
fn an_unknown_table_is_not_changed_or_moved() {
    let room = Room::furnished();
    assert!(matches!(room.rename(99, "Patio"), Err(TableError::NotFound)));
    assert!(matches!(room.show(99, false), Err(TableError::NotFound)));
    assert!(matches!(dining_tables::place(&room.conn, 99, None), Err(TableError::NotFound)));
}
