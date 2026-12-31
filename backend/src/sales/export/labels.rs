//! Every word that an exported file has of its own, in Spanish (es-BO). Those
//! that *Ventas* and the orders also say are written as in `src/strings/es.ts`.

use crate::orders::{Service, Status};

pub const SUMMARY_SHEET: &str = "Resumen";
pub const ORDERS_SHEET: &str = "Pedidos";

pub const FROM: &str = "Desde";
pub const TO: &str = "Hasta";
pub const MADE_AT: &str = "Generado";
pub const EXPLAINED: &str =
    "Suma los pedidos que no se anularon, también los que todavía no se entregaron. La aplicación no registra pagos.";

pub const SOLD: &str = "Total vendido";
pub const ORDERS: &str = "Pedidos";
pub const AVERAGE: &str = "Promedio por pedido";
pub const AMOUNT: &str = "Monto";
pub const BY_DAY: &str = "Por día";
pub const BY_MONTH: &str = "Por mes";
pub const BY_HOUR: &str = "Por hora";
pub const BY_CATEGORY: &str = "Por categoría";
pub const CATEGORY: &str = "Categoría";
pub const SHARE: &str = "Del total";
pub const UNDER_ONE_PERCENT: &str = "menos de 1 %";
pub const QUANTITY: &str = "Vendidos";
pub const DISHES: &str = "Productos";
pub const DISH: &str = "Producto";
pub const CANCELLED: &str = "Anulados";
pub const NONE_CANCELLED: &str = "Ningún pedido anulado.";
pub const OTHER_REASONS: &str = "Otros motivos";

pub const DAY: &str = "Día";
pub const NUMBER: &str = "N°";
pub const TIME: &str = "Hora";
pub const SERVICE: &str = "Servicio";
pub const STATUS: &str = "Estado";
pub const TOTAL: &str = "Total";
pub const REGISTERED_BY: &str = "Atendido por";
pub const REASON: &str = "Motivo";

/// The reason of an order that was undone, which nobody wrote.
pub const UNDONE: &str = "Deshecho al registrar";

pub fn hour_range(from: usize, to: usize) -> String {
    format!("{from}:00 a {to}:00")
}

pub fn service(service: Service) -> &'static str {
    match service {
        Service::DineIn => "Para aquí",
        Service::Takeaway => "Para llevar",
    }
}

pub fn status(status: Status) -> &'static str {
    match status {
        Status::New => "Nuevo",
        Status::Preparing => "Preparando",
        Status::Ready => "Listo",
        Status::Delivered => "Entregado",
        Status::Cancelled => "Anulado",
    }
}
