//! The hours of a day and the usual ones, and what a change leaves out.

mod common;

use backend::reservations::day_hours::{HoursChange, change_day, change_usual, of_day};
use backend::reservations::{Hours, ReservationError, Status, hours::usual};
use chrono::NaiveDate;
use common::reservations::*;

const EVE: &str = "2026-12-24";

fn day(text: &str) -> NaiveDate {
    text.parse().unwrap()
}

fn give(restaurant: &mut Restaurant, day: &str, hours: Option<Hours>) -> Answer<bool> {
    confirm(restaurant, day, (hours, 0))
}

fn confirm(restaurant: &mut Restaurant, day: &str, (hours, confirmed): (Option<Hours>, usize)) -> Answer<bool> {
    change_day(restaurant.desk(ANA), day.parse().unwrap(), HoursChange { hours, confirmed })
}

fn give_usual(restaurant: &mut Restaurant, hours: Hours, confirmed: usize) -> Answer<bool> {
    change_usual(&mut restaurant.conn, &restaurant.time.clock(), HoursChange { hours, confirmed })
}

/// Books *Mesa 1* and the ones after it, one for each time.
fn book_at(restaurant: &mut Restaurant, day: &str, times: &[&str]) -> Vec<i64> {
    let book = |(i, time): (usize, &&str)| {
        restaurant.book(|new| (new.day, new.time, new.table_ids) = (day.parse().unwrap(), time.parse().unwrap(), vec![i as i64 + 1])).id
    };
    times.iter().enumerate().map(book).collect()
}

fn left_out(answer: Answer<bool>) -> (usize, String) {
    match answer {
        Err(ReservationError::HoursLeaveOut { count, day }) => (count, day.to_string()),
        other => panic!("{other:?}"),
    }
}

#[test]
fn a_day_has_the_usual_hours_until_it_is_given_its_own() {
    let mut restaurant = Restaurant::open();
    let before = of_day(&restaurant.conn, day(EVE)).unwrap();
    assert_eq!((before.hours, before.own), (Hours::default(), None));
    let no_dinner = hours(LUNCH, None);
    assert!(change_day(restaurant.desk(LUIS), day(EVE), HoursChange { hours: Some(no_dinner), confirmed: 0 }).unwrap());
    let after = of_day(&restaurant.conn, day(EVE)).unwrap();
    assert_eq!((after.hours, after.own.unwrap().changed_by.name.as_str()), (no_dinner, "Luis"));
    assert_eq!(of_day(&restaurant.conn, day("2026-12-25")).unwrap().own, None);
}

#[test]
fn a_day_with_its_own_hours_does_not_follow_the_usual_ones() {
    let mut restaurant = Restaurant::open();
    give(&mut restaurant, EVE, Some(hours(LUNCH, None))).unwrap();
    let late = hours(LUNCH, Some(("19:00", "01:00")));
    give_usual(&mut restaurant, late, 0).unwrap();
    assert_eq!(of_day(&restaurant.conn, day(EVE)).unwrap().hours, hours(LUNCH, None));
    assert_eq!(of_day(&restaurant.conn, day("2026-12-25")).unwrap().hours, late);
}

#[test]
fn going_back_to_the_usual_hours_keeps_who_did_what() {
    let mut restaurant = Restaurant::open();
    give(&mut restaurant, EVE, Some(hours(LUNCH, None))).unwrap();
    give(&mut restaurant, EVE, None).unwrap();
    let after = of_day(&restaurant.conn, day(EVE)).unwrap();
    assert_eq!((after.hours, after.own), (Hours::default(), None));
    assert_eq!(restaurant.count("reservation_hours"), 2);
}

#[test]
fn the_same_hours_again_change_nothing() {
    let mut restaurant = Restaurant::open();
    assert!(!give(&mut restaurant, EVE, None).unwrap());
    assert!(give(&mut restaurant, EVE, Some(hours(LUNCH, None))).unwrap());
    assert!(!give(&mut restaurant, EVE, Some(hours(LUNCH, None))).unwrap());
    assert!(!give_usual(&mut restaurant, Hours::default(), 0).unwrap());
    assert_eq!(restaurant.count("reservation_hours"), 1);
}

#[test]
fn the_hours_can_be_changed_from_today_to_a_year_later() {
    let mut restaurant = Restaurant::at("2026-12-21T03:59:00");
    let no_dinner = Some(hours(LUNCH, None));
    assert!(give(&mut restaurant, "2026-12-20", no_dinner).unwrap());
    restaurant.time.set("2026-12-21T04:00:00");
    assert!(is_invalid(&give(&mut restaurant, "2026-12-20", None)));
    assert!(is_invalid(&give(&mut restaurant, "2027-12-22", no_dinner)));
    assert!(give(&mut restaurant, "2027-12-21", no_dinner).unwrap());
}

#[test]
fn a_day_says_how_many_are_left_out_until_that_number_is_confirmed() {
    let mut restaurant = Restaurant::open();
    let ids = book_at(&mut restaurant, EVE, &["19:00", "20:00", "21:00"]);
    let no_dinner = Some(hours(LUNCH, None));
    assert_eq!(left_out(give(&mut restaurant, EVE, no_dinner)), (3, EVE.into()));
    assert_eq!(of_day(&restaurant.conn, day(EVE)).unwrap().own, None, "nothing changed yet");
    assert!(confirm(&mut restaurant, EVE, (no_dinner, 3)).unwrap());
    let after: Vec<_> = ids.into_iter().map(|id| restaurant.find(id)).collect();
    assert!(after.iter().all(|reservation| reservation.status == Status::Booked && reservation.outside_hours));
    assert!(after.iter().all(|reservation| !reservation.tables.is_empty()));
}

#[test]
fn one_more_that_arrives_meanwhile_is_asked_about_again() {
    let mut restaurant = Restaurant::open();
    book_at(&mut restaurant, EVE, &["19:00", "20:00", "21:00"]);
    let no_dinner = Some(hours(LUNCH, None));
    restaurant.book(|new| (new.day, new.table_ids) = (day(EVE), vec![TERRAZA]));
    assert_eq!(left_out(confirm(&mut restaurant, EVE, (no_dinner, 3))), (4, EVE.into()));
    assert!(confirm(&mut restaurant, EVE, (no_dinner, 4)).unwrap());
}

#[test]
fn those_already_left_out_do_not_count_again() {
    let mut restaurant = Restaurant::open();
    book_at(&mut restaurant, EVE, &["19:00", "20:00"]);
    confirm(&mut restaurant, EVE, (Some(hours(LUNCH, None)), 2)).unwrap();
    assert!(give(&mut restaurant, EVE, Some(hours(Some(("12:00", "15:00")), None))).unwrap());
}

#[test]
fn only_booked_ones_from_today_on_are_left_out() {
    let mut restaurant = Restaurant::at("2026-12-24T18:00:00");
    let ids = book_at(&mut restaurant, EVE, &["19:00", "20:00", "21:00"]);
    for (id, status) in ids.into_iter().zip([Status::Arrived, Status::NoShow, Status::Cancelled]) {
        restaurant.move_to(id, status).unwrap();
    }
    assert!(give(&mut restaurant, EVE, Some(hours(LUNCH, None))).unwrap());
    book_at(&mut restaurant, "2026-12-25", &["20:00"]);
    restaurant.time.set("2026-12-26T12:00:00");
    assert!(give_usual(&mut restaurant, hours(LUNCH, None), 0).unwrap());
}

#[test]
fn the_usual_hours_leave_out_the_days_without_their_own() {
    let mut restaurant = Restaurant::open();
    book_at(&mut restaurant, "2026-12-27", &["15:30"]);
    book_at(&mut restaurant, "2026-12-26", &["15:00", "15:59", "14:59"]);
    book_at(&mut restaurant, EVE, &["15:30"]);
    give(&mut restaurant, EVE, Some(hours(LUNCH, None))).unwrap();
    let shorter = hours(Some(("11:00", "15:00")), DINNER);
    assert_eq!(left_out(give_usual(&mut restaurant, shorter, 0)), (3, "2026-12-26".into()));
    assert_eq!(usual(&restaurant.conn).unwrap(), Hours::default());
    assert!(give_usual(&mut restaurant, shorter, 3).unwrap());
    assert_eq!(usual(&restaurant.conn).unwrap(), shorter);
}

#[test]
fn going_back_to_the_usual_hours_can_leave_some_out_too() {
    let mut restaurant = Restaurant::open();
    give(&mut restaurant, EVE, Some(hours(LUNCH, Some(("18:00", "02:00"))))).unwrap();
    book_at(&mut restaurant, EVE, &["00:30"]);
    assert_eq!(left_out(give(&mut restaurant, EVE, None)), (1, EVE.into()));
}
