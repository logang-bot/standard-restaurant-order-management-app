//! tickets spec: how a ticket fits the paper, line by line.

use backend::tickets::layout::{Line, layout};
use backend::tickets::paper::Paper;
use backend::tickets::{Dish, Number, Restaurant, Ticket};
use chrono::{Local, NaiveDateTime, Utc};

const BOTH: [Paper; 2] = [Paper::Mm80, Paper::Mm58];

/// The ticket of design §2, with everything a ticket can have.
const WHOLE_ON_58_MM: &str = "       PENSIÓN DOÑA ROSA
      Av. 6 de Agosto 1234
--------------------------------
        *** ANULADO ***
Motivo: El cliente se fue
--------------------------------
Talonario N° 12      20/12 00:30
Cliente: Carla
Para llevar
--------------------------------
 2  Hamburguesa clásica Bs 48,00
    con queso
 1  Coca-Cola            Bs 8,00
    sin hielo
--------------------------------
TOTAL                   Bs 56,00
Atendido por: Ana
--------------------------------
            Gracias";

const WHOLE_ON_80_MM: &str = "               PENSIÓN DOÑA ROSA
              Av. 6 de Agosto 1234
------------------------------------------------
                *** ANULADO ***
Motivo: El cliente se fue
------------------------------------------------
Talonario N° 12                      20/12 00:30
Cliente: Carla
Para llevar
------------------------------------------------
 2  Hamburguesa clásica con queso       Bs 48,00
 1  Coca-Cola                            Bs 8,00
    sin hielo
------------------------------------------------
TOTAL                                   Bs 56,00
Atendido por: Ana
------------------------------------------------
                    Gracias";

/// The same order without anything that a ticket can do without.
const PLAIN_ON_58_MM: &str = "Talonario N° 12      20/12 00:30
Cliente: Carla
--------------------------------
 2  Hamburguesa clásica Bs 48,00
    con queso
 1  Coca-Cola            Bs 8,00
    sin hielo
--------------------------------
TOTAL                   Bs 56,00
Atendido por: Ana";

/// 60 characters, and how they fit next to *Bs 120,00*.
const LONG_NAME: &str = "Pique macho familiar con doble carne, chorizo, huevo y papas";
const LONG_NAME_ON_58_MM: [&str; 4] =
    [" 1  Pique macho        Bs 120,00", "    familiar con doble", "    carne, chorizo,", "    huevo y papas"];

/// 80 characters, and how they fit below a dish.
const LONG_NOTE: &str = "sin cebollas, sin llajua, poco picante, con papas aparte y el huevo bien cocido.";
const LONG_NOTE_ON_58_MM: [&str; 4] =
    ["    sin cebollas, sin llajua,", "    poco picante, con papas", "    aparte y el huevo bien", "    cocido."];

/// 2 *Hamburguesa clásica con queso* and 1 *Coca-Cola*, cancelled and to take
/// away.
fn sample() -> Ticket {
    Ticket {
        restaurant: restaurant("PENSIÓN DOÑA ROSA", "Av. 6 de Agosto 1234", "Gracias"),
        void_reason: Some("El cliente se fue".into()),
        number: number(12),
        customer: "Carla".into(),
        takeaway: true,
        dishes: vec![dish(2, "Hamburguesa clásica con queso", 4800), with_note(dish(1, "Coca-Cola", 800), "sin hielo")],
        total_centavos: 5600,
        served_by: "Ana".into(),
    }
}

fn restaurant(name: &str, header: &str, footer: &str) -> Restaurant {
    let lines = |text: &str| text.lines().map(String::from).collect();
    Restaurant { name: (!name.is_empty()).then(|| name.into()), header: lines(header), footer: lines(footer) }
}

/// Registered at 00:30 on the 21st, in the business day of the 20th.
fn number(daily: i64) -> Number {
    let local: NaiveDateTime = "2026-12-21T00:30:00".parse().unwrap();
    let created_at = local.and_local_timezone(Local).unwrap().with_timezone(&Utc);
    Number { daily, business_day: "2026-12-20".parse().unwrap(), created_at }
}

fn dish(quantity: i64, name: &str, amount_centavos: i64) -> Dish {
    Dish { quantity, name: name.into(), amount_centavos, note: String::new() }
}

fn with_note(dish: Dish, note: &str) -> Dish {
    Dish { note: note.into(), ..dish }
}

fn texts(ticket: &Ticket, paper: Paper) -> Vec<String> {
    layout(ticket, paper).into_iter().map(|line| line.text).collect()
}

/// The lines of the only dish of a ticket.
fn lines_of(dish: Dish, paper: Paper) -> Vec<String> {
    let lines = texts(&Ticket { dishes: vec![dish], ..plain_ticket() }, paper);
    lines.split(|line| line.starts_with("---")).nth(1).unwrap().to_vec()
}

/// Without anything that a ticket can do without.
fn plain_ticket() -> Ticket {
    Ticket { restaurant: Restaurant::default(), void_reason: None, takeaway: false, ..sample() }
}

/// Every text and number at its limit.
fn longest() -> Ticket {
    Ticket {
        restaurant: restaurant(&"RESTAURANTE ".repeat(5), &"Avenida 6 de Agosto entre Belisario Salinas\n".repeat(5), "Gracias"),
        void_reason: Some("x".repeat(80)),
        number: number(9999),
        customer: "María Fernanda de los Ángeles Quispe Mam".into(),
        dishes: vec![with_note(dish(99, &"ñ".repeat(60), 989_999_901), &"y".repeat(80)); 50],
        total_centavos: 50 * 989_999_901,
        served_by: "W".repeat(40),
        ..sample()
    }
}

fn assert_fits(ticket: &Ticket) {
    for paper in BOTH {
        for line in texts(ticket, paper) {
            assert!(line.chars().count() <= paper.columns(), "{line:?} on {paper:?}");
            assert_eq!(line, line.trim_end(), "no spaces after the text");
        }
    }
}

#[test]
fn the_whole_ticket_line_by_line() {
    assert_eq!(texts(&sample(), Paper::Mm58).join("\n"), WHOLE_ON_58_MM);
    assert_eq!(texts(&sample(), Paper::Mm80).join("\n"), WHOLE_ON_80_MM);
}

#[test]
fn the_name_the_void_the_number_and_the_total_are_in_bold() {
    let bold: Vec<String> = layout(&sample(), Paper::Mm58).into_iter().filter(|line| line.bold).map(|line| line.text).collect();
    let trimmed: Vec<&str> = bold.iter().map(|text| text.split("  ").find(|part| !part.is_empty()).unwrap().trim()).collect();
    assert_eq!(trimmed, ["PENSIÓN DOÑA ROSA", "*** ANULADO ***", "Talonario N° 12", "TOTAL"]);
}

#[test]
fn what_is_missing_leaves_no_rule_and_no_blank_line() {
    assert_eq!(texts(&plain_ticket(), Paper::Mm58).join("\n"), PLAIN_ON_58_MM);
}

#[test]
fn only_a_header_or_only_a_name_is_a_heading_too() {
    let header = Ticket { restaurant: restaurant("", "Tel. 2 241 5566", ""), ..plain_ticket() };
    assert_eq!(texts(&header, Paper::Mm58)[..2], ["        Tel. 2 241 5566".to_owned(), "-".repeat(32)]);
    let name = Ticket { restaurant: restaurant("SABOR", "", ""), ..plain_ticket() };
    assert_eq!(texts(&name, Paper::Mm58)[..2], ["             SABOR".to_owned(), "-".repeat(32)]);
}

#[test]
fn an_empty_line_inside_the_header_stays() {
    let restaurant = restaurant("", "Uno\nDos\n\nCuatro\nCinco", "");
    let lines = layout(&Ticket { restaurant, ..plain_ticket() }, Paper::Mm58);
    let trimmed: Vec<&str> = lines[..6].iter().map(|line| line.text.trim()).collect();
    assert_eq!(trimmed[..5], ["Uno", "Dos", "", "Cuatro", "Cinco"]);
    assert_eq!(lines[2], Line { text: String::new(), bold: false });
}

#[test]
fn a_long_name_goes_on_below_itself_with_the_amount_on_its_first_line() {
    assert_eq!(LONG_NAME.chars().count(), 60);
    let long = dish(1, LONG_NAME, 12_000);
    assert_eq!(lines_of(long.clone(), Paper::Mm58), LONG_NAME_ON_58_MM);
    assert_fits(&Ticket { dishes: vec![long], ..sample() });
}

#[test]
fn no_letter_of_a_long_word_is_missing() {
    let word = "abcdefghijklmnñopqrstuvwxyzáéíóúüABCDEFG";
    assert_eq!(word.chars().count(), 40);
    let ticket = Ticket { customer: word.into(), ..plain_ticket() };
    let lines = texts(&ticket, Paper::Mm58);
    assert_eq!(lines[1..3].concat(), format!("Cliente: {word}"));
    assert_fits(&ticket);
}

#[test]
fn the_largest_amount_is_whole_and_leaves_room_for_the_name() {
    let lines = lines_of(dish(99, "Hamburguesa clásica", 989_999_901), Paper::Mm58);
    assert_eq!(lines, ["99  Hamburguesa  Bs 9.899.999,01", "    clásica"]);
}

#[test]
fn a_note_has_the_width_next_to_the_quantity() {
    assert_eq!(LONG_NOTE.chars().count(), 80);
    let lines = lines_of(with_note(dish(1, "Pique macho", 6000), LONG_NOTE), Paper::Mm58);
    assert_eq!(lines[1..], LONG_NOTE_ON_58_MM);
}

#[test]
fn everything_long_at_once_fits() {
    assert_fits(&longest());
    let amounts = texts(&longest(), Paper::Mm58).iter().filter(|line| line.ends_with("Bs 9.899.999,01")).count();
    assert_eq!(amounts, 50);
}
