//! PINs and recovery codes: checking their form, hashing them, and keeping
//! them out of logs and error messages.
//!
//! Hashing is slow on purpose. Call [`hash`] and [`matches`] on a blocking
//! thread, without holding the database lock.

use std::fmt;

use argon2::Argon2;
use argon2::password_hash::phc::PasswordHash;
use argon2::password_hash::{PasswordHasher, PasswordVerifier};
use serde::de::Error;
use serde::{Deserialize, Deserializer};

/// Exactly 4 digits. Text, because *0042* is a PIN and *42* isn't.
#[derive(Clone, PartialEq, Eq)]
pub struct Pin(String);

impl Pin {
    pub fn parse(text: &str) -> Option<Self> {
        let valid = text.len() == 4 && text.bytes().all(|b| b.is_ascii_digit());
        valid.then(|| Self(text.to_owned()))
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

/// Without the characters people confuse: 0 and O, 1, I and L, U and V.
const ALPHABET: &[u8] = b"23456789ABCDEFGHJKMNPQRSTWXYZ";
const CODE_LENGTH: usize = 12;
const GROUP: usize = 4;

/// A one-time code that resets a manager's PIN. Kept without dashes and in
/// upper case, however it was typed.
#[derive(Clone, PartialEq, Eq)]
pub struct RecoveryCode(String);

impl RecoveryCode {
    pub fn generate() -> Self {
        let mut code = String::with_capacity(CODE_LENGTH);
        // Bytes past the last whole repetition of the alphabet are skipped,
        // so every character is equally likely.
        let limit = 256 - 256 % ALPHABET.len();
        while code.len() < CODE_LENGTH {
            let mut bytes = [0u8; 32];
            getrandom::fill(&mut bytes).expect("the OS random number generator is unavailable");
            let usable = bytes.iter().map(|b| usize::from(*b)).filter(|b| *b < limit);
            code.extend(
                usable
                    .take(CODE_LENGTH - code.len())
                    .map(|b| char::from(ALPHABET[b % ALPHABET.len()])),
            );
        }
        Self(code)
    }

    /// Reads whatever was typed. A text that can't be a code just won't match.
    pub fn typed(text: &str) -> Self {
        Self(text.chars().filter(|c| c.is_alphanumeric()).collect::<String>().to_uppercase())
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }

    /// In groups, as it is shown: `K7QF-9XHM-2RTW`.
    pub fn grouped(&self) -> String {
        let chars: Vec<char> = self.0.chars().collect();
        chars.chunks(GROUP).map(String::from_iter).collect::<Vec<_>>().join("-")
    }
}

/// A salted Argon2id hash of a PIN or a code.
pub fn hash(secret: &str) -> String {
    Argon2::default()
        .hash_password(secret.as_bytes())
        .expect("hashing fails only without a random number generator or memory")
        .to_string()
}

/// Whether `hash` was made from `secret`. A damaged hash matches nothing.
pub fn matches(secret: &str, hash: &str) -> bool {
    PasswordHash::new(hash)
        .is_ok_and(|hash| Argon2::default().verify_password(secret.as_bytes(), &hash).is_ok())
}

impl fmt::Debug for Pin {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        f.write_str("Pin(***)")
    }
}

impl fmt::Debug for RecoveryCode {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        f.write_str("RecoveryCode(***)")
    }
}

/// The text of a JSON string. Serde's own message for a wrong type quotes the
/// value, which would put a PIN sent as a number in the log.
fn secret_text<'de, D: Deserializer<'de>>(input: D, expected: &str) -> Result<String, D::Error> {
    match serde_json::Value::deserialize(input)? {
        serde_json::Value::String(text) => Ok(text),
        _ => Err(D::Error::custom(expected)),
    }
}

impl<'de> Deserialize<'de> for Pin {
    fn deserialize<D: Deserializer<'de>>(input: D) -> Result<Self, D::Error> {
        const EXPECTED: &str = "a PIN must be a text of 4 digits";
        Self::parse(&secret_text(input, EXPECTED)?).ok_or_else(|| D::Error::custom(EXPECTED))
    }
}

impl<'de> Deserialize<'de> for RecoveryCode {
    fn deserialize<D: Deserializer<'de>>(input: D) -> Result<Self, D::Error> {
        Ok(Self::typed(&secret_text(input, "the recovery code must be a text")?))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_pin_is_exactly_four_digits() {
        assert_eq!(Pin::parse("0042").unwrap().as_str(), "0042");
        for wrong in ["", "42", "123", "12345", "12a4", " 123", "12 4", "١٢٣٤", "１２３４"] {
            assert!(Pin::parse(wrong).is_none(), "{wrong:?}");
        }
    }

    #[test]
    fn the_same_pin_gives_different_hashes_that_both_match() {
        let (a, b) = (hash("1234"), hash("1234"));
        assert_ne!(a, b);
        assert!(a.starts_with("$argon2id$"), "{a}");
        assert!(matches("1234", &a) && matches("1234", &b));
        assert!(!matches("1235", &a));
        assert!(!matches("1234", "not a hash"));
    }

    #[test]
    fn codes_are_random_and_easy_to_copy() {
        let mut seen = std::collections::HashSet::new();
        for _ in 0..1000 {
            let code = RecoveryCode::generate();
            assert_eq!(code.as_str().len(), CODE_LENGTH);
            assert!(!code.as_str().contains(['0', 'O', '1', 'I', 'L', 'U', 'V']), "{}", code.as_str());
            assert!(seen.insert(code.0));
        }
    }

    #[test]
    fn a_code_is_accepted_however_it_is_typed() {
        let code = RecoveryCode::typed("K7QF-9XHM-2RTW");
        assert_eq!(code.grouped(), "K7QF-9XHM-2RTW");
        for typed in ["k7qf-9xhm-2rtw", "K7QF9XHM2RTW", " k7qf 9xhm 2rtw "] {
            assert_eq!(RecoveryCode::typed(typed), code, "{typed:?}");
        }
    }

    #[test]
    fn secrets_never_reach_debug_output_or_error_messages() {
        let code = RecoveryCode::generate();
        assert!(!format!("{code:?}").contains(code.as_str()));
        assert!(!format!("{:?}", Pin::parse("8642")).contains("8642"));
        for json in ["8642", "\"86421\"", "[8642]", "{\"a\":8642}"] {
            let err = serde_json::from_str::<Pin>(json).unwrap_err().to_string();
            assert!(!err.contains("8642"), "{err}");
        }
        let err = serde_json::from_str::<RecoveryCode>("8642").unwrap_err().to_string();
        assert!(!err.contains("8642"), "{err}");
    }
}
