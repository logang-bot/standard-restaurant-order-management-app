//! sales spec: the sheet *Pedidos* of an exported file, read back.

mod common;

use backend::orders::Status;
use common::sales::*;
use common::xlsx::*;

const DAY: &str = "2026-12-20";
const NOON: &str = "2026-12-20T12:00:00";
const HEADINGS: [&str; 8] = ["Día", "N°", "Hora", "Servicio", "Estado", "Total", "Atendido por", "Motivo"];
const TOTAL: usize = 5;
const REASON: usize = 7;

fn exported(shop: &Shop) -> ExcelFile {
    ExcelFile::of(&shop.contents(DAY, DAY))
}

/// The rows of the orders, without their headings.
fn rows(shop: &Shop) -> Vec<Vec<Cell>> {
    exported(shop).rows(ORDERS).split_off(1)
}

fn cancelled_because(reason: &str) -> Shop {
    let mut shop = Shop::open();
    let order = shop.sell(NOON, &[(API, 1)]);
    shop.cancel(&order, reason);
    shop
}

#[test]
fn it_is_the_second_sheet_with_its_headings_also_without_orders() {
    let file = exported(&Shop::open());
    assert_eq!(file.sheets(), [SUMMARY, ORDERS]);
    assert_eq!(file.rows(ORDERS), [HEADINGS.map(text)]);
}

#[test]
fn a_row_has_the_day_the_number_the_time_and_the_total_as_dates_and_numbers() {
    let mut shop = Shop::open();
    shop.take_away("2026-12-21T00:30:00", &[(SILPANCHO, 35)]);
    let identified = [day(DAY), number(1), time("00:30"), text("Para llevar"), text("Nuevo")];
    let row = [&identified[..], &[number(1225), text("Ana"), Cell::Empty]].concat();
    assert_eq!(rows(&shop), [row]);
}

#[test]
fn the_time_is_the_minute_that_the_app_shows() {
    let mut shop = Shop::open();
    shop.sell("2026-12-20T17:14:53.892", &[(API, 1)]);
    shop.sell("2026-12-20T23:59:59.999", &[(API, 1)]);
    let times: Vec<_> = rows(&shop).into_iter().map(|row| row[2].clone()).collect();
    assert_eq!(times, [time("17:14"), time("23:59")]);
}

#[test]
fn a_dine_in_order_and_each_status_have_their_words() {
    let mut shop = Shop::open();
    for (n, moves) in (1..).zip([&[][..], &[Status::Preparing], &[Status::Preparing, Status::Ready], &[Status::Preparing, Status::Ready, Status::Delivered]]) {
        let order = shop.sell(NOON, &[(API, n)]);
        moves.iter().for_each(|status| shop.move_to(&order, *status));
    }
    let words: Vec<_> = rows(&shop).into_iter().map(|row| row[3..5].to_vec()).collect();
    assert_eq!(words, ["Nuevo", "Preparando", "Listo", "Entregado"].map(|status| [text("Para aquí"), text(status)]));
}

#[test]
fn a_cancelled_order_says_why_and_has_an_empty_total() {
    let mut shop = Shop::open();
    let cancelled = shop.sell(NOON, &[(API, 6)]);
    shop.cancel(&cancelled, "El cliente se fue");
    let undone = shop.sell(NOON, &[(API, 2)]);
    shop.undo(&undone);
    let found: Vec<_> = rows(&shop).into_iter().map(|row| [row[4].clone(), row[TOTAL].clone(), row[REASON].clone()]).collect();
    let cancelled = |reason| [text("Anulado"), Cell::Empty, text(reason)];
    assert_eq!(found, [cancelled("El cliente se fue"), cancelled("Deshecho al registrar")]);
}

#[test]
fn centavos_are_decimals_that_add_up_to_the_total() {
    let mut shop = Shop::open();
    for centavos in [650, 1, 123_450, 1999] {
        shop.sell_for(NOON, centavos);
    }
    let cancelled = shop.sell_for(NOON, 999);
    shop.cancel(&cancelled, "Pedido repetido");
    let totals: Vec<_> = rows(&shop).into_iter().map(|row| row[TOTAL].clone()).collect();
    assert_eq!(totals, [number(6.5), number(0.01), number(1234.5), number(19.99), Cell::Empty]);
    let sum: f64 = totals.iter().map(|cell| if let Cell::Number(amount) = cell { *amount } else { 0.0 }).sum();
    assert_eq!((sum * 100.0).round() as i64, shop.day(DAY).totals.sold.total_centavos);
}

#[test]
fn what_looks_like_a_formula_or_a_number_is_a_text() {
    for reason in ["=1+1", "+591 700", "-5", "@SUM(A1)", "12", "https://a.bo", "'=1"] {
        let shop = cancelled_because(reason);
        assert_eq!(rows(&shop)[0][REASON], text(reason));
        assert!(!exported(&shop).part("xl/worksheets/sheet2.xml").contains("<f>"), "{reason}");
    }
}

#[test]
fn accents_emojis_and_signs_stay_as_they_were_written() {
    for reason in ["Se cayó el ñandú 🍲", "Tom & Jerry <b>\"dijo\"</b>", "¿Quién?"] {
        assert_eq!(rows(&cancelled_because(reason))[0][REASON], text(reason));
    }
}

#[test]
fn amounts_days_and_times_say_how_they_are_shown() {
    let mut shop = Shop::open();
    shop.sell(NOON, &[(API, 1)]);
    let file = exported(&shop);
    let formats = ["A2", "C2", "F2"].map(|cell| file.format_of(2, cell));
    assert_eq!(formats, ["dd/mm/yyyy", "hh:mm", "\"Bs\" #,##0.00"]);
}

#[test]
fn the_headings_stay_in_view_and_filter_every_row() {
    let mut shop = Shop::open();
    for n in 1..=3 {
        shop.sell(NOON, &[(API, n)]);
    }
    let sheet = exported(&shop).part("xl/worksheets/sheet2.xml");
    assert!(sheet.contains(r#"<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>"#), "{sheet}");
    assert!(sheet.contains(r#"<autoFilter ref="A1:H4"/>"#), "{sheet}");
}

#[test]
fn no_part_of_the_file_has_a_customer() {
    let mut shop = Shop::open();
    let order = shop.sell(NOON, &[(SILPANCHO, 1)]);
    shop.cancel(&order, "Se fue");
    let order = shop.sell(NOON, &[(SILPANCHO, 1)]);
    let parts = exported(&shop).parts();
    assert!(parts.iter().any(|(_, text)| text.contains("Se fue")), "the texts were read");
    for (name, text) in parts {
        assert!(!text.contains("Cliente"), "{} is in {name}", order.customer_name);
    }
}

#[test]
fn the_same_contents_are_the_same_bytes() {
    let mut shop = Shop::open();
    shop.sell(NOON, &[(API, 1)]);
    let made = || exported(&shop).part("docProps/core.xml");
    assert_eq!(made(), made());
    let created = shop.contents(DAY, DAY).made_at.format("%Y-%m-%dT%H:%M:%SZ").to_string();
    assert!(made().contains(&created), "{}", made());
}
