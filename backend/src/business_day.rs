//! What "today" means for the restaurant: a business day that starts at a set
//! hour instead of midnight, so a late shift belongs to the day it began.

use std::sync::Arc;
use std::time::Duration;

use chrono::{Days, Local, NaiveDate, NaiveDateTime, NaiveTime};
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

/// Tells the laptop's local time. Tests replace it to set the time.
#[derive(Clone)]
pub struct Clock(Arc<dyn Fn() -> NaiveDateTime + Send + Sync>);

impl Clock {
    pub fn new(now: impl Fn() -> NaiveDateTime + Send + Sync + 'static) -> Self {
        Self(Arc::new(now))
    }

    pub fn now(&self) -> NaiveDateTime {
        (self.0)()
    }

    /// The current business day.
    pub fn today(&self) -> NaiveDate {
        business_day(self.now(), DEFAULT_START)
    }
}

impl Default for Clock {
    fn default() -> Self {
        Self::new(|| Local::now().naive_local())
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

    #[test]
    fn new_years_night_belongs_to_the_old_year() {
        assert_eq!(day_at("2027-01-01T02:00:00"), "2026-12-31");
    }
}
