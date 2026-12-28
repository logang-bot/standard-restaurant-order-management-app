//! What happens to a reservation on its day, and the undo of it. None of this
//! looks at the hours: a customer who arrives has arrived.

use chrono::{NaiveDate, TimeDelta};
use rusqlite::params;

use super::history::{Act, Desk, Event, EventKind, Happened, last_event};
use super::holding::{hold, release};
use super::{Reservation, ReservationError, Result, Saved, Status, UNDO_SECONDS, invalid};

/// Gives a reservation the status it should have. The request doesn't say "one
/// step more", so one that arrives twice changes nothing.
pub fn move_to(desk: Desk, id: i64, to: Status) -> Result<Saved> {
    desk.write(|act| {
        let reservation = act.find(id)?;
        if reservation.status == to {
            return Ok(Saved { reservation, changed: false });
        }
        check_step(&reservation, to, act.now.today)?;
        set_status(act, &reservation, to)?;
        act.record(id, Happened { kind: EventKind::Moved, from: Some(reservation.status) })
    })
}

/// Undoes the move that led to the status `from`, while it is the last thing that
/// happened. One that was already undone stays as it is, so a lost answer can be
/// asked for again.
pub fn undo(desk: Desk, id: i64, from: Status) -> Result<Saved> {
    desk.write(|act| {
        let reservation = act.find(id)?;
        let last = last_event(act.tx, id)?;
        if last.kind == EventKind::MoveUndone && last.from == Some(from) {
            return Ok(Saved { reservation, changed: false });
        }
        let before = status_before(act, &last, from)?;
        set_status(act, &reservation, before)?;
        act.record(id, Happened { kind: EventKind::MoveUndone, from: Some(from) })
    })
}

fn check_step(reservation: &Reservation, to: Status, today: NaiveDate) -> Result<()> {
    let day = reservation.business_day;
    match (reservation.status, to) {
        (Status::Booked, Status::Cancelled) => Ok(()),
        (Status::Booked, Status::Arrived | Status::NoShow) if day <= today => Ok(()),
        (Status::Booked, Status::Arrived | Status::NoShow) => Err(invalid("the day of the reservation has not started")),
        (Status::NoShow, Status::Arrived) if day == today => Ok(()),
        _ => Err(ReservationError::StatusChanged),
    }
}

/// The status to go back to, if that move can still be undone.
fn status_before(act: &Act, last: &Event, from: Status) -> Result<Status> {
    let (EventKind::Moved, true, Some(before)) = (last.kind, last.to == from, last.from) else {
        return Err(ReservationError::StatusChanged);
    };
    if act.now.at - last.at > TimeDelta::seconds(UNDO_SECONDS) {
        return Err(ReservationError::UndoExpired);
    }
    Ok(before)
}

/// Takes the tables or lets go of them when the new status asks for it.
fn set_status(act: &Act, reservation: &Reservation, to: Status) -> Result<()> {
    act.tx.execute("UPDATE reservations SET status = ?2 WHERE id = ?1", params![reservation.id, to])?;
    match (reservation.status.holds_tables(), to.holds_tables()) {
        (false, true) => hold(act.tx, reservation.id),
        (true, false) => Ok(release(act.tx, reservation.id)?),
        _ => Ok(()),
    }
}
