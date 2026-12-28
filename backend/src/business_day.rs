//! What "today" means for the restaurant: a business day that starts at a set
//! hour instead of midnight, so a late shift belongs to the day it began.

use std::sync::Arc;
use std::time::Duration;

use chrono::{DateTime, Days, Local, NaiveDate, NaiveDateTime, NaiveTime, SubsecRound, TimeDelta, Utc};
use serde_json::json;

use crate::events::EventBus;

/// Published when a new business day starts, with the new day.
pub const BUSINESS_DAY_CHANGED: &str = "business_day.changed";

/// When the business day starts.
pub const DEFAULT_START: NaiveTime = NaiveTime::from_hms_opt(4, 0, 0).expect("a valid time");

/// The business day at `local` time, named after the calendar day it starts on.
pub fn business_day(local: NaiveDateTime, start: NaiveTime) -> NaiveDate {
    if local.time() < start {
        local.date() - Days::new(1)
    } else {
        local.date()
    }
}

/// When `time` is within the business day `day`: on the next date if it is before
/// the start. The inverse of [`business_day`].
pub fn time_within(day: NaiveDate, time: NaiveTime, start: NaiveTime) -> NaiveDateTime {
    if time < start { day + Days::new(1) } else { day }.and_time(time)
}

/// One reading of the clock, so its two parts are never on different sides of
/// the start of the business day.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Moment {
    /// At the precision times are stored with.
    pub at: DateTime<Utc>,
    pub today: NaiveDate,
}

/// Tells the laptop's time. Tests replace it to set the time.
#[derive(Clone)]
pub struct Clock(Arc<dyn Fn() -> DateTime<Local> + Send + Sync>);

impl Clock {
    pub fn new(now: impl Fn() -> NaiveDateTime + Send + Sync + 'static) -> Self {
        Self(Arc::new(move || local_time(now())))
    }

    pub fn now(&self) -> NaiveDateTime {
        (self.0)().naive_local()
    }

    /// The current business day.
    pub fn today(&self) -> NaiveDate {
        business_day(self.now(), DEFAULT_START)
    }

    pub fn moment(&self) -> Moment {
        let now = (self.0)();
        Moment {
            at: now.with_timezone(&Utc).trunc_subsecs(3),
            today: business_day(now.naive_local(), DEFAULT_START),
        }
    }
}

/// `naive` in the machine's time zone. Where the clocks go back it is the
/// first of the two, and where they go forward the hour that was skipped
/// becomes the next one.
fn local_time(naive: NaiveDateTime) -> DateTime<Local> {
    naive
        .and_local_timezone(Local)
        .earliest()
        .or_else(|| (naive + TimeDelta::hours(1)).and_local_timezone(Local).earliest())
        .expect("clocks go forward by an hour at most")
}

impl Default for Clock {
    fn default() -> Self {
        Self(Arc::new(Local::now))
    }
}

impl std::fmt::Debug for Clock {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("Clock")
    }
}

/// Publishes [`BUSINESS_DAY_CHANGED`] when the day differs from the last one
/// seen, for the life of the app.
///
/// Compares every `interval` instead of sleeping until the boundary: timers
/// may stand still while the laptop sleeps, and its clock can be changed.
pub fn announce_changes(
    clock: Clock,
    events: EventBus,
    interval: Duration,
) -> impl Future<Output = ()> {
    // Read now, not when the task first runs, so no change is missed.
    let mut last = clock.today();
    async move {
        loop {
            tokio::time::sleep(interval).await;
            let today = clock.today();
            if today != last {
                last = today;
                tracing::info!(%today, "new business day");
                events.publish(BUSINESS_DAY_CHANGED, json!({ "businessDay": today }));
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn day_at(local: &str) -> String {
        business_day(local.parse().unwrap(), DEFAULT_START).to_string()
    }

    #[test]
    fn the_day_starts_at_four() {
        assert_eq!(day_at("2026-12-21T03:59:59"), "2026-12-20");
        assert_eq!(day_at("2026-12-21T04:00:00"), "2026-12-21");
        assert_eq!(day_at("2026-12-20T23:59:00"), "2026-12-20");
    }

    fn within(day: &str, time: &str) -> String {
        time_within(day.parse().unwrap(), time.parse().unwrap(), DEFAULT_START).to_string()
    }

    #[test]
    fn a_time_before_four_is_on_the_next_date() {
        assert_eq!(within("2026-12-26", "04:00:00"), "2026-12-26 04:00:00");
        assert_eq!(within("2026-12-26", "23:59:00"), "2026-12-26 23:59:00");
        assert_eq!(within("2026-12-26", "00:30:00"), "2026-12-27 00:30:00");
        assert_eq!(within("2026-12-26", "03:59:00"), "2026-12-27 03:59:00");
        assert_eq!(within("2026-12-31", "01:00:00"), "2027-01-01 01:00:00");
        assert_eq!(within("2027-02-28", "02:00:00"), "2027-03-01 02:00:00");
    }

    #[test]
    fn every_hour_of_a_business_day_belongs_to_it() {
        let day: NaiveDate = "2026-12-31".parse().unwrap();
        for hour in 0..24 {
            let time = NaiveTime::from_hms_opt(hour, 0, 0).unwrap();
            assert_eq!(business_day(time_within(day, time, DEFAULT_START), DEFAULT_START), day, "{hour}");
        }
    }

    #[test]
    fn a_moment_is_one_reading_in_utc_and_its_business_day() {
        for (local, day) in [
            ("2026-12-21T03:59:59.900", "2026-12-20"),
            ("2026-12-21T04:00:00", "2026-12-21"),
            ("2026-12-21T16:20:11.120", "2026-12-21"),
        ] {
            let local: NaiveDateTime = local.parse().unwrap();
            let moment = Clock::new(move || local).moment();
            // Whatever the time zone of the machine that runs the test.
            assert_eq!(moment.at.with_timezone(&Local).naive_local(), local);
            assert_eq!(moment.today.to_string(), day);
        }
    }

    #[test]
    fn a_moment_reads_the_clock_once() {
        let readings = std::sync::atomic::AtomicUsize::new(0);
        let clock = Clock::new(move || {
            let n = readings.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
            // The first reading is just before 04:00 and the next just after.
            ["2026-12-21T03:59:59.999", "2026-12-21T04:00:00"][n].parse().unwrap()
        });
        let moment = clock.moment();
        assert_eq!(moment.today.to_string(), "2026-12-20");
        assert_eq!(business_day(moment.at.with_timezone(&Local).naive_local(), DEFAULT_START), moment.today);
    }

    #[test]
    fn a_moment_has_the_precision_times_are_stored_with() {
        let now = Clock::default().moment().at;
        assert_eq!(now.timestamp_subsec_nanos() % 1_000_000, 0);
    }

    #[test]
    fn new_years_night_belongs_to_the_old_year() {
        assert_eq!(day_at("2027-01-01T02:00:00"), "2026-12-31");
    }
}
