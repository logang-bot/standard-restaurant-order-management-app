//! Finding a reservation by name or phone number.

mod common;

use backend::reservations::search::{Found, search};
use backend::reservations::{NewReservation, Status};
use common::reservations::*;

fn found(restaurant: &Restaurant, text: &str) -> Vec<String> {
    let answer = search(restaurant.reader(), text).unwrap();
    answer.reservations.into_iter().map(|reservation| reservation.customer_name).collect()
}

fn days(Found { reservations, .. }: Found) -> Vec<String> {
    reservations.into_iter().map(|reservation| reservation.business_day.to_string()).collect()
}

fn named(restaurant: &mut Restaurant, (name, phone, table): (&str, &str, i64)) {
    restaurant.book(|new| (new.customer_name, new.phone, new.table_ids) = (name.into(), phone.into(), vec![table]));
}

#[test]
fn part_of_a_name_is_enough_without_case_or_accents() {
    let mut restaurant = Restaurant::open();
    named(&mut restaurant, ("José Pérez", "70712345", MESA_1));
    named(&mut restaurant, ("Carla", "70712345", MESA_4));
    assert_eq!(found(&restaurant, "perez"), ["José Pérez"]);
    assert_eq!(found(&restaurant, " JOSE  P "), ["José Pérez"]);
    assert!(found(&restaurant, "rosa").is_empty());
}

#[test]
fn a_phone_number_is_found_however_it_is_written() {
    let mut restaurant = Restaurant::open();
    named(&mut restaurant, ("Rosa", "+591 (2) 241-5566", MESA_1));
    for text in ["2415566", "241 55", "(2) 241", "5566"] {
        assert_eq!(found(&restaurant, text), ["Rosa"], "{text}");
    }
    assert!(found(&restaurant, "2415567").is_empty());
}

#[test]
fn a_number_is_looked_for_in_names_and_phones() {
    let mut restaurant = Restaurant::open();
    named(&mut restaurant, ("Grupo 12", "79999999", MESA_1));
    named(&mut restaurant, ("Rosa", "70712345", MESA_4));
    named(&mut restaurant, ("Luis", "79999999", MESA_5));
    assert_eq!(found(&restaurant, "12"), ["Grupo 12", "Rosa"]);
}

#[test]
fn the_next_ones_go_first_and_then_the_past_ones() {
    let mut restaurant = Restaurant::at("2026-12-14T12:00:00");
    for day in ["2027-01-21", "2026-12-15", "2026-12-20", "2026-12-22"] {
        restaurant.book(|new| new.day = day.parse().unwrap());
    }
    restaurant.time.set("2026-12-21T12:00:00");
    let answer = search(restaurant.reader(), "carla").unwrap();
    assert_eq!(days(answer), ["2026-12-22", "2027-01-21", "2026-12-20", "2026-12-15"]);
}

#[test]
fn today_is_the_business_day() {
    let mut restaurant = Restaurant::at("2026-12-20T12:00:00");
    for day in ["2026-12-20", "2026-12-21"] {
        restaurant.book(|new| new.day = day.parse().unwrap());
    }
    restaurant.time.set("2026-12-21T02:00:00");
    assert_eq!(days(search(restaurant.reader(), "carla").unwrap()), ["2026-12-20", "2026-12-21"]);
    restaurant.time.set("2026-12-21T04:00:00");
    assert_eq!(days(search(restaurant.reader(), "carla").unwrap()), ["2026-12-21", "2026-12-20"]);
}

#[test]
fn a_cancelled_one_is_found_and_says_so() {
    let mut restaurant = Restaurant::open();
    let id = restaurant.book(|_| {}).id;
    restaurant.move_to(id, Status::Cancelled).unwrap();
    assert_eq!(search(restaurant.reader(), "carla").unwrap().reservations[0].status, Status::Cancelled);
}

/// Cancels each one, so that they can all have the same table.
fn book_and_cancel(restaurant: &mut Restaurant, count: usize) {
    for _ in 0..count {
        let id = restaurant.book(|_| {}).id;
        restaurant.move_to(id, Status::Cancelled).unwrap();
    }
}

#[test]
fn it_gives_50_at_most_and_says_when_there_are_more() {
    let mut restaurant = Restaurant::open();
    book_and_cancel(&mut restaurant, 50);
    let all = search(restaurant.reader(), "carla").unwrap();
    assert_eq!((all.reservations.len(), all.more), (50, false));
    book_and_cancel(&mut restaurant, 1);
    let some = search(restaurant.reader(), "carla").unwrap();
    assert_eq!((some.reservations.len(), some.more), (50, true));
}

#[test]
fn signs_mean_nothing_special() {
    let mut restaurant = Restaurant::open();
    named(&mut restaurant, ("Rosa", "+591 70712345", MESA_1));
    named(&mut restaurant, ("100% Gol", "70712345", MESA_4));
    named(&mut restaurant, ("Ana_Luz", "70712345", MESA_5));
    assert_eq!(found(&restaurant, "%"), ["100% Gol"]);
    assert_eq!(found(&restaurant, "_"), ["Ana_Luz"]);
    assert!(found(&restaurant, "+").is_empty());
}

#[test]
fn an_empty_text_is_refused() {
    let mut restaurant = Restaurant::open();
    let new: NewReservation = restaurant.another();
    restaurant.take(new).unwrap();
    assert!(["", "   "].iter().all(|text| is_invalid(&search(restaurant.reader(), text))));
}
