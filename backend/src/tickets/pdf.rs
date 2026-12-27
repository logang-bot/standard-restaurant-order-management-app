//! A ticket as a PDF of the size of the paper.
//!
//! It uses two of the fonts that every PDF reader brings, so nothing is
//! embedded, and isn't compressed: it is a few KB.

use pdf_writer::{Content, Finish, Name, Pdf, Rect, Ref, Str};

use super::Document;
use super::format::windows_1252;
use super::layout::Line;

/// Points in a millimetre.
const MM: f32 = 72.0 / 25.4;
const CHARACTER_WIDTH: f32 = 1.5 * MM;
const LINE_HEIGHT: f32 = 3.75 * MM;
/// Above the first line and below the last one.
const MARGIN: f32 = 4.0 * MM;
/// From the top of a line to where its letters stand.
const BASELINE: f32 = 2.75 * MM;
/// Every character of Courier is 0.6 of its size wide.
const FONT_SIZE: f32 = CHARACTER_WIDTH / 0.6;

const PLAIN: Name = Name(b"F1");
const BOLD: Name = Name(b"F2");

const CATALOG: Ref = Ref::new(1);
const PAGES: Ref = Ref::new(2);
const PAGE: Ref = Ref::new(3);
const TEXT: Ref = Ref::new(4);
const PLAIN_FONT: Ref = Ref::new(5);
const BOLD_FONT: Ref = Ref::new(6);

/// One page, as wide as the paper and as long as the ticket.
pub fn render(document: &Document) -> Vec<u8> {
    let width = document.paper_mm.mm() as f32 * MM;
    let height = document.lines.len() as f32 * LINE_HEIGHT + 2.0 * MARGIN;
    let mut pdf = Pdf::new();
    pdf.catalog(CATALOG).pages(PAGES);
    pdf.pages(PAGES).kids([PAGE]).count(1);
    add_page(&mut pdf, Rect::new(0.0, 0.0, width, height));
    add_font(&mut pdf, PLAIN_FONT, b"Courier");
    add_font(&mut pdf, BOLD_FONT, b"Courier-Bold");
    let left = (width - document.columns as f32 * CHARACTER_WIDTH) / 2.0;
    pdf.stream(TEXT, &text(&document.lines, (left, height - MARGIN - BASELINE)));
    pdf.finish()
}

fn add_page(pdf: &mut Pdf, size: Rect) {
    let mut page = pdf.page(PAGE);
    page.media_box(size).parent(PAGES).contents(TEXT);
    page.resources().fonts().pair(PLAIN, PLAIN_FONT).pair(BOLD, BOLD_FONT);
    page.finish();
}

fn add_font(pdf: &mut Pdf, id: Ref, name: &[u8]) {
    pdf.type1_font(id).base_font(Name(name)).encoding_predefined(Name(b"WinAnsiEncoding"));
}

/// The lines from top to bottom, the first one at `start`.
fn text(lines: &[Line], start: (f32, f32)) -> Vec<u8> {
    let mut content = Content::new();
    content.begin_text().set_leading(LINE_HEIGHT).next_line(start.0, start.1);
    for line in lines {
        content.set_font(if line.bold { BOLD } else { PLAIN }, FONT_SIZE);
        content.show(Str(&encoded(&line.text))).next_line_using_leading();
    }
    content.end_text();
    content.finish().into_vec()
}

fn encoded(text: &str) -> Vec<u8> {
    text.chars().filter_map(windows_1252).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::tickets::paper::Paper;

    fn document(paper_mm: Paper, lines: Vec<Line>) -> Document {
        Document { paper_mm, columns: paper_mm.columns(), lines }
    }

    fn line(text: &str, bold: bool) -> Line {
        Line { text: text.into(), bold }
    }

    /// The file with each byte as a character, to look for its commands.
    fn source(pdf: &[u8]) -> String {
        pdf.iter().map(|&byte| char::from(byte)).collect()
    }

    /// The text of the file, line by line, read back from its commands.
    fn read(pdf: &[u8]) -> Vec<Line> {
        let mut bold = false;
        let mut lines = Vec::new();
        for command in source(pdf).lines() {
            if command.ends_with(" Tf") {
                bold = command.starts_with("/F2");
            } else if let Some(string) = command.strip_suffix(" Tj") {
                lines.push(Line { text: decoded(string), bold });
            }
        }
        lines
    }

    fn decoded(string: &str) -> String {
        let inside = &string[1..string.len() - 1];
        if string.starts_with('(') {
            return inside.replace("\\(", "(").replace("\\)", ")").replace("\\\\", "\\");
        }
        let bytes = (0..inside.len()).step_by(2).map(|i| u8::from_str_radix(&inside[i..i + 2], 16).unwrap());
        bytes.map(character).collect()
    }

    fn character(byte: u8) -> char {
        ('\0'..='\u{ffff}').find(|&c| windows_1252(c) == Some(byte)).unwrap()
    }

    #[test]
    fn the_text_and_the_bold_are_those_of_the_ticket() {
        let lines = vec![
            line("       PENSIÓN DOÑA ROSA", true),
            line("Tel. (2) 241 5566", false),
            line("solo ) y \\ y ( también", false),
            line("a ) b \\ c (", false),
            line("", false),
            line("¡Ñoquis «con» ají! € “2” – ?", false),
            line("TOTAL                   Bs 56,00", true),
        ];
        assert_eq!(read(&render(&document(Paper::Mm58, lines.clone()))), lines);
    }

    #[test]
    fn the_page_is_as_wide_as_the_paper_and_as_long_as_the_ticket() {
        for (paper, count, size) in [(Paper::Mm80, 1, (80.0, 11.75)), (Paper::Mm58, 20, (58.0, 83.0))] {
            let pdf = source(&render(&document(paper, vec![line("x", false); count])));
            let numbers = pdf.split("/MediaBox [").nth(1).unwrap().split(']').next().unwrap();
            let numbers: Vec<f32> = numbers.split_whitespace().map(|n| n.parse().unwrap()).collect();
            assert_eq!(numbers[..2], [0.0, 0.0]);
            assert!((numbers[2] / MM - size.0).abs() < 0.01, "{numbers:?}");
            assert!((numbers[3] / MM - size.1).abs() < 0.01, "{numbers:?}");
        }
    }

    #[test]
    fn fifty_dishes_with_their_notes_are_one_page() {
        let dish = |i| [line(&format!("{i:>2}  Salteña"), false), line(&format!("    sin ají {i}"), false)];
        let lines: Vec<Line> = (1..=50).flat_map(dish).collect();
        let pdf = render(&document(Paper::Mm58, lines.clone()));
        assert_eq!(read(&pdf), lines);
        assert_eq!(source(&pdf).matches("/Type /Page\n").count(), 1);
        assert!(source(&pdf).contains("/Count 1"));
    }

    #[test]
    fn it_uses_only_fonts_that_every_reader_has() {
        let pdf = source(&render(&document(Paper::Mm80, vec![line("x", true)])));
        assert!(pdf.contains("/BaseFont /Courier\n") && pdf.contains("/BaseFont /Courier-Bold\n"));
        assert_eq!(pdf.matches("/Encoding /WinAnsiEncoding").count(), 2);
        assert!(!pdf.contains("/FontFile"));
    }
}
