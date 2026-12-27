//! `/api/restaurant`: what the restaurant tells the app about itself, and
//! whether it has entered any data yet.

use axum::Json;
use axum::extract::State;
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use serde_json::json;

use super::error::{ApiError, ApiJson};
use super::{AppState, present};
use crate::backup::copy::holds_no_restaurant_data;
use crate::settings::{self, RestaurantName};
use crate::tickets::settings::{self as ticket_settings, TicketSettings};

/// Published after every saved change. Without details: windows load them.
pub const RESTAURANT_CHANGED: &str = "restaurant.changed";

/// Each section of *Ajustes* sends its own.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Changes {
    #[serde(default, deserialize_with = "present")]
    name: Option<RestaurantName>,
    #[serde(default, deserialize_with = "present")]
    ticket: Option<TicketSettings>,
}

impl Changes {
    fn save(&self, conn: &mut Connection) -> rusqlite::Result<Restaurant> {
        let tx = conn.transaction()?;
        if let Some(name) = &self.name {
            settings::set_restaurant_name(&tx, name)?;
        }
        if let Some(ticket) = &self.ticket {
            ticket_settings::save(&tx, ticket)?;
        }
        tx.commit()?;
        load(conn)
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Restaurant {
    name: Option<String>,
    /// The same rule that marks a backup as empty, so both always agree.
    has_data: bool,
    ticket: TicketSettings,
}

fn load(conn: &Connection) -> rusqlite::Result<Restaurant> {
    Ok(Restaurant {
        name: settings::restaurant_name(conn)?,
        has_data: !holds_no_restaurant_data(conn)?,
        ticket: ticket_settings::load(conn)?,
    })
}

/// `GET /api/restaurant`
pub async fn data(State(state): State<AppState>) -> Result<Json<Restaurant>, ApiError> {
    Ok(Json(state.db.call(|conn| load(conn)).await?))
}

/// `PUT /api/restaurant`
pub async fn save(
    State(state): State<AppState>,
    ApiJson(changes): ApiJson<Changes>,
) -> Result<Json<Restaurant>, ApiError> {
    if changes.name.is_none() && changes.ticket.is_none() {
        return Err(ApiError::BadRequest("name or ticket is required".into()));
    }
    let saved = state.db.call(move |conn| changes.save(conn)).await?;
    state.events.publish(RESTAURANT_CHANGED, json!({}));
    Ok(Json(saved))
}
