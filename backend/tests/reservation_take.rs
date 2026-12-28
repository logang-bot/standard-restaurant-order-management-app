//! Taking a reservation, and which tables it can have.

mod common;

use backend::reservations::day_hours::{HoursChange, change_usual};
use backend::reservations::{self, Desk, NewReservation, ReservationError, Shift, Status};
use common::reservations::*;

fn at(day: &str, time: &str) -> NewReservation {
    NewReservation { day: day.parse().unwrap(), time: time.parse().unwrap(), ..carla() }
}

#[test]
fn a_reservation_says_everything_and_who_took_it() {
    let mut restaurant = Restaurant::open();
    let saved = restaurant.take(carla()).unwrap();
    let taken = saved.reservation;
    assert!(saved.changed);
    assert_eq!((taken.customer_name.as_str(), taken.phone.as_str(), taken.note.as_str()), ("Carla", "70712345", "cumpleaños"));
    assert_eq!((taken.starts_at.to_string().as_str(), taken.shift, taken.people), ("2026-12-26T20:00", Shift::Dinner, Some(6)));
    assert_eq!((tables_of(&taken), taken.status, taken.version), (vec![MESA_4], Status::Booked, 1));
    assert_eq!((taken.created_by.name.as_str(), taken.outside_hours), ("Ana", false));
}

#[test]
fn the_number_of_people_can_be_unknown() {
    let mut restaurant = Restaurant::open();
    assert_eq!(restaurant.book(|new| new.people = None).people, None);
}

#[test]
fn two_tables_can_be_reserved_and_the_seats_are_no_limit() {
    let mut restaurant = Restaurant::open();
    let large = restaurant.book(|new| (new.people, new.table_ids) = (Some(12), vec![MESA_5, MESA_4]));
    assert_eq!(tables_of(&large), [MESA_4, MESA_5]);
    let tight = restaurant.book(|new| (new.people, new.table_ids) = (Some(6), vec![MESA_1]));
    assert_eq!(tight.tables[0].seats, 4);
}

#[test]
fn a_table_has_one_reservation_for_lunch_and_one_for_dinner() {
    let mut restaurant = Restaurant::open();
    restaurant.book(|new| new.time = "12:30".parse().unwrap());
    let dinner = restaurant.book(|_| {});
    assert_eq!(dinner.shift, Shift::Dinner);
    let mut later = restaurant.another();
    later.time = "22:00".parse().unwrap();
    assert_eq!(unavailable(restaurant.take(later)), ["Mesa 4"]);
    assert_eq!(restaurant.count("reservations"), 2);
}

#[test]
fn a_refusal_names_only_the_tables_that_can_not_be_had() {
    let mut restaurant = Restaurant::open();
    restaurant.book(|new| new.table_ids = vec![MESA_5]);
    let mut both = restaurant.another();
    both.table_ids = vec![MESA_4, MESA_5];
    assert_eq!(unavailable(restaurant.take(both)), ["Mesa 5"]);
    restaurant.book(|new| new.table_ids = vec![MESA_4]);
}

#[test]
fn a_hidden_or_an_unknown_table_can_not_be_reserved() {
    let mut restaurant = Restaurant::open();
    restaurant.hide(MESA_4);
    assert_eq!(unavailable(restaurant.take(carla())), ["Mesa 4"]);
    let unknown = NewReservation { table_ids: vec![MESA_5, 999], ..carla() };
    assert!(matches!(restaurant.take(unknown), Err(ReservationError::TableNotFound)));
    assert_eq!(restaurant.count("reservations") + restaurant.count("reservation_tables"), 0);
}

#[test]
fn a_time_after_midnight_belongs_to_the_night_before() {
    let mut restaurant = Restaurant::open();
    let late = HoursChange { hours: hours(LUNCH, Some(("18:00", "02:00"))), confirmed: 0 };
    change_usual(&mut restaurant.conn, &restaurant.time.clock(), late).unwrap();
    let night = restaurant.take(at("2026-12-26", "00:30")).unwrap().reservation;
    assert_eq!((night.business_day.to_string().as_str(), night.starts_at.to_string().as_str()), ("2026-12-26", "2026-12-27T00:30"));
    restaurant.book(|new| new.day = "2026-12-27".parse().unwrap());
    let new_year = restaurant.book(|new| (new.day, new.time) = ("2026-12-31".parse().unwrap(), "01:00".parse().unwrap()));
    assert_eq!(new_year.starts_at.to_string(), "2027-01-01T01:00");
}

#[test]
fn a_time_between_shifts_is_refused_with_the_hours_of_the_day() {
    let mut restaurant = Restaurant::open();
    for time in ["10:59", "16:00", "17:00", "23:00"] {
        assert!(is_outside_hours(&restaurant.take(at("2026-12-26", time))), "{time}");
    }
    let Err(ReservationError::OutsideHours(hours)) = restaurant.take(at("2026-12-26", "17:00")) else { panic!() };
    assert_eq!(*hours, reservations::Hours::default());
    assert_eq!(restaurant.count("reservations"), 0);
}

#[test]
fn a_day_can_be_reserved_from_today_to_a_year_later() {
    let mut restaurant = Restaurant::at("2026-12-21T03:59:00");
    restaurant.take(at("2026-12-20", "20:00")).unwrap();
    restaurant.time.set("2026-12-21T04:00:00");
    assert!(is_invalid(&restaurant.take(NewReservation { idempotency_key: "d".repeat(32), ..at("2026-12-20", "20:00") })));
    assert!(is_invalid(&restaurant.take(NewReservation { idempotency_key: "d".repeat(32), ..at("2027-12-22", "20:00") })));
    restaurant.take(NewReservation { idempotency_key: "d".repeat(32), ..at("2027-12-21", "20:00") }).unwrap();
}

#[test]
fn a_time_that_has_passed_today_is_accepted() {
    let mut restaurant = Restaurant::at("2026-12-26T20:15:00");
    restaurant.take(carla()).unwrap();
}

#[test]
fn two_windows_never_get_the_same_table() {
    let mut restaurant = Restaurant::open();
    let (first, second) = (restaurant.another(), restaurant.another());
    let clock = restaurant.clock();
    let mut other = restaurant.second_connection();
    let theirs = std::thread::spawn(move || reservations::take(Desk { conn: &mut other, clock: &clock, employee: LUIS }, second));
    let answers = [restaurant.take(first), theirs.join().unwrap()];
    assert_eq!(answers.iter().filter(|answer| answer.is_ok()).count(), 1);
    assert_eq!(answers.into_iter().filter(Result::is_err).flat_map(unavailable).collect::<Vec<_>>(), ["Mesa 4"]);
}

#[test]
fn the_same_request_twice_saves_one_reservation() {
    let mut restaurant = Restaurant::open();
    let first = restaurant.take(carla()).unwrap().reservation;
    let again = restaurant.take(NewReservation { customer_name: " Carla ".into(), ..carla() }).unwrap();
    assert_eq!((again.changed, &again.reservation), (false, &first));
    let mut later = same(&first);
    later.time = "21:00".parse().unwrap();
    let changed = restaurant.change(first.id, later).unwrap().reservation;
    assert_eq!(restaurant.take(carla()).unwrap().reservation, changed, "also after a change");
    assert_eq!(restaurant.count("reservations"), 1);
}

#[test]
fn a_retry_is_recognised_once_its_day_is_over() {
    let mut restaurant = Restaurant::at("2026-12-27T03:59:00");
    restaurant.take(carla()).unwrap();
    restaurant.time.set("2026-12-27T04:00:00");
    assert!(!restaurant.take(carla()).unwrap().changed);
}

#[test]
fn the_same_key_with_other_content_is_refused_with_what_was_saved() {
    let mut restaurant = Restaurant::open();
    let saved = restaurant.take(carla()).unwrap().reservation;
    for other in [
        NewReservation { time: "21:00".parse().unwrap(), ..carla() },
        NewReservation { table_ids: vec![MESA_5], ..carla() },
        NewReservation { people: None, ..carla() },
    ] {
        let Err(ReservationError::KeyUsed(found)) = restaurant.take(other) else { panic!() };
        assert_eq!(*found, saved);
    }
}

#[test]
fn a_key_has_32_hexadecimal_digits() {
    let mut restaurant = Restaurant::open();
    for key in ["", "c", &"g".repeat(32)] {
        assert!(is_invalid(&restaurant.take(NewReservation { idempotency_key: key.into(), ..carla() })), "{key}");
    }
}
