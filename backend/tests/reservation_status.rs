//! What happens to a reservation on its day.

mod common;

use backend::reservations::day_hours::{HoursChange, change_day};
use backend::reservations::{Reservation, ReservationError, Status};
use common::reservations::*;

const REFUSED: [(Status, Status); 8] = [
    (Status::Arrived, Status::Booked),
    (Status::Arrived, Status::NoShow),
    (Status::Arrived, Status::Cancelled),
    (Status::NoShow, Status::Booked),
    (Status::NoShow, Status::Cancelled),
    (Status::Cancelled, Status::Booked),
    (Status::Cancelled, Status::Arrived),
    (Status::Cancelled, Status::NoShow),
];
const EVERY: [Status; 4] = [Status::Booked, Status::Arrived, Status::NoShow, Status::Cancelled];

/// On the evening of the day of [`carla`].
fn that_evening() -> Restaurant {
    Restaurant::at("2026-12-26T20:40:00")
}

/// Books one and gives it that status.
fn with_status(restaurant: &mut Restaurant, status: Status) -> Reservation {
    let id = restaurant.book(|_| {}).id;
    restaurant.move_to(id, status).unwrap().reservation
}

fn is_status_changed(answer: &Answer) -> bool {
    matches!(answer, Err(ReservationError::StatusChanged))
}

#[test]
fn a_booked_one_can_go_to_any_of_the_others() {
    for to in [Status::Arrived, Status::NoShow, Status::Cancelled] {
        let mut restaurant = that_evening();
        let moved = with_status(&mut restaurant, to);
        assert_eq!((moved.status, moved.version), (to, 1));
        assert_eq!(restaurant.count("reservation_events"), 2);
    }
}

#[test]
fn every_other_step_is_refused() {
    for (from, to) in REFUSED {
        let mut restaurant = that_evening();
        let before = with_status(&mut restaurant, from);
        assert!(is_status_changed(&restaurant.move_to(before.id, to)), "{from:?} to {to:?}");
        assert_eq!(restaurant.find(before.id), before);
    }
}

#[test]
fn the_status_it_already_has_changes_nothing() {
    for status in EVERY {
        let mut restaurant = that_evening();
        let before = with_status(&mut restaurant, status);
        let events = restaurant.count("reservation_events");
        assert!(!restaurant.move_to(before.id, status).unwrap().changed);
        assert_eq!(restaurant.count("reservation_events"), events, "{status:?}");
    }
}

#[test]
fn nobody_arrives_or_fails_to_come_before_the_day() {
    let mut restaurant = Restaurant::at("2026-12-26T03:59:00");
    let id = restaurant.book(|_| {}).id;
    assert!(is_invalid(&restaurant.move_to(id, Status::Arrived)));
    assert!(is_invalid(&restaurant.move_to(id, Status::NoShow)));
    restaurant.time.set("2026-12-26T04:00:00");
    restaurant.move_to(id, Status::Arrived).unwrap();
}

#[test]
fn one_can_be_cancelled_in_advance_and_its_table_is_free() {
    let mut restaurant = Restaurant::open();
    with_status(&mut restaurant, Status::Cancelled);
    restaurant.book(|_| {});
}

#[test]
fn one_that_did_not_come_frees_its_table_and_one_that_arrived_keeps_it() {
    let mut restaurant = that_evening();
    with_status(&mut restaurant, Status::NoShow);
    with_status(&mut restaurant, Status::Arrived);
    let another = restaurant.another();
    assert_eq!(unavailable(restaurant.take(another)), ["Mesa 4"]);
}

#[test]
fn one_that_nobody_marked_can_be_marked_the_next_day() {
    for to in [Status::Arrived, Status::NoShow, Status::Cancelled] {
        let mut restaurant = Restaurant::open();
        let id = restaurant.book(|_| {}).id;
        restaurant.time.set("2026-12-27T10:00:00");
        assert_eq!(restaurant.find(id).status, Status::Booked);
        restaurant.move_to(id, to).unwrap();
    }
}

#[test]
fn one_outside_the_hours_can_arrive() {
    let mut restaurant = Restaurant::open();
    let carla = restaurant.book(|_| {});
    let no_dinner = HoursChange { hours: Some(hours(LUNCH, None)), confirmed: 1 };
    change_day(restaurant.desk(ANA), carla.business_day, no_dinner).unwrap();
    restaurant.time.set("2026-12-26T20:00:00");
    let arrived = restaurant.move_to(carla.id, Status::Arrived).unwrap().reservation;
    assert_eq!((arrived.status, arrived.outside_hours), (Status::Arrived, false));
}

#[test]
fn a_late_arrival_takes_its_table_again() {
    let mut restaurant = that_evening();
    let carla = with_status(&mut restaurant, Status::NoShow);
    restaurant.time.set("2026-12-27T01:10:00");
    restaurant.move_to(carla.id, Status::Arrived).unwrap();
    let another = restaurant.another();
    assert_eq!(unavailable(restaurant.take(another)), ["Mesa 4"]);
}

#[test]
fn a_late_arrival_does_not_take_a_table_that_was_given_away() {
    let mut restaurant = that_evening();
    let carla = with_status(&mut restaurant, Status::NoShow);
    let luis = restaurant.book(|new| new.customer_name = "Luis".into());
    assert_eq!(unavailable(restaurant.move_to(carla.id, Status::Arrived)), ["Mesa 4"]);
    assert_eq!((restaurant.find(carla.id), restaurant.find(luis.id)), (carla, luis));
}

#[test]
fn a_late_arrival_is_only_for_the_same_day() {
    let mut restaurant = that_evening();
    let carla = with_status(&mut restaurant, Status::NoShow);
    restaurant.time.set("2026-12-27T04:00:00");
    assert!(is_status_changed(&restaurant.move_to(carla.id, Status::Arrived)));
}

#[test]
fn an_unknown_reservation_is_not_moved() {
    let mut restaurant = that_evening();
    assert!(matches!(restaurant.move_to(999, Status::Arrived), Err(ReservationError::NotFound)));
}
