//! The widths of paper a ticket can have.

use serde::de::Error;
use serde::{Deserialize, Deserializer, Serialize, Serializer};

/// The rolls that receipt printers use, by their width in millimetres.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum Paper {
    #[default]
    Mm80,
    Mm58,
}

impl Paper {
    pub fn from_mm(mm: u32) -> Option<Self> {
        [Self::Mm80, Self::Mm58].into_iter().find(|paper| paper.mm() == mm)
    }

    pub fn mm(self) -> u32 {
        match self {
            Self::Mm80 => 80,
            Self::Mm58 => 58,
        }
    }

    /// Characters in a line: the usual ones of a 203 dpi printer with its
    /// standard font.
    pub fn columns(self) -> usize {
        match self {
            Self::Mm80 => 48,
            Self::Mm58 => 32,
        }
    }
}

impl Serialize for Paper {
    fn serialize<S: Serializer>(&self, output: S) -> Result<S::Ok, S::Error> {
        output.serialize_u32(self.mm())
    }
}

impl<'de> Deserialize<'de> for Paper {
    fn deserialize<D: Deserializer<'de>>(input: D) -> Result<Self, D::Error> {
        Self::from_mm(u32::deserialize(input)?).ok_or_else(|| D::Error::custom("the paper is 80 or 58 mm wide"))
    }
}
