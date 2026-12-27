//! How a ticket writes amounts, dates and texts.

use chrono::{DateTime, Local, NaiveDate, Utc};
use unicode_normalization::UnicodeNormalization;
use unicode_normalization::char::is_combining_mark;

use super::labels::CURRENCY;

/// What a character that can't be printed is shown as.
const UNKNOWN: char = '?';

/// The characters of Windows-1252 from 0x80 to 0x9F, the only ones that don't
/// have their Unicode number. Five of the places are empty.
const FROM_0X80: [Option<char>; 32] = [
    Some('€'), None, Some('‚'), Some('ƒ'), Some('„'), Some('…'), Some('†'), Some('‡'),
    Some('ˆ'), Some('‰'), Some('Š'), Some('‹'), Some('Œ'), None, Some('Ž'), None,
    None, Some('‘'), Some('’'), Some('“'), Some('”'), Some('•'), Some('–'), Some('—'),
    Some('˜'), Some('™'), Some('š'), Some('›'), Some('œ'), None, Some('ž'), Some('Ÿ'),
];

/// An amount of integer centavos, as `src/lib/money.ts` writes it but with a
/// normal space: `Bs 1.234,50`.
pub fn money(centavos: i64) -> String {
    let sign = if centavos < 0 { "-" } else { "" };
    let bolivianos = with_thousands(centavos.unsigned_abs() / 100);
    format!("{sign}{CURRENCY} {bolivianos},{:02}", centavos.unsigned_abs() % 100)
}

/// `1.234.567`
fn with_thousands(number: u64) -> String {
    let digits = number.to_string();
    let mut grouped = String::new();
    for (i, digit) in digits.chars().enumerate() {
        if i > 0 && (digits.len() - i).is_multiple_of(3) {
            grouped.push('.');
        }
        grouped.push(digit);
    }
    grouped
}

/// `20/12 00:30`: the business day of an order, and its time on this laptop.
pub fn day_and_time(day: NaiveDate, at: DateTime<Utc>) -> String {
    format!("{} {}", day.format("%d/%m"), at.with_timezone(&Local).format("%H:%M"))
}

/// `text` with only what a receipt printer for western languages has. Several
/// unknown characters in a row become one mark: an emoji can be that many.
pub fn printable(text: &str) -> String {
    let mut result = String::new();
    let mut in_unknown = false;
    for found in text.nfc().flat_map(without_foreign_accent) {
        if found.is_some() || !in_unknown {
            result.push(found.unwrap_or(UNKNOWN));
        }
        in_unknown = found.is_none();
    }
    result
}

/// What `c` is printed as, `None` if it can't be. Nothing at all for an accent
/// that is left over.
fn without_foreign_accent(c: char) -> Vec<Option<char>> {
    if c.is_whitespace() {
        return vec![Some(' ')];
    }
    if windows_1252(c).is_some() {
        return vec![Some(c)];
    }
    let plain = std::iter::once(c).nfd().filter(|c| !is_combining_mark(*c));
    plain.map(|c| windows_1252(c).map(|_| c)).collect()
}

/// The byte of a character in Windows-1252, if it is one that can be seen.
pub fn windows_1252(c: char) -> Option<u8> {
    match c {
        ' '..='~' | '¡'..='ÿ' if c != '\u{ad}' => u8::try_from(u32::from(c)).ok(),
        _ => FROM_0X80.iter().position(|other| *other == Some(c)).map(|i| 0x80 + i as u8),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::NaiveDateTime;

    /// The cases of `src/lib/money.test.ts`.
    const AMOUNTS: [(i64, &str); 7] = [
        (123_450, "Bs 1.234,50"),
        (0, "Bs 0,00"),
        (5, "Bs 0,05"),
        (100, "Bs 1,00"),
        (99_999, "Bs 999,99"),
        (123_456_789, "Bs 1.234.567,89"),
        (-500, "-Bs 5,00"),
    ];

    #[test]
    fn amounts_are_written_as_on_screen() {
        for (centavos, expected) in AMOUNTS {
            assert_eq!(money(centavos), expected);
        }
    }

    #[test]
    fn the_date_is_the_business_day_and_the_time_is_the_laptops() {
        for (day, local, expected) in [
            ("2026-12-20", "2026-12-21T00:30:00", "20/12 00:30"),
            ("2026-12-20", "2026-12-21T03:59:59", "20/12 03:59"),
            ("2026-12-21", "2026-12-21T04:00:00", "21/12 04:00"),
            ("2027-01-05", "2027-01-05T13:07:00", "05/01 13:07"),
        ] {
            let local: NaiveDateTime = local.parse().unwrap();
            let at = local.and_local_timezone(Local).unwrap().with_timezone(&Utc);
            assert_eq!(day_and_time(day.parse().unwrap(), at), expected);
        }
    }

    #[test]
    fn every_letter_and_sign_of_spanish_stays() {
        for text in ["¡Ñoquis con ají, güisqui y café!", "ÁÉÍÓÚÜÑ áéíóúüñ ¿? ¡! ªº N°", "€ «dos» “tres” ‘cuatro’ – — …"] {
            assert_eq!(printable(text), text);
        }
    }

    #[test]
    fn an_accent_in_two_characters_becomes_one() {
        assert_eq!(printable("Cafe\u{301} con n\u{303}"), "Café con ñ");
    }

    #[test]
    fn a_letter_loses_an_accent_the_printer_does_not_have() {
        assert_eq!(printable("Dvořák Gdańsk q\u{303}"), "Dvorák Gdansk q");
        assert_eq!(printable("Michał"), "Micha?", "its stroke is not an accent");
    }

    #[test]
    fn whatever_else_is_one_mark() {
        for (text, expected) in [
            ("Carla 🍔", "Carla ?"),
            ("👨‍👩‍👧 Rojas", "? Rojas"),
            ("❤️", "?"),
            ("🇧🇴🍔", "?"),
            ("🍔 y 🍟", "? y ?"),
            ("a\u{0}b\u{ad}c\u{81}d", "a?b?c?d"),
        ] {
            assert_eq!(printable(text), expected);
        }
    }

    #[test]
    fn every_space_is_a_normal_one() {
        assert_eq!(printable("Ana\u{a0}María\tRojas\nQuispe"), "Ana María Rojas Quispe");
    }

    #[test]
    fn each_byte_belongs_to_one_character() {
        for (c, byte) in [('A', 0x41), ('€', 0x80), ('Ÿ', 0x9f), ('¡', 0xa1), ('ñ', 0xf1), ('ÿ', 0xff)] {
            assert_eq!(windows_1252(c), Some(byte), "{c}");
        }
        for c in ['\u{81}', '\u{7f}', '\n', 'ł', '🍔'] {
            assert_eq!(windows_1252(c), None, "{c:?}");
        }
    }
}
