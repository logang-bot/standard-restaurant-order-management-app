//! The live event channel: the backend publishes change events, every
//! connected client receives them in order.
//!
//! Envelope: `{"seq": u64, "type": string, "data": object}`. `seq` increases
//! by one with each published event during this launch. `hello` and `resync`
//! are per-client control events, not published; their `seq` is the last
//! published `seq` at that moment.

use std::sync::{Arc, Mutex};

use serde::Serialize;
use serde_json::Value;
use tokio::sync::broadcast;

/// First message on every connection.
pub const HELLO: &str = "hello";
/// Sent when a client may have missed events; it must reload its data.
pub const RESYNC: &str = "resync";

/// Default number of events buffered per client before it counts as lagging.
pub const DEFAULT_CAPACITY: usize = 256;

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Event {
    pub seq: u64,
    #[serde(rename = "type")]
    pub kind: String,
    pub data: Value,
}

/// Publishes events to every subscriber. Cheap to clone.
#[derive(Clone)]
pub struct EventBus {
    inner: Arc<Inner>,
}

struct Inner {
    tx: broadcast::Sender<Arc<Event>>,
    /// Last published `seq`. Held while sending so `seq` order equals
    /// delivery order, and while subscribing so a subscriber's starting
    /// point is exact.
    seq: Mutex<u64>,
}

impl EventBus {
    pub fn new(capacity: usize) -> Self {
        let (tx, _) = broadcast::channel(capacity);
        Self {
            inner: Arc::new(Inner {
                tx,
                seq: Mutex::new(0),
            }),
        }
    }

    /// Publishes an event to every current subscriber and returns its `seq`.
    pub fn publish(&self, kind: &str, data: Value) -> u64 {
        let mut seq = self.lock_seq();
        *seq += 1;
        let event = Arc::new(Event {
            seq: *seq,
            kind: kind.to_owned(),
            data,
        });
        // No subscribers is fine: nobody is listening.
        let _ = self.inner.tx.send(event);
        *seq
    }

    /// Subscribes to events published from now on. Returns the last published
    /// `seq` at the moment of subscribing.
    pub fn subscribe(&self) -> (u64, broadcast::Receiver<Arc<Event>>) {
        let seq = self.lock_seq();
        (*seq, self.inner.tx.subscribe())
    }

    /// The last published `seq` (0 before any event).
    pub fn last_seq(&self) -> u64 {
        *self.lock_seq()
    }

    fn lock_seq(&self) -> std::sync::MutexGuard<'_, u64> {
        self.inner.seq.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn consecutive_publishes_get_consecutive_seq() {
        let bus = EventBus::new(16);
        assert_eq!(bus.last_seq(), 0);
        let a = bus.publish("a", json!({}));
        let b = bus.publish("b", json!({}));
        assert_eq!((a, b), (1, 2));
        assert_eq!(bus.last_seq(), 2);
    }

    #[tokio::test]
    async fn subscribers_receive_in_publish_order() {
        let bus = EventBus::new(16);
        let (start, mut rx) = bus.subscribe();
        assert_eq!(start, 0);
        for n in 0..5 {
            bus.publish("n", json!({ "n": n }));
        }
        for expected in 1..=5 {
            let event = rx.recv().await.unwrap();
            assert_eq!(event.seq, expected);
            assert_eq!(event.data["n"], expected - 1);
        }
    }

    #[test]
    fn envelope_shape() {
        let event = Event {
            seq: 7,
            kind: "order_created".into(),
            data: json!({ "id": 1 }),
        };
        assert_eq!(
            serde_json::to_value(&event).unwrap(),
            json!({ "seq": 7, "type": "order_created", "data": { "id": 1 } })
        );
    }

    #[test]
    fn publishing_without_subscribers_still_counts() {
        let bus = EventBus::new(4);
        bus.publish("x", json!({}));
        let (start, _rx) = bus.subscribe();
        assert_eq!(start, 1);
    }
}
