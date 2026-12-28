//! Changing a reservation while it is booked.

mod common;

use backend::reservations::day_hours::{HoursChange, change_day};
use backend::reservations::{Reservation, ReservationChange, ReservationError, Shift, Status};
use common::reservations::*;

/// Nothing in it is as in [`carla`].
fn everything_else() -> ReservationChange {
    ReservationChange {
        version: 1,
        customer_name: "Carla Vargas".into(),
        phone: "2 241 5566".into(),
        day: "2026-12-27".parse().unwrap(),
        time: "13:00".parse().unwrap(),
        people: None,
        table_ids: vec![MESA_1, TERRAZA],
        note: String::new(),
    }
}

fn at(reservation: &Reservation, day: &str, time: &str) -> ReservationChange {
    ReservationChange { day: day.parse().unwrap(), time: time.parse().unwrap(), ..same(reservation) }
}

#[test]
fn everything_that_was_typed_can_be_changed() {
    let mut restaurant = Restaurant::open();
    let before = restaurant.book(|_| {});
    let after = restaurant.change(before.id, everything_else()).unwrap().reservation;
    assert_eq!(same(&after), ReservationChange { version: 2, ..everything_else() });
    assert_eq!((after.shift, after.starts_at.to_string().as_str()), (Shift::Lunch, "2026-12-27T13:00"));
}

#[test]
fn who_took_it_and_when_stay() {
    let mut restaurant = Restaurant::open();
    let before = restaurant.book(|_| {});
    restaurant.time.set("2026-12-22T10:00:00");
    let wanted = ReservationChange { note: "silla para bebé".into(), ..same(&before) };
    let after = backend::reservations::change(restaurant.desk(LUIS), before.id, wanted).unwrap().reservation;
    assert_eq!((after.created_by, after.created_at), (before.created_by, before.created_at));
}

#[test]
fn another_day_lets_go_of_the_tables_and_takes_them_there() {
    let mut restaurant = Restaurant::open();
    let carla = restaurant.book(|_| {});
    restaurant.change(carla.id, ReservationChange { day: "2026-12-27".parse().unwrap(), ..same(&carla) }).unwrap();
    restaurant.book(|_| {});
    let mut there = restaurant.another();
    there.day = "2026-12-27".parse().unwrap();
    assert_eq!(unavailable(restaurant.take(there)), ["Mesa 4"]);
}

#[test]
fn without_place_on_the_other_day_or_shift_everything_stays_as_it_was() {
    let mut restaurant = Restaurant::open();
    let carla = restaurant.book(|new| new.time = "13:00".parse().unwrap());
    restaurant.book(|_| {});
    restaurant.book(|new| new.day = "2026-12-27".parse().unwrap());
    assert_eq!(unavailable(restaurant.change(carla.id, at(&carla, "2026-12-27", "20:00"))), ["Mesa 4"]);
    assert_eq!(unavailable(restaurant.change(carla.id, at(&carla, "2026-12-26", "21:00"))), ["Mesa 4"]);
    assert_eq!(restaurant.find(carla.id), carla);
    let mut lunch = restaurant.another();
    lunch.time = "12:00".parse().unwrap();
    assert_eq!(unavailable(restaurant.take(lunch)), ["Mesa 4"], "it still holds its table");
}

#[test]
fn from_lunch_to_dinner_the_table_is_free_at_lunch() {
    let mut restaurant = Restaurant::open();
    let carla = restaurant.book(|new| new.time = "13:00".parse().unwrap());
    let dinner = ReservationChange { time: "21:00".parse().unwrap(), ..same(&carla) };
    assert_eq!(restaurant.change(carla.id, dinner).unwrap().reservation.shift, Shift::Dinner);
    restaurant.book(|new| new.time = "12:00".parse().unwrap());
}

#[test]
fn another_time_of_the_same_shift_keeps_the_tables() {
    let mut restaurant = Restaurant::open();
    let carla = restaurant.book(|_| {});
    let later = ReservationChange { time: "21:00".parse().unwrap(), ..same(&carla) };
    assert_eq!(tables_of(&restaurant.change(carla.id, later).unwrap().reservation), [MESA_4]);
}

#[test]
fn changes_do_not_overwrite_each_other() {
    let mut restaurant = Restaurant::open();
    let carla = restaurant.book(|_| {});
    restaurant.change(carla.id, ReservationChange { time: "21:00".parse().unwrap(), ..same(&carla) }).unwrap();
    let old = ReservationChange { note: "otra".into(), ..same(&carla) };
    let refused = restaurant.change(carla.id, old);
    let now = restaurant.find(carla.id);
    assert!(matches!(refused, Err(ReservationError::Changed(saved)) if *saved == now));
    assert_eq!((now.starts_at.to_string().as_str(), now.note.as_str()), ("2026-12-26T21:00", "cumpleaños"));
}

#[test]
fn a_change_whose_answer_was_lost_can_be_sent_again() {
    let mut restaurant = Restaurant::open();
    let carla = restaurant.book(|_| {});
    let later = ReservationChange { time: "21:00".parse().unwrap(), ..same(&carla) };
    let saved = restaurant.change(carla.id, later.clone()).unwrap().reservation;
    let again = restaurant.change(carla.id, later).unwrap();
    assert_eq!((again.changed, again.reservation), (false, saved));
    assert_eq!(restaurant.count("reservation_events"), 2);
}

#[test]
fn a_change_that_changes_nothing_adds_nothing_to_the_history() {
    let mut restaurant = Restaurant::open();
    let carla = restaurant.book(|new| new.table_ids = vec![MESA_5, MESA_4]);
    let saved = restaurant.change(carla.id, ReservationChange { table_ids: vec![MESA_5, MESA_4], ..same(&carla) }).unwrap();
    assert_eq!((saved.changed, saved.reservation), (false, carla));
    assert_eq!(restaurant.count("reservation_events"), 1);
}

#[test]
fn only_a_booked_reservation_can_be_changed() {
    let mut restaurant = Restaurant::at("2026-12-26T19:00:00");
    for (status, table) in [(Status::Arrived, MESA_1), (Status::NoShow, MESA_4), (Status::Cancelled, MESA_5)] {
        let id = restaurant.book(|new| new.table_ids = vec![table]).id;
        let moved = restaurant.move_to(id, status).unwrap().reservation;
        let wanted = ReservationChange { note: "otra".into(), ..same(&moved) };
        assert!(matches!(restaurant.change(id, wanted), Err(ReservationError::NotEditable)), "{status:?}");
    }
}

#[test]
fn a_change_obeys_the_same_limits() {
    let mut restaurant = Restaurant::open();
    let carla = restaurant.book(|_| {});
    let wrong = [
        ReservationChange { customer_name: " ".into(), ..same(&carla) },
        ReservationChange { people: Some(0), ..same(&carla) },
        ReservationChange { table_ids: vec![], ..same(&carla) },
        ReservationChange { day: "2026-12-20".parse().unwrap(), ..same(&carla) },
    ];
    assert!(wrong.into_iter().all(|change| is_invalid(&restaurant.change(carla.id, change))));
}

#[test]
fn an_unknown_reservation_is_not_changed() {
    let mut restaurant = Restaurant::open();
    let carla = restaurant.book(|_| {});
    assert!(matches!(restaurant.change(999, same(&carla)), Err(ReservationError::NotFound)));
}

/// One for dinner on a day that has none any more.
fn one_left_out() -> (Restaurant, Reservation) {
    let mut restaurant = Restaurant::open();
    let carla = restaurant.book(|_| {});
    let no_dinner = HoursChange { hours: Some(hours(LUNCH, None)), confirmed: 1 };
    change_day(restaurant.desk(ANA), carla.business_day, no_dinner).unwrap();
    (restaurant, carla)
}

#[test]
fn one_outside_the_hours_can_still_have_its_note_changed() {
    let (mut restaurant, carla) = one_left_out();
    let noted = ReservationChange { note: "otra".into(), ..same(&carla) };
    let after = restaurant.change(carla.id, noted).unwrap().reservation;
    assert_eq!((after.shift, after.outside_hours), (Shift::Dinner, true));
}

#[test]
fn one_outside_the_hours_can_only_go_to_a_time_within_them() {
    let (mut restaurant, carla) = one_left_out();
    assert!(is_outside_hours(&restaurant.change(carla.id, at(&carla, "2026-12-26", "21:00"))));
    let lunch = restaurant.change(carla.id, at(&carla, "2026-12-26", "13:00")).unwrap().reservation;
    assert!(!lunch.outside_hours);
}
