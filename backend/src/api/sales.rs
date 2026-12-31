//! `/api/sales`: what was sold in a period, and which orders were cancelled. How
//! it is added up is in [`crate::sales`].

use axum::Json;
use axum::extract::State;
use chrono::NaiveDate;
use serde::Deserialize;

use super::AppState;
use super::auth::SalesReader;
use super::error::{ApiError, ApiQuery};
use crate::sales::cancelled_orders::Page;
use crate::sales::period::{Asked, PeriodError};
use crate::sales::{Report, report};

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AskedPage {
    from: NaiveDate,
    to: NaiveDate,
    /// The last order of the page before.
    before: Option<i64>,
}

/// `GET /api/sales?period=` or `?from=&to=`. Without any of them, today's.
pub async fn sales(
    State(state): State<AppState>,
    _: SalesReader,
    ApiQuery(asked): ApiQuery<Asked>,
) -> Result<Json<Report>, ApiError> {
    let today = state.clock.today();
    let period = asked.resolve(today)?;
    Ok(Json(state.db.call(move |conn| report(conn, today, period)).await?))
}

/// `GET /api/sales/cancelled?from=&to=&before=`
pub async fn cancelled(
    State(state): State<AppState>,
    _: SalesReader,
    ApiQuery(AskedPage { from, to, before }): ApiQuery<AskedPage>,
) -> Result<Json<Page>, ApiError> {
    let days = Asked { period: None, from: Some(from), to: Some(to) };
    let period = days.resolve(state.clock.today())?;
    Ok(Json(state.db.call(move |conn| Page::before(conn, period, before)).await?))
}

impl From<PeriodError> for ApiError {
    fn from(err: PeriodError) -> Self {
        Self::BadRequest(err.to_string())
    }
}
