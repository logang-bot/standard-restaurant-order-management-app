//! sales spec: what *Resumen* says of the cancelled orders.

mod common;

use common::sales::*;
use common::summary::*;
use common::xlsx::*;

const DAY: &str = "2026-12-20";
const NOON: &str = "2026-12-20T12:00:00";

fn cancel_because(shop: &mut Shop, reasons: &[&str]) {
    for reason in reasons {
        let order = shop.sell(NOON, &[(API, 1)]);
        shop.cancel(&order, reason);
    }
}

fn reason(name: &str, orders: i32) -> Vec<Cell> {
    vec![text(name), Cell::Empty, number(orders), Cell::Empty]
}

#[test]
fn the_reasons_have_no_amount_and_the_least_common_ones_go_together() {
    let mut shop = Shop::open();
    cancel_because(&mut shop, &["Se fue", "Se fue", "Se fue"]);
    let once: Vec<_> = (0..11).map(|n| format!("Motivo {n}")).collect();
    cancel_because(&mut shop, &once.iter().map(String::as_str).collect::<Vec<_>>());
    let cancelled = block(&summary(&shop, DAY, DAY), "Anulados").unwrap();
    assert_eq!(cancelled[0], [text("Motivo"), Cell::Empty, text("Pedidos"), Cell::Empty]);
    assert_eq!(cancelled[1..3], [reason("Se fue", 3), reason("Motivo 10", 1)]);
    assert_eq!(cancelled[11..], [reason("Otros motivos", 2), reason("Total", 14)]);
}

#[test]
fn with_only_cancelled_orders_there_is_only_why() {
    let mut shop = Shop::open();
    cancel_because(&mut shop, &["Se fue", "Se fue"]);
    let undone = shop.sell(NOON, &[(API, 1)]);
    shop.undo(&undone);
    let rows = summary(&shop, "2026-12-19", DAY);
    assert_eq!(titles(&rows), ["Anulados"]);
    assert_eq!(rows_of(&rows, "Anulados"), [reason("Se fue", 2), reason("Deshecho al registrar", 1), reason("Total", 3)]);
    let average = rows.iter().find(|row| row[0] == text("Promedio por pedido")).unwrap();
    assert!(is_empty(&average[1..]), "{average:?}");
}

#[test]
fn without_cancelled_orders_it_says_so() {
    let mut shop = Shop::open();
    shop.sell(NOON, &[(API, 1)]);
    let cancelled = block(&summary(&shop, DAY, DAY), "Anulados").unwrap();
    assert_eq!(cancelled.iter().map(|row| &row[0]).collect::<Vec<_>>(), [&text("Ningún pedido anulado.")]);
}
