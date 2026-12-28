//! Comparing names the way people do, and the limits of what is typed.

use unicode_normalization::UnicodeNormalization;
use unicode_normalization::char::is_combining_mark;

/// 16 random bytes.
const KEY_LENGTH: usize = 32;

/// A form of `name` that is equal for names that count as the same: without
/// case, accents, or repeated or surrounding spaces. *ñ* counts as *n*.
///
/// SQLite's own `lower` and `NOCASE` only handle ASCII.
pub fn name_key(name: &str) -> String {
    let plain: String = name.nfd().filter(|c| !is_combining_mark(*c)).collect();
    plain.to_lowercase().split_whitespace().collect::<Vec<_>>().join(" ")
}

/// The text without surrounding spaces, or what is wrong if it is too long.
pub(crate) fn valid_text(field: &str, text: &str, max: usize) -> Result<String, String> {
    let text = text.trim();
    if text.chars().count() > max {
        return Err(format!("{field} must have at most {max} characters"));
    }
    Ok(text.to_owned())
}

/// The key that a window makes for something new, so sending it twice saves it
/// once.
pub(crate) fn valid_key(key: String) -> Result<String, String> {
    if key.len() == KEY_LENGTH && key.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        Ok(key)
    } else {
        Err(format!("idempotencyKey must have {KEY_LENGTH} hexadecimal digits"))
    }
}

#[cfg(test)]
mod tests {
    use super::name_key;

    #[test]
    fn ignores_case_and_accents() {
        assert_eq!(name_key("Salteñas"), name_key("SALTENAS"));
        assert_eq!(name_key("Café"), name_key("cafe"));
        assert_eq!(name_key("SÁNDWICHES"), "sandwiches");
    }

    #[test]
    fn ignores_surrounding_and_repeated_spaces() {
        assert_eq!(name_key("  Sopa   de\u{a0}maní "), name_key("Sopa de maní"));
    }

    #[test]
    fn composed_and_decomposed_accents_are_equal() {
        assert_eq!(name_key("Caf\u{e9}"), name_key("Cafe\u{301}"));
    }

    #[test]
    fn different_names_stay_different() {
        assert_ne!(name_key("Flan"), name_key("Flan casero"));
        assert_ne!(name_key("Té"), name_key("Tés"));
    }
}
