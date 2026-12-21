//! `GET /api/events`: the WebSocket side of the event channel. Origin and
//! token are checked by the API middleware before the upgrade.

use axum::extract::State;
use axum::extract::ws::rejection::WebSocketUpgradeRejection;
use axum::extract::ws::{Message, WebSocket, WebSocketUpgrade};
use axum::response::Response;
use serde_json::json;
use tokio::sync::broadcast::error::RecvError;

use super::AppState;
use super::error::ApiError;
use crate::events::{Event, HELLO, RESYNC};

pub async fn events(
    ws: Result<WebSocketUpgrade, WebSocketUpgradeRejection>,
    State(state): State<AppState>,
) -> Result<Response, ApiError> {
    let ws = ws.map_err(|rejection| ApiError::BadRequest(rejection.body_text()))?;
    Ok(ws.on_upgrade(move |socket| serve_client(socket, state)))
}

async fn send_event(socket: &mut WebSocket, event: &Event) -> Result<(), axum::Error> {
    let text = serde_json::to_string(event).expect("events always serialise");
    socket.send(Message::Text(text.into())).await
}

async fn serve_client(mut socket: WebSocket, state: AppState) {
    let (seq, mut rx) = state.events.subscribe();
    let schema_version = state.db.schema_version().await.unwrap_or_default();
    let hello = Event {
        seq,
        kind: HELLO.into(),
        data: json!({ "appVersion": crate::APP_VERSION, "schemaVersion": schema_version }),
    };
    if send_event(&mut socket, &hello).await.is_err() {
        return;
    }

    let mut ping = tokio::time::interval(state.ping_interval);
    ping.tick().await; // the first tick is immediate

    loop {
        tokio::select! {
            received = rx.recv() => {
                let sent = match received {
                    Ok(event) => send_event(&mut socket, &event).await,
                    Err(RecvError::Lagged(skipped)) => {
                        // Drop the stale buffer and start again from now, so
                        // everything after `resync` is newer than its seq.
                        let (seq, fresh) = state.events.subscribe();
                        rx = fresh;
                        tracing::warn!(skipped, "event client fell behind; sending resync");
                        let resync = Event { seq, kind: RESYNC.into(), data: json!({}) };
                        send_event(&mut socket, &resync).await
                    }
                    Err(RecvError::Closed) => break,
                };
                if sent.is_err() {
                    break;
                }
            }
            _ = ping.tick() => {
                if socket.send(Message::Ping(Vec::new().into())).await.is_err() {
                    break;
                }
            }
            incoming = socket.recv() => {
                match incoming {
                    None | Some(Err(_)) | Some(Ok(Message::Close(_))) => break,
                    Some(Ok(_)) => {} // clients do not send anything meaningful
                }
            }
        }
    }
}

