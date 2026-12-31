//! sales spec: the sheet *Resumen* of an exported file, read back. Its figures
//! are those of the report that *Ventas* shows.

mod common;

use backend::menu::{self, NewItem};
use backend::orders::Order;
use backend::sales::Report;
use backend::sales::totals::Amount;
use backend::settings::{self, RestaurantName};
use common::sales::*;
use common::summary::*;
use common::xlsx::*;

const DAY: &str = "2026-12-20";
const NOON: &str = "2026-12-20T12:00:00";
const EXPLAINED: &str = "Suma los pedidos que no se anularon, también los que todavía no se entregaron. La aplicación no registra pagos.";

fn bs(centavos: i64) -> Cell {
    number(centavos as f64 / 100.0)
}

fn count(n: i64) -> Cell {
    number(n as f64)
}

fn with_amount(first: Cell, second: Cell, amount: Amount) -> Vec<Cell> {
    vec![first, second, count(amount.orders), bs(amount.total_centavos)]
}

/// Orders of every hour, service and dish on each day of December until the
/// 20th, but none on Mondays. Some of them are cancelled or undone.
fn december() -> Shop {
    let mut shop = Shop::open();
    for date in (1..=20).filter(|date| date % 7 != 0) {
        for n in 0..date % 5 + 2 {
            let (at, dishes) = (format!("2026-12-{date:02}T{:02}:15:00", 11 + n * 2), [(1 + (date + n) % 4, 1 + n % 3)]);
            let order = if n % 3 == 0 { shop.take_away(&at, &dishes) } else { shop.sell(&at, &dishes) };
            cancel_some(&mut shop, &order, (date + n) % 9);
        }
    }
    shop
}

fn cancel_some(shop: &mut Shop, order: &Order, turn: i64) {
    match turn {
        0 => shop.cancel(order, "El cliente se fue"),
        1 => shop.undo(order),
        2 => shop.cancel(order, "Pedido repetido"),
        _ => {}
    }
}

fn days_expected(report: &Report) -> Rows {
    let bars = &report.timeline.as_ref().unwrap().bars;
    bars.iter().map(|bar| with_amount(Cell::Day(bar.from), Cell::Empty, bar.amount)).collect()
}

fn hours_expected(report: &Report) -> Rows {
    let name = |hour: usize| text(&format!("{hour}:00 a {}:00", (hour + 1) % 24));
    report.totals.hours.iter().map(|hour| with_amount(name(hour.hour), Cell::Empty, hour.amount)).collect()
}

fn categories_expected(report: &Report) -> Rows {
    let share = |part: i64| number(part as f64 / report.totals.sold.total_centavos as f64);
    let categories = report.menu.categories.iter();
    categories.map(|it| vec![text(&it.name), share(it.sold.total_centavos), count(it.sold.quantity), bs(it.sold.total_centavos)]).collect()
}

fn dishes_expected(report: &Report) -> Rows {
    let category = |id| report.menu.categories.iter().find(|category| category.id == id).unwrap();
    let dishes = report.menu.dishes.iter();
    dishes
        .map(|it| vec![text(&it.name), text(&category(it.category_id).name), count(it.sold.quantity), bs(it.sold.total_centavos)])
        .collect()
}

#[test]
fn a_month_has_the_figures_of_the_report() {
    let shop = december();
    let (report, rows) = (shop.report("2026-12-01", DAY), summary(&shop, "2026-12-01", DAY));
    assert_eq!(titles(&rows), ["Por día", "Por hora", "Por categoría", "Servicio", "Productos", "Anulados"]);
    assert_eq!(rows_of(&rows, "Por día"), days_expected(&report));
    assert_eq!(rows_of(&rows, "Por hora"), hours_expected(&report));
    assert_eq!(rows_of(&rows, "Por categoría"), categories_expected(&report));
    assert_eq!(rows_of(&rows, "Productos"), dishes_expected(&report));
    let services = report.totals.services;
    let expected = [("Para aquí", services.dine_in), ("Para llevar", services.takeaway)];
    assert_eq!(rows_of(&rows, "Servicio"), expected.map(|(name, amount)| with_amount(text(name), Cell::Empty, amount)));
}

#[test]
fn the_total_the_orders_and_the_average_are_those_of_the_report() {
    let shop = december();
    let (totals, rows) = (shop.report("2026-12-01", DAY).totals, summary(&shop, "2026-12-01", DAY));
    let row = |name: &str| rows.iter().find(|row| row[0] == text(name) && !is_empty(&row[1..])).unwrap()[1..].to_vec();
    assert!(totals.sold.orders > 40, "{totals:?}");
    assert_eq!(row("Total vendido"), [Cell::Empty, Cell::Empty, bs(totals.sold.total_centavos)]);
    assert_eq!(row("Pedidos"), [Cell::Empty, count(totals.sold.orders), Cell::Empty]);
    assert_eq!(row("Promedio por pedido"), [Cell::Empty, Cell::Empty, bs(totals.average_centavos.unwrap())]);
}

#[test]
fn it_begins_with_the_restaurant_the_days_when_it_was_made_and_what_it_adds_up() {
    let shop = Shop::open();
    settings::set_restaurant_name(&shop.conn, &RestaurantName::parse("=Sabor Ñandú").unwrap()).unwrap();
    shop.time.set("2026-12-20T21:40:00");
    let rows = summary(&shop, "2026-12-01", DAY);
    let made_at = Cell::Moment("2026-12-20T21:40:00".parse().unwrap());
    let column = |n: usize| rows[..5].iter().map(|row| row[n].clone()).collect::<Vec<_>>();
    assert_eq!(column(0), ["=Sabor Ñandú", "Desde", "Hasta", "Generado", EXPLAINED].map(text));
    assert_eq!(column(1), [Cell::Empty, day("2026-12-01"), day(DAY), made_at, Cell::Empty]);
}

#[test]
fn without_a_name_it_begins_with_the_days() {
    let rows = summary(&Shop::open(), DAY, DAY);
    assert_eq!(rows[0][..2], [text("Desde"), day(DAY)]);
    assert_eq!(rows[3][0], text(EXPLAINED));
}

#[test]
fn a_single_day_has_no_sales_by_day() {
    let rows = summary(&december(), DAY, DAY);
    assert_eq!(titles(&rows), ["Por hora", "Por categoría", "Servicio", "Productos", "Anulados"]);
}

#[test]
fn up_to_62_days_go_by_day_and_more_by_month() {
    let mut shop = Shop::open();
    for at in ["2026-10-19T12:00:00", "2026-10-20T12:00:00"] {
        shop.sell(at, &[(API, 1)]);
    }
    let of_62 = summary(&shop, "2026-10-20", DAY);
    assert_eq!((rows_of(&of_62, "Por día").len(), block(&of_62, "Por mes")), (62, None));
    let of_63 = summary(&shop, "2026-10-19", DAY);
    assert_eq!((rows_of(&of_63, "Por mes").len(), block(&of_63, "Por día")), (3, None));
}

#[test]
fn a_month_that_is_not_whole_says_its_days() {
    let mut shop = Shop::open();
    shop.sell("2026-01-10T12:00:00", &[(API, 1)]);
    shop.sell("2026-01-15T12:00:00", &[(API, 2)]);
    shop.sell("2026-06-20T12:00:00", &[(API, 3)]);
    let by_month = block(&summary(&shop, "2026-01-15", "2026-06-20"), "Por mes").unwrap();
    assert_eq!(by_month[0], ["Desde", "Hasta", "Pedidos", "Monto"].map(text));
    assert_eq!(by_month[1], [day("2026-01-15"), day("2026-01-31"), number(1), number(10)]);
    assert_eq!(by_month[2], [day("2026-02-01"), day("2026-02-28"), number(0), number(0)]);
    assert_eq!(by_month[6], [day("2026-06-01"), day("2026-06-20"), number(1), number(15)]);
}

/// Adds dishes until there are `count`, and sells each one.
fn sell_dishes(shop: &mut Shop, count: i64) {
    let today = DAY.parse().unwrap();
    for n in 6..=count {
        let new = NewItem { name: format!("Plato {n}"), category_id: PLATOS, price_centavos: 1000, ..Default::default() };
        menu::write(&mut shop.conn, today, |tx| menu::create_item(tx, new, today)).unwrap();
    }
    for dish in 1..=count {
        shop.sell(NOON, &[(dish, 1 + dish % 5)]);
    }
}

#[test]
fn every_dish_is_there_the_largest_quantity_first() {
    let mut shop = Shop::open();
    sell_dishes(&mut shop, 14);
    let rows = rows_of(&summary(&shop, DAY, DAY), "Productos");
    assert_eq!(rows, dishes_expected(&shop.day(DAY)));
    assert_eq!((rows.len(), &rows[0][2], &rows[13][2]), (14, &number(5), &number(1)));
}

#[test]
fn a_share_is_a_number_that_says_when_it_is_under_1_percent() {
    let mut shop = Shop::open();
    shop.sell(NOON, &[(PIQUE, 10)]);
    shop.sell(NOON, &[(API, 1)]);
    let file = ExcelFile::of(&shop.contents(DAY, DAY));
    let rows = file.rows(SUMMARY);
    let categories = rows_of(&rows, "Por categoría");
    assert_eq!(categories[1][1], number(500.0 / 80_500.0));
    let at = rows.iter().position(|row| *row == categories[1]).unwrap() + 1;
    assert_eq!(file.format_of(1, &format!("B{at}")), "[=0]0\\ %;[<0.01]\"menos de 1 %\";0\\ %");
}

#[test]
fn quantities_and_amounts_say_how_they_are_shown() {
    let mut shop = Shop::open();
    shop.sell(NOON, &[(API, 1)]);
    let file = ExcelFile::of(&shop.contents(DAY, DAY));
    let at = file.rows(SUMMARY).iter().position(|row| row[0] == text("Para aquí")).unwrap() + 1;
    let formats = [format!("C{at}"), format!("D{at}")].map(|cell| file.format_of(1, &cell));
    assert_eq!(formats, ["#,##0", "\"Bs\" #,##0.00"]);
}
