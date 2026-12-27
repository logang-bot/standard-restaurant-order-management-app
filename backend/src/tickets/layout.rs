//! A ticket as the lines that every output paints: the window, the PDF, and
//! later the printer.

use serde::Serialize;

use super::format::{day_and_time, money};
use super::paper::Paper;
use super::wrap::wrap;
use super::{Dish, Ticket, labels};

/// Between a quantity and the name of its dish.
const GAP: &str = "  ";

/// Never longer than the paper has columns.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Line {
    pub text: String,
    pub bold: bool,
}

/// The sections of a ticket, with a rule between those that say something.
pub fn layout(ticket: &Ticket, paper: Paper) -> Vec<Line> {
    let page = Page { columns: paper.columns() };
    let sections = [
        page.heading(ticket),
        page.void(ticket),
        page.order(ticket),
        page.dishes(ticket),
        page.total(ticket),
        page.centred(&ticket.restaurant.footer),
    ];
    let written: Vec<_> = sections.into_iter().filter(|section| !section.is_empty()).collect();
    written.join(plain(vec!["-".repeat(page.columns)]).as_slice())
}

/// A text, what goes before it, and what goes at the right edge.
struct Row<'a> {
    start: &'a str,
    text: &'a str,
    end: &'a str,
}

struct Page {
    columns: usize,
}

impl Page {
    fn heading(&self, ticket: &Ticket) -> Vec<Line> {
        let name = bold(ticket.restaurant.name.iter().flat_map(|name| self.centre(name)).collect());
        [name, self.centred(&ticket.restaurant.header)].concat()
    }

    fn void(&self, ticket: &Ticket) -> Vec<Line> {
        let Some(reason) = &ticket.void_reason else {
            return Vec::new();
        };
        let reason = wrap(&format!("{} {reason}", labels::REASON), self.columns);
        [bold(self.centre(labels::VOID)), plain(reason)].concat()
    }

    fn order(&self, ticket: &Ticket) -> Vec<Line> {
        let number = format!("{} {}", labels::NUMBER, ticket.number.daily);
        let moment = day_and_time(ticket.number.business_day, ticket.number.created_at);
        let customer = wrap(&format!("{} {}", labels::CUSTOMER, ticket.customer), self.columns);
        let service = ticket.takeaway.then(|| labels::TAKEAWAY.to_owned());
        [
            bold(self.row(Row { start: "", text: &number, end: &moment })),
            plain(customer),
            plain(service.into_iter().collect()),
        ]
        .concat()
    }

    fn dishes(&self, ticket: &Ticket) -> Vec<Line> {
        plain(ticket.dishes.iter().flat_map(|dish| self.dish(dish)).collect())
    }

    fn dish(&self, dish: &Dish) -> Vec<String> {
        let start = format!("{:>2}{GAP}", dish.quantity);
        let mut lines = self.row(Row { start: &start, text: &dish.name, end: &money(dish.amount_centavos) });
        if !dish.note.is_empty() {
            let note = wrap(&dish.note, self.columns - start.len());
            lines.extend(note.iter().map(|line| indented(line, start.len())));
        }
        lines
    }

    fn total(&self, ticket: &Ticket) -> Vec<Line> {
        let total = money(ticket.total_centavos);
        let served_by = wrap(&format!("{} {}", labels::SERVED_BY, ticket.served_by), self.columns);
        [bold(self.row(Row { start: "", text: labels::TOTAL, end: &total })), plain(served_by)].concat()
    }

    /// The text wraps in its own column, so nothing goes below what is at the
    /// right edge.
    fn row(&self, Row { start, text, end }: Row) -> Vec<String> {
        let indent = start.chars().count();
        let width = self.columns.saturating_sub(indent + 1 + end.chars().count()).max(1);
        let mut lines = wrap(text, width);
        let first = format!("{start}{:width$} {end}", lines.remove(0));
        let rest = lines.iter().map(|line| indented(line, indent));
        std::iter::once(first).chain(rest).collect()
    }

    fn centred(&self, texts: &[String]) -> Vec<Line> {
        plain(texts.iter().flat_map(|text| self.centre(text)).collect())
    }

    fn centre(&self, text: &str) -> Vec<String> {
        let lines = wrap(text.trim(), self.columns);
        lines.iter().map(|line| indented(line, (self.columns - line.chars().count()) / 2)).collect()
    }
}

fn indented(line: &str, columns: usize) -> String {
    if line.is_empty() { String::new() } else { format!("{:columns$}{line}", "") }
}

fn plain(texts: Vec<String>) -> Vec<Line> {
    texts.into_iter().map(|text| Line { text, bold: false }).collect()
}

fn bold(texts: Vec<String>) -> Vec<Line> {
    texts.into_iter().map(|text| Line { text, bold: true }).collect()
}
