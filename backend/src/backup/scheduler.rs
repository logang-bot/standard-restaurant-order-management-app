//! The daily backup while the app runs.

use chrono::{DateTime, Duration, Utc};

use super::Backups;

/// Checks for a due backup after `first`, then every `interval`, for the
/// life of the app.
pub async fn run(backups: Backups, first: std::time::Duration, interval: std::time::Duration) {
    tokio::time::sleep(first).await;
    loop {
        backups.scheduled_check().await;
        tokio::time::sleep(interval).await;
    }
}

/// Whether a backup is due: none has ever succeeded, or the last one is 24
/// hours old or more. A last success in the future means the clock was set
/// back, so its age is unknown and a backup is due too.
pub fn is_due(last_success: Option<DateTime<Utc>>, now: DateTime<Utc>) -> bool {
    last_success.is_none_or(|at| at > now || now - at >= Duration::hours(24))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn due_after_24_hours_or_without_any_success() {
        let now: DateTime<Utc> = "2026-12-25T18:00:00Z".parse().unwrap();
        assert!(is_due(None, now));
        assert!(is_due(Some(now - Duration::hours(24)), now));
        assert!(is_due(Some(now - Duration::hours(30)), now));
        assert!(!is_due(Some(now - Duration::hours(23)), now));
        assert!(!is_due(Some(now), now));
    }

    #[test]
    fn due_when_the_clock_was_set_back() {
        let now: DateTime<Utc> = "2026-12-25T18:00:00Z".parse().unwrap();
        assert!(is_due(Some(now + Duration::days(300)), now));
    }
}
