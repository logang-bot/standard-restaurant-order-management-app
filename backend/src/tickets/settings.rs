//! What a manager sets about the tickets.

use rusqlite::Connection;
use serde::de::Error;
use serde::{Deserialize, Deserializer, Serialize};

use super::paper::Paper;
use crate::settings::{get, set};

const MAX_CHARACTERS: usize = 200;
const MAX_LINES: usize = 5;

const HEADER: &str = "ticket.header";
const FOOTER: &str = "ticket.footer";
const PAPER_MM: &str = "ticket.paper_mm";

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TicketSettings {
    /// Below the restaurant's name.
    pub header: TicketText,
    /// At the end.
    pub footer: TicketText,
    pub paper_mm: Paper,
}

/// Up to 5 lines and 200 characters, without spaces around it or at the end of
/// a line. Empty when there is nothing to print.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct TicketText(String);

impl TicketText {
    pub fn parse(text: &str) -> Option<Self> {
        let lines: Vec<&str> = text.trim().lines().map(str::trim_end).collect();
        let text = lines.join("\n");
        (lines.len() <= MAX_LINES && text.chars().count() <= MAX_CHARACTERS).then_some(Self(text))
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl<'de> Deserialize<'de> for TicketText {
    fn deserialize<D: Deserializer<'de>>(input: D) -> Result<Self, D::Error> {
        Self::parse(&String::deserialize(input)?).ok_or_else(|| {
            D::Error::custom(format!("a ticket text has up to {MAX_LINES} lines and {MAX_CHARACTERS} characters"))
        })
    }
}

/// A value that can't be read counts as not saved.
pub fn load(conn: &Connection) -> rusqlite::Result<TicketSettings> {
    let text = |key| Ok::<_, rusqlite::Error>(get(conn, key)?.and_then(|text| TicketText::parse(&text)));
    let paper = get(conn, PAPER_MM)?.and_then(|mm| Paper::from_mm(mm.parse().ok()?));
    Ok(TicketSettings {
        header: text(HEADER)?.unwrap_or_default(),
        footer: text(FOOTER)?.unwrap_or_default(),
        paper_mm: paper.unwrap_or_default(),
    })
}

pub fn save(conn: &Connection, settings: &TicketSettings) -> rusqlite::Result<()> {
    set(conn, HEADER, settings.header.as_str())?;
    set(conn, FOOTER, settings.footer.as_str())?;
    set(conn, PAPER_MM, &settings.paper_mm.mm().to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::{MIGRATIONS, open_and_migrate};

    fn text(text: &str) -> TicketText {
        TicketText::parse(text).unwrap()
    }

    fn saved(text: &str) -> Option<String> {
        TicketText::parse(text).map(|text| text.as_str().to_owned())
    }

    #[test]
    fn has_up_to_200_characters_and_5_lines() {
        assert!(saved(&"ñ".repeat(200)).is_some());
        assert!(saved(&"ñ".repeat(201)).is_none());
        assert_eq!(saved("1\n2\n3\n4\n5").as_deref(), Some("1\n2\n3\n4\n5"));
        assert!(saved("1\n2\n3\n4\n5\n6").is_none());
        assert!(saved(&format!("{}\n{}", "a".repeat(100), "b".repeat(100))).is_none(), "a line end counts");
    }

    #[test]
    fn the_limits_are_for_what_is_saved() {
        assert!(saved(&format!("  {}  \n", "a".repeat(200))).is_some());
        assert_eq!(saved("\n\n1\n2\n3\n4\n5\n\n").as_deref(), Some("1\n2\n3\n4\n5"));
    }

    #[test]
    fn has_no_spaces_around_it_or_at_the_end_of_a_line() {
        assert_eq!(saved("  Av. Arce \t\r\n\r\n  Tel. 2\u{a0} \n ").as_deref(), Some("Av. Arce\n\n  Tel. 2"));
        assert_eq!(saved(" \r\n ").as_deref(), Some(""));
    }

    #[test]
    fn the_texts_are_empty_and_the_paper_is_80_mm_until_they_are_saved() {
        let folder = tempfile::tempdir().unwrap();
        let conn = open_and_migrate(folder.path(), MIGRATIONS).unwrap();
        let nothing = TicketSettings { header: text(""), footer: text(""), paper_mm: Paper::Mm80 };
        assert_eq!(load(&conn).unwrap(), nothing);
        let chosen = TicketSettings { header: text("Uno\n\nDos"), footer: text("Gracias"), paper_mm: Paper::Mm58 };
        save(&conn, &chosen).unwrap();
        assert_eq!(load(&conn).unwrap(), chosen);
        save(&conn, &nothing).unwrap();
        assert_eq!(load(&conn).unwrap(), nothing, "emptied again");
    }

    #[test]
    fn a_value_that_can_not_be_read_counts_as_not_saved() {
        let folder = tempfile::tempdir().unwrap();
        let conn = open_and_migrate(folder.path(), MIGRATIONS).unwrap();
        for (key, value) in [(HEADER, "x".repeat(201)), (FOOTER, "a\n\n\n\n\nb".into()), (PAPER_MM, "76".into())] {
            set(&conn, key, &value).unwrap();
        }
        assert_eq!(load(&conn).unwrap(), TicketSettings::default());
    }
}
