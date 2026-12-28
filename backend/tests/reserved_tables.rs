//! Hiding a table that has reservations.

mod common;

use backend::dining_tables::{self, TableChanges, TableError, TableUpdate};
use backend::reservations::Status;
use common::reservations::*;

fn hide(restaurant: &Restaurant, id: i64) -> Result<i64, TableError> {
    let changes = TableChanges { active: Some(false), ..Default::default() };
    dining_tables::update(&restaurant.conn, TableUpdate { id, changes, today: restaurant.clock().today() })
}

fn reserved_from(answer: Result<i64, TableError>) -> String {
    match answer {
        Err(TableError::HasReservations { day }) => day.to_string(),
        other => panic!("{other:?}"),
    }
}

#[test]
fn a_table_reserved_for_later_is_not_hidden_and_says_the_first_day() {
    let mut restaurant = Restaurant::open();
    for day in ["2027-01-02", "2026-12-26"] {
        restaurant.book(|new| new.day = day.parse().unwrap());
    }
    assert_eq!(reserved_from(hide(&restaurant, MESA_4)), "2026-12-26");
    hide(&restaurant, MESA_5).unwrap();
}

#[test]
fn a_reserved_table_can_still_have_other_changes() {
    let mut restaurant = Restaurant::open();
    restaurant.book(|_| {});
    let changes = TableChanges { name: Some("Terraza 2".into()), seats: Some(4), active: Some(true) };
    dining_tables::update(&restaurant.conn, TableUpdate { id: MESA_4, changes, today: restaurant.clock().today() }).unwrap();
}

#[test]
fn a_reservation_that_is_cancelled_or_did_not_come_does_not_keep_it() {
    let mut restaurant = Restaurant::at("2026-12-26T21:00:00");
    for status in [Status::Cancelled, Status::NoShow] {
        let id = restaurant.book(|_| {}).id;
        restaurant.move_to(id, status).unwrap();
    }
    hide(&restaurant, MESA_4).unwrap();
}

#[test]
fn a_table_can_be_hidden_once_the_day_of_its_last_reservation_is_over() {
    let mut restaurant = Restaurant::at("2026-12-20T12:00:00");
    restaurant.book(|new| new.day = "2026-12-20".parse().unwrap());
    assert_eq!(reserved_from(hide(&restaurant, MESA_4)), "2026-12-20");
    restaurant.time.set("2026-12-21T03:59:00");
    assert_eq!(reserved_from(hide(&restaurant, MESA_4)), "2026-12-20");
    restaurant.time.set("2026-12-21T04:00:00");
    hide(&restaurant, MESA_4).unwrap();
    assert_eq!(restaurant.find(1).tables[0].name, "Mesa 4");
}
