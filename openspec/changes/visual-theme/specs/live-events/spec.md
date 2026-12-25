# Spec Delta

## MODIFIED Requirements

### Requirement: Automatic reconnection
When the event channel closes unexpectedly, the UI SHALL try to reconnect automatically, waiting longer between attempts up to a maximum delay of 10 seconds, and SHALL keep trying for as long as the app is open. After reconnecting, it SHALL reload its data as for `resync`.

#### Scenario: Backend briefly unavailable
- **GIVEN** the UI is connected
- **WHEN** the connection drops and the backend becomes reachable again later
- **THEN** the UI reconnects without user action, stops showing *Sin conexión, reintentando…*, and reloads its data

#### Scenario: Retries back off
- **WHEN** several reconnection attempts in a row fail
- **THEN** the delay between attempts grows and never exceeds 10 seconds
