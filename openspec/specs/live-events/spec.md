# live-events Specification

## Purpose

The live channel through which the backend pushes change events to every connected UI, so screens update without polling and a client that misses events knows it must reload.

## Requirements

### Requirement: Authenticated event channel
The backend SHALL provide a WebSocket endpoint at `/api/events`. A connection SHALL be accepted only if it carries the current per-launch access token and comes from an allowed origin, under the same rules as the HTTP API.

#### Scenario: Valid connection
- **WHEN** the app window opens the event channel with the current token
- **THEN** the connection is accepted and the first message the client receives is a `hello` event

#### Scenario: Missing or stale token
- **WHEN** a client opens the event channel without a token or with a token from a previous launch
- **THEN** the connection is refused and no events are sent

#### Scenario: Disallowed origin
- **WHEN** a web page from a disallowed origin opens the event channel, even with a valid token
- **THEN** the connection is refused

### Requirement: Event envelope
Every message on the channel SHALL be one JSON object with a `seq` (a number that increases by one with each event the backend publishes during this launch), a `type` (a stable string naming the event), and a `data` object. The `hello` event SHALL carry the app version and schema version in `data`.

#### Scenario: Event shape
- **WHEN** the backend publishes an event
- **THEN** each connected client receives a JSON object with `seq`, `type` and `data`

#### Scenario: Sequence increases
- **WHEN** the backend publishes two events one after the other
- **THEN** a client receives them in publish order, and the second `seq` is the first `seq` plus one

### Requirement: Broadcast to every client
Every event the backend publishes SHALL be delivered to every client connected at that moment, in publish order. Clients connecting later SHALL NOT receive events published before they connected.

#### Scenario: Two clients connected
- **GIVEN** two clients are connected to the event channel
- **WHEN** the backend publishes an event
- **THEN** both clients receive it

#### Scenario: Late client
- **WHEN** a client connects after an event was published
- **THEN** it does not receive that event, and its first message is `hello`

### Requirement: Resync signal
When the backend cannot deliver every event to a client because the client fell behind, it SHALL send that client a `resync` event instead of the events it skipped. A client receiving `resync`, or reconnecting after a disconnection, SHALL reload any data it shows from the HTTP API.

#### Scenario: Slow client falls behind
- **GIVEN** a client stops reading while the backend publishes more events than it can buffer for that client
- **WHEN** the client resumes reading
- **THEN** it receives a `resync` event followed only by events published after the gap, never a partial set with a silent hole

#### Scenario: UI receives resync
- **WHEN** the UI receives a `resync` event
- **THEN** it reloads the data it shows from the HTTP API

### Requirement: Automatic reconnection
When the event channel closes unexpectedly, the UI SHALL try to reconnect automatically, waiting longer between attempts up to a maximum delay of 10 seconds, and SHALL keep trying for as long as the app is open. After reconnecting, it SHALL reload its data as for `resync`.

#### Scenario: Backend briefly unavailable
- **GIVEN** the UI is connected
- **WHEN** the connection drops and the backend becomes reachable again later
- **THEN** the UI reconnects without user action, stops showing *Sin conexión, reintentando…*, and reloads its data

#### Scenario: Retries back off
- **WHEN** several reconnection attempts in a row fail
- **THEN** the delay between attempts grows and never exceeds 10 seconds
