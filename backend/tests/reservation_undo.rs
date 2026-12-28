//! Undoing a change of status, and the history of a reservation.

mod common;

use backend::reservations::{self, Reservation, ReservationChange, ReservationError, Status};
use common::reservations::*;

const EVENING: &str = "2026-12-26T20:40:00";

/// Books one that evening and gives it that status.
fn moved(status: Status) -> (Restaurant, Reservation) {
    let mut restaurant = Restaurant::at(EVENING);
    let before = restaurant.book(|_| {});
    restaurant.move_to(before.id, status).unwrap();
    (restaurant, before)
}

fn is_status_changed(answer: &Answer) -> bool {
    matches!(answer, Err(ReservationError::StatusChanged))
}

#[test]
fn each_status_can_be_undone_and_the_table_is_held_again() {
    for status in [Status::Arrived, Status::NoShow, Status::Cancelled] {
        let (mut restaurant, before) = moved(status);
        restaurant.time.set("2026-12-26T20:40:30");
        assert_eq!(restaurant.undo(before.id, status).unwrap().reservation, before);
        let another = restaurant.another();
        assert_eq!(unavailable(restaurant.take(another)), ["Mesa 4"], "{status:?}");
    }
}

#[test]
fn it_can_not_be_undone_after_30_seconds() {
    let (mut restaurant, before) = moved(Status::NoShow);
    restaurant.time.set("2026-12-26T20:40:31");
    assert!(matches!(restaurant.undo(before.id, Status::NoShow), Err(ReservationError::UndoExpired)));
    assert_eq!(restaurant.find(before.id).status, Status::NoShow);
}

#[test]
fn only_the_last_thing_that_happened_can_be_undone() {
    let (mut restaurant, before) = moved(Status::NoShow);
    restaurant.move_to(before.id, Status::Arrived).unwrap();
    assert!(is_status_changed(&restaurant.undo(before.id, Status::NoShow)));
    assert_eq!(restaurant.undo(before.id, Status::Arrived).unwrap().reservation.status, Status::NoShow);
}

#[test]
fn one_that_was_just_taken_has_nothing_to_undo() {
    let mut restaurant = Restaurant::at(EVENING);
    let taken = restaurant.book(|_| {});
    assert!(is_status_changed(&restaurant.undo(taken.id, Status::Booked)));
    assert!(is_status_changed(&restaurant.undo(taken.id, Status::Arrived)));
}

#[test]
fn the_same_undo_twice_is_one() {
    let (mut restaurant, before) = moved(Status::Cancelled);
    assert!(restaurant.undo(before.id, Status::Cancelled).unwrap().changed);
    restaurant.time.set("2026-12-26T20:45:00");
    assert!(!restaurant.undo(before.id, Status::Cancelled).unwrap().changed);
    assert_eq!(restaurant.count("reservation_events"), 3);
}

#[test]
fn an_undo_never_takes_a_table_reserved_for_the_same_dinner() {
    let (mut restaurant, before) = moved(Status::Cancelled);
    restaurant.book(|new| new.customer_name = "Luis".into());
    assert_eq!(unavailable(restaurant.undo(before.id, Status::Cancelled)), ["Mesa 4"]);
    assert_eq!(restaurant.find(before.id).status, Status::Cancelled);
}

#[test]
fn a_reservation_for_lunch_does_not_stop_the_undo_of_one_for_dinner() {
    let (mut restaurant, before) = moved(Status::Cancelled);
    restaurant.book(|new| new.time = "13:00".parse().unwrap());
    restaurant.undo(before.id, Status::Cancelled).unwrap();
}

#[test]
fn an_undo_does_not_take_a_table_hidden_since() {
    let (mut restaurant, before) = moved(Status::NoShow);
    restaurant.hide(MESA_4);
    assert_eq!(unavailable(restaurant.undo(before.id, Status::NoShow)), ["Mesa 4"]);
}

#[test]
fn undoing_a_late_arrival_frees_the_table_again() {
    let (mut restaurant, before) = moved(Status::NoShow);
    restaurant.move_to(before.id, Status::Arrived).unwrap();
    restaurant.undo(before.id, Status::Arrived).unwrap();
    restaurant.book(|_| {});
}

/// Kind, status before and after, version, time, who and when, in order.
type Entry = (String, Option<String>, String, i64, String, i64, String);

fn history(restaurant: &Restaurant) -> Vec<Entry> {
    let columns = "kind, from_status, to_status, version, starts_at, employee_id, at";
    let mut read = restaurant.conn.prepare(&format!("SELECT {columns} FROM reservation_events ORDER BY id")).unwrap();
    let entry = |row: &rusqlite::Row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?, row.get(4)?, row.get(5)?, row.get(6)?));
    read.query_map([], entry).unwrap().map(Result::unwrap).collect()
}

fn tables_of_version(restaurant: &Restaurant, version: i64) -> Vec<i64> {
    let mut read = restaurant.conn.prepare("SELECT table_id FROM reservation_tables WHERE version = ?1").unwrap();
    read.query_map([version], |row| row.get(0)).unwrap().map(Result::unwrap).collect()
}

/// *Ana* takes one for *Mesa 4* at 20:00, *Luis* changes it to *Mesa 5* at 21:00,
/// *Ana* marks it *Llegó* and *Luis* undoes it, a minute apart except the last.
fn a_busy_evening() -> Restaurant {
    let mut restaurant = Restaurant::at("2026-12-26T18:00:00");
    let taken = restaurant.book(|_| {});
    restaurant.time.set("2026-12-26T18:01:00");
    let wanted = ReservationChange { time: "21:00".parse().unwrap(), table_ids: vec![MESA_5], ..same(&taken) };
    reservations::change(restaurant.desk(LUIS), taken.id, wanted).unwrap();
    restaurant.time.set("2026-12-26T18:02:00");
    restaurant.move_to(taken.id, Status::Arrived).unwrap();
    reservations::undo(restaurant.desk(LUIS), taken.id, Status::Arrived).unwrap();
    restaurant
}

#[test]
fn the_history_says_who_did_what_and_when() {
    let restaurant = a_busy_evening();
    let history = history(&restaurant);
    let what: Vec<_> = history.iter().map(|(kind, from, to, ..)| (kind.as_str(), from.as_deref(), to.as_str())).collect();
    assert_eq!(what, [("taken", None, "booked"), ("changed", Some("booked"), "booked"), ("moved", Some("booked"), "arrived"), ("move_undone", Some("arrived"), "booked")]);
    let said: Vec<_> = history.iter().map(|(_, _, _, version, starts_at, who, _)| (*version, &starts_at[11..], *who)).collect();
    assert_eq!(said, [(1, "20:00", ANA), (2, "21:00", LUIS), (2, "21:00", ANA), (2, "21:00", LUIS)]);
    assert!(history.windows(2).all(|two| two[0].6 <= two[1].6) && history[0].6 < history[1].6);
}

#[test]
fn the_history_keeps_the_tables_of_each_version() {
    let restaurant = a_busy_evening();
    assert_eq!([tables_of_version(&restaurant, 1), tables_of_version(&restaurant, 2)], [[MESA_4], [MESA_5]]);
}

#[test]
fn a_refused_request_adds_nothing_to_the_history() {
    let mut restaurant = Restaurant::open();
    let carla = restaurant.book(|_| {});
    let from_another_version = ReservationChange { version: 9, note: "otra".into(), ..same(&carla) };
    assert!(restaurant.change(carla.id, from_another_version).is_err());
    assert!(restaurant.move_to(carla.id, Status::Arrived).is_err());
    assert_eq!(restaurant.count("reservation_events"), 1);
}
