//! `/api/restaurant`: what the restaurant tells the app about itself, and
//! whether it has entered any data yet.

use axum::Json;
use axum::extract::State;
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use serde_json::json;

use super::AppState;
use super::error::{ApiError, ApiJson};
use crate::backup::copy::holds_no_restaurant_data;
use crate::settings::{self, RestaurantName};

/// Published after every saved change. Without details: windows load them.
pub const RESTAURANT_CHANGED: &str = "restaurant.changed";

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Changes {
    name: RestaurantName,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Restaurant {
    name: Option<String>,
    /// The same rule that marks a backup as empty, so both always agree.
    has_data: bool,
}

fn load(conn: &Connection) -> rusqlite::Result<Restaurant> {
    Ok(Restaurant {
        name: settings::restaurant_name(conn)?,
        has_data: !holds_no_restaurant_data(conn)?,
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
    let saved = state
        .db
        .call(move |conn| {
            settings::set_restaurant_name(conn, &changes.name)?;
            load(conn)
        })
        .await?;
    state.events.publish(RESTAURANT_CHANGED, json!({}));
    Ok(Json(saved))
}
