# Spec Delta

## MODIFIED Requirements

### Requirement: Orders need a current user
Registering, editing, moving, cancelling and undoing an order, undoing a move, and marking a dish sold out from the order view, SHALL need a current user, whatever their role. Without one, the backend SHALL refuse the request with status 403 and code `session_required`, and change nothing. The app SHALL then ask who is working and keep what is in the order bar. Reading and searching the orders SHALL NOT need one.

#### Scenario: Who registered it
- **GIVEN** *Ana* is the current user
- **WHEN** she registers an order
- **THEN** the order says it was registered by *Ana*

#### Scenario: Nobody is working
- **WHEN** a request with a valid app token but no current user registers an order
- **THEN** it is refused with `session_required` and no number is used

#### Scenario: Deactivated meanwhile
- **GIVEN** *Ana* is the current user and a manager deactivates her in another window
- **WHEN** she registers the order in the bar
- **THEN** it is refused, the app asks who is working, and the order is still in the bar

#### Scenario: PIN-free mode
- **GIVEN** the PIN-free mode is on and nobody is the current user
- **WHEN** a request registers an order
- **THEN** it is refused with `session_required`

#### Scenario: Who moved or cancelled it
- **GIVEN** *Ana* registered #7 and *Luis*, a receptionist, is the current user
- **WHEN** he moves it to *Preparando* and then cancels it
- **THEN** both are saved without a PIN, and the history says that *Luis* did them

#### Scenario: Nobody is working when it is moved
- **WHEN** a request with a valid app token but no current user moves, cancels or undoes a move of an order
- **THEN** it is refused with `session_required` and the order doesn't change
