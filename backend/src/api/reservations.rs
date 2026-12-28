//! `/api/reservations`: the reservations of a day and every change to one, and the
//! hours in which they are taken. The rules are in [`crate::reservations`].

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;
use chrono::NaiveDate;
use rusqlite::Connection;
use serde::Deserialize;
use serde_json::{Value, json};

use super::AppState;
use super::auth::CurrentUser;
use super::error::{ApiError, ApiJson, ApiPath, ApiQuery};
use crate::business_day::Clock;
use crate::reservations::day::{self, Day};
use crate::reservations::day_hours::{self, HoursChange};
use crate::reservations::read::Reader;
use crate::reservations::search::{self, Found};
use crate::reservations::{
    self, Desk, Hours, NewReservation, RESERVATIONS_CHANGED, Reservation, ReservationChange, ReservationError, Saved,
    Status, hours,
};

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Chosen {
    day: Option<NaiveDate>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Search {
    text: String,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Move {
    /// The status the reservation should have.
    to: Status,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct UndoMove {
    /// The status that the move led to.
    from: Status,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct UsualHours {
    hours: Hours,
    #[serde(default)]
    confirmed: usize,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct HoursOfDay {
    /// `null` goes back to the usual ones. Required, so forgetting it isn't read
    /// as that.
    #[serde(deserialize_with = "Option::deserialize")]
    hours: Option<Hours>,
    #[serde(default)]
    confirmed: usize,
}

impl From<ReservationError> for ApiError {
    fn from(err: ReservationError) -> Self {
        let message = err.to_string();
        let (status, code) = match &err {
            ReservationError::Invalid(_) => return Self::BadRequest(message),
            ReservationError::Db(_) => return Self::Internal(message),
            ReservationError::NotFound => (StatusCode::NOT_FOUND, "reservation_not_found"),
            ReservationError::TableNotFound => (StatusCode::NOT_FOUND, "table_not_found"),
            conflict => (StatusCode::CONFLICT, code_of(conflict)),
        };
        Self::Rule { status, code, message, data: data_of(err) }
    }
}

fn code_of(conflict: &ReservationError) -> &'static str {
    match conflict {
        ReservationError::TableUnavailable(_) => "reservation_table_unavailable",
        ReservationError::OutsideHours(_) => "reservation_outside_hours",
        ReservationError::HoursLeaveOut { .. } => "hours_leave_reservations_out",
        ReservationError::KeyUsed(_) => "reservation_key_used",
        ReservationError::NotEditable => "reservation_not_editable",
        ReservationError::Changed(_) => "reservation_changed",
        ReservationError::StatusChanged => "reservation_status_changed",
        _ => "reservation_undo_expired",
    }
}

/// What the window needs to offer a way out.
fn data_of(err: ReservationError) -> Option<Value> {
    match err {
        ReservationError::TableUnavailable(tables) => Some(json!({ "tables": tables })),
        ReservationError::OutsideHours(hours) => Some(json!({ "hours": hours })),
        ReservationError::HoursLeaveOut { count, day } => Some(json!({ "count": count, "day": day })),
        ReservationError::KeyUsed(reservation) | ReservationError::Changed(reservation) => {
            Some(json!({ "reservation": reservation }))
        }
        _ => None,
    }
}

/// `GET /api/reservations?day=`. Without a day, the current one.
pub async fn of_day(
    State(state): State<AppState>,
    ApiQuery(Chosen { day }): ApiQuery<Chosen>,
) -> Result<Json<Day>, ApiError> {
    let today = state.clock.today();
    Ok(Json(state.db.call(move |conn| day::load(conn, today, day)).await?))
}

/// `GET /api/reservations/search?text=`
pub async fn search(
    State(state): State<AppState>,
    ApiQuery(Search { text }): ApiQuery<Search>,
) -> Result<Json<Found>, ApiError> {
    let today = state.clock.today();
    Ok(Json(state.db.call(move |conn| Ok(search::search(Reader { conn, today }, &text))).await??))
}

/// `POST /api/reservations`. Answers 200 instead of 201 when it was already
/// saved by an earlier request with the same key.
pub async fn take(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    ApiJson(new): ApiJson<NewReservation>,
) -> Result<(StatusCode, Json<Reservation>), ApiError> {
    let saved = change(&state, user.id, |desk| reservations::take(desk, new)).await?;
    let status = if saved.changed { StatusCode::CREATED } else { StatusCode::OK };
    Ok((status, Json(saved.reservation)))
}

/// `PUT /api/reservations/{id}`
pub async fn edit(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    ApiPath(id): ApiPath<i64>,
    ApiJson(wanted): ApiJson<ReservationChange>,
) -> Result<Json<Reservation>, ApiError> {
    Ok(Json(change(&state, user.id, move |desk| reservations::change(desk, id, wanted)).await?.reservation))
}

/// `POST /api/reservations/{id}/status`
pub async fn move_to(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    ApiPath(id): ApiPath<i64>,
    ApiJson(Move { to }): ApiJson<Move>,
) -> Result<Json<Reservation>, ApiError> {
    Ok(Json(change(&state, user.id, move |desk| reservations::move_to(desk, id, to)).await?.reservation))
}

/// `POST /api/reservations/{id}/status/undo`
pub async fn undo_move(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    ApiPath(id): ApiPath<i64>,
    ApiJson(UndoMove { from }): ApiJson<UndoMove>,
) -> Result<Json<Reservation>, ApiError> {
    Ok(Json(change(&state, user.id, move |desk| reservations::undo(desk, id, from)).await?.reservation))
}

/// `GET /api/reservations/settings`
pub async fn usual_hours(State(state): State<AppState>) -> Result<Json<Value>, ApiError> {
    let hours = state.db.call(|conn| hours::usual(conn)).await?;
    Ok(Json(json!({ "dayStart": day::day_start(), "hours": hours })))
}

/// `PUT /api/reservations/settings`
pub async fn save_usual_hours(
    State(state): State<AppState>,
    ApiJson(UsualHours { hours, confirmed }): ApiJson<UsualHours>,
) -> Result<StatusCode, ApiError> {
    save_hours(&state, move |conn, clock| day_hours::change_usual(conn, clock, HoursChange { hours, confirmed })).await
}

/// `PUT /api/reservations/days/{day}/hours`
pub async fn save_hours_of_day(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    ApiPath(day): ApiPath<NaiveDate>,
    ApiJson(HoursOfDay { hours, confirmed }): ApiJson<HoursOfDay>,
) -> Result<StatusCode, ApiError> {
    save_hours(&state, move |conn, clock| {
        day_hours::change_day(Desk { conn, clock, employee: user.id }, day, HoursChange { hours, confirmed })
    })
    .await
}

/// Makes one change to a reservation and tells every window, unless there was
/// nothing to change.
async fn change(
    state: &AppState,
    employee: i64,
    change: impl FnOnce(Desk) -> Result<Saved, ReservationError> + Send + 'static,
) -> Result<Saved, ApiError> {
    let clock = state.clock.clone();
    let saved = state.db.call(move |conn| Ok(change(Desk { conn, clock: &clock, employee }))).await??;
    announce(state, saved.changed);
    Ok(saved)
}

async fn save_hours(
    state: &AppState,
    save: impl FnOnce(&mut Connection, &Clock) -> Result<bool, ReservationError> + Send + 'static,
) -> Result<StatusCode, ApiError> {
    let clock = state.clock.clone();
    let changed = state.db.call(move |conn| Ok(save(conn, &clock))).await??;
    announce(state, changed);
    Ok(StatusCode::NO_CONTENT)
}

/// Without details, which have the customer's name: the windows load them.
fn announce(state: &AppState, changed: bool) {
    if changed {
        state.events.publish(RESERVATIONS_CHANGED, json!({}));
    }
}
