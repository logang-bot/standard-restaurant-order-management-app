//! Reading the reservations of a business day.

mod common;

use backend::reservations::day::{self, Day, HeldBy};
use backend::reservations::day_hours::{HoursChange, change_day};
use backend::reservations::{Hours, Status};
use common::reservations::*;

fn load(restaurant: &Restaurant, chosen: Option<&str>) -> Day {
    day::load(&restaurant.conn, restaurant.clock().today(), chosen.map(|day| day.parse().unwrap())).unwrap()
}

fn names(day: &Day) -> Vec<&str> {
    day.reservations.iter().map(|reservation| reservation.customer_name.as_str()).collect()
}

fn give(restaurant: &mut Restaurant, day: &str, (hours, confirmed): (Hours, usize)) {
    change_day(restaurant.desk(LUIS), day.parse().unwrap(), HoursChange { hours: Some(hours), confirmed }).unwrap();
}

#[test]
fn they_come_by_time_with_the_ones_after_midnight_last() {
    let mut restaurant = Restaurant::open();
    give(&mut restaurant, "2026-12-26", (hours(LUNCH, Some(("18:00", "02:00"))), 0));
    for (name, time, table) in [("Rosa", "00:30", MESA_1), ("Luis", "23:00", MESA_4), ("Elena", "12:30", MESA_4), ("Hugo", "20:00", MESA_5)] {
        restaurant.book(|new| (new.customer_name, new.time, new.table_ids) = (name.into(), time.parse().unwrap(), vec![table]));
    }
    assert_eq!(names(&load(&restaurant, Some("2026-12-26"))), ["Elena", "Hugo", "Luis", "Rosa"]);
    assert_eq!(names(&load(&restaurant, Some("2026-12-27"))), Vec::<&str>::new());
}

#[test]
fn every_status_is_there() {
    let mut restaurant = Restaurant::open();
    let id = restaurant.book(|_| {}).id;
    restaurant.move_to(id, Status::Cancelled).unwrap();
    restaurant.book(|new| new.customer_name = "Rosa".into());
    assert_eq!(load(&restaurant, Some("2026-12-26")).reservations.len(), 2);
}

#[test]
fn without_a_day_it_is_the_current_business_day() {
    let restaurant = Restaurant::at("2026-12-21T02:00:00");
    let today = load(&restaurant, None);
    assert_eq!([today.business_day, today.calendar.today, today.calendar.last_day].map(|day| day.to_string()), ["2026-12-20", "2026-12-20", "2027-12-20"]);
    assert_eq!(today.calendar.day_start, "04:00");
    restaurant.time.set("2026-12-21T04:00:00");
    assert_eq!(load(&restaurant, None).business_day.to_string(), "2026-12-21");
}

#[test]
fn it_says_the_hours_and_who_gave_the_day_its_own() {
    let mut restaurant = Restaurant::open();
    let no_dinner = hours(LUNCH, None);
    give(&mut restaurant, "2026-12-24", (no_dinner, 0));
    let eve = load(&restaurant, Some("2026-12-24"));
    assert_eq!((eve.hours, eve.own_hours.unwrap().changed_by.id), (no_dinner, LUIS));
    let christmas = load(&restaurant, Some("2026-12-25"));
    assert_eq!((christmas.hours, christmas.own_hours), (Hours::default(), None));
}

#[test]
fn it_says_who_holds_each_table_for_lunch_and_for_dinner() {
    let mut restaurant = Restaurant::open();
    let lunch = restaurant.book(|new| new.time = "12:30".parse().unwrap()).id;
    let cancelled = restaurant.book(|new| new.table_ids = vec![MESA_5]).id;
    restaurant.move_to(cancelled, Status::Cancelled).unwrap();
    restaurant.hide(TERRAZA);
    let tables = load(&restaurant, Some("2026-12-26")).tables;
    assert_eq!(tables.iter().map(|table| table.name.as_str()).collect::<Vec<_>>(), ["Mesa 1", "Mesa 4", "Mesa 5"]);
    assert_eq!(tables[1].held_by, HeldBy { lunch: Some(lunch), dinner: None });
    assert_eq!(tables[2].held_by, HeldBy { lunch: None, dinner: None });
}

#[test]
fn one_is_outside_the_hours_only_while_they_do_not_include_it() {
    let mut restaurant = Restaurant::open();
    let id = restaurant.book(|_| {}).id;
    assert!(!restaurant.find(id).outside_hours);
    give(&mut restaurant, "2026-12-26", (hours(LUNCH, Some(("18:00", "19:00"))), 1));
    assert!(restaurant.find(id).outside_hours);
    give(&mut restaurant, "2026-12-26", (hours(LUNCH, None), 1));
    assert!(restaurant.find(id).outside_hours);
    restaurant.time.set("2026-12-27T04:00:00");
    assert!(!restaurant.find(id).outside_hours, "its day is over");
}

#[test]
fn a_past_day_has_the_tables_it_had_with_the_names_of_now() {
    let mut restaurant = Restaurant::open();
    restaurant.book(|_| {});
    restaurant.time.set("2027-01-20T12:00:00");
    restaurant.conn.execute("UPDATE dining_tables SET name = 'Patio' WHERE id = ?1", [MESA_4]).unwrap();
    assert_eq!(load(&restaurant, Some("2026-12-26")).reservations[0].tables[0].name, "Patio");
}
