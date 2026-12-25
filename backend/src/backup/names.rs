//! Backup file names: `<prefix>YYYY-MM-DD_HHMMSS[-N].db`, in local time.

use chrono::NaiveDateTime;

/// Prefix of the installed app's backups.
pub const RELEASE_PREFIX: &str = "pedidos-";
/// Prefix of development builds' backups, so the two never mix in a shared
/// folder: a release name needs a digit right after `pedidos-`.
pub const DEV_PREFIX: &str = "pedidos-dev-";
/// Added to a file's name until it is completely written.
pub const PARTIAL_SUFFIX: &str = ".partial";

const TIME_FORMAT: &str = "%Y-%m-%d_%H%M%S";
/// Length of a formatted time, e.g. `2026-12-25_143005`.
const TIME_LEN: usize = 17;

/// The name for a backup taken at `local`; `copy` counts from 1 and adds
/// `-2`, `-3`… for names already in use.
pub fn build(prefix: &str, local: NaiveDateTime, copy: u32) -> String {
    let time = local.format(TIME_FORMAT);
    if copy <= 1 {
        format!("{prefix}{time}.db")
    } else {
        format!("{prefix}{time}-{copy}.db")
    }
}

/// The local time in a backup's name, or `None` if it isn't one of the
/// backups with this prefix.
pub fn parse(prefix: &str, name: &str) -> Option<NaiveDateTime> {
    let rest = name.strip_prefix(prefix)?.strip_suffix(".db")?;
    let (time, suffix) = rest.split_at_checked(TIME_LEN)?;
    if !suffix.is_empty() {
        let copy = suffix.strip_prefix('-')?;
        if copy.is_empty() || !copy.bytes().all(|b| b.is_ascii_digit()) {
            return None;
        }
    }
    let parsed = NaiveDateTime::parse_from_str(time, TIME_FORMAT).ok()?;
    // chrono also accepts unpadded numbers; the name must match exactly.
    (parsed.format(TIME_FORMAT).to_string() == time).then_some(parsed)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn local(text: &str) -> NaiveDateTime {
        NaiveDateTime::parse_from_str(text, "%Y-%m-%d %H:%M:%S").unwrap()
    }

    #[test]
    fn name_for_a_fixed_local_time() {
        let time = local("2026-12-25 14:30:05");
        assert_eq!(build(RELEASE_PREFIX, time, 1), "pedidos-2026-12-25_143005.db");
        assert_eq!(build(RELEASE_PREFIX, time, 2), "pedidos-2026-12-25_143005-2.db");
        assert_eq!(build(DEV_PREFIX, time, 1), "pedidos-dev-2026-12-25_143005.db");
    }

    #[test]
    fn built_names_parse_back() {
        let time = local("2026-01-02 03:04:05");
        for prefix in [RELEASE_PREFIX, DEV_PREFIX] {
            for copy in [1, 2, 13] {
                assert_eq!(parse(prefix, &build(prefix, time, copy)), Some(time));
            }
        }
    }

    #[test]
    fn other_names_are_not_backups() {
        for name in [
            "fotos.zip",
            "pedidos-copia.db",
            "pedidos.db",
            "pedidos-2026-12-25_143005 (1).db",
            "pedidos-2026-12-25_143005.db.partial",
            "pedidos-2026-12-25_143005-.db",
            "pedidos-2026-12-25_143005-x.db",
            "pedidos-2026-12-25_143005",
            "pedidos-2026-12-25_14300.db",
            "pedidos-2026-1-25_1430050.db",
            "pedidos-2026-13-45_143005.db",
            "pedidos-2026-12-2é_143005.db",
            "../pedidos-2026-12-25_143005.db",
            "x-pedidos-2026-12-25_143005.db",
            "",
        ] {
            assert_eq!(parse(RELEASE_PREFIX, name), None, "{name}");
        }
    }

    #[test]
    fn release_and_development_names_never_match_each_other() {
        assert_eq!(parse(RELEASE_PREFIX, "pedidos-dev-2026-12-25_143005.db"), None);
        assert_eq!(parse(DEV_PREFIX, "pedidos-2026-12-25_143005.db"), None);
    }
}
