# Spec Delta

## ADDED Requirements

### Requirement: Orders need a current user
Registering, editing and undoing an order, and marking a dish sold out from the order view, SHALL need a current user, whatever their role. Without one, the backend SHALL refuse the request with status 403 and code `session_required`, and change nothing. The app SHALL then ask who is working and keep what is in the order bar. Reading the orders SHALL NOT need one.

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

## MODIFIED Requirements

### Requirement: The backend enforces manager access
The backend SHALL refuse with status 403 and code `manage_locked` every request that changes the menu, the employees, the PIN settings or the backup settings, takes or restores a backup, or generates a recovery code, unless it carries the current manager access. Dismissing the restored-data notice has its own rule, and so do marking a dish sold out from the order view and the PIN-free mode. Reading data needs no manager access.

#### Scenario: Change without access
- **WHEN** a request with a valid app token but no manager access changes a price
- **THEN** it is refused with `manage_locked` and nothing changes

#### Scenario: Access after closing
- **GIVEN** Administrar was closed or locked
- **WHEN** a request carries the access it had
- **THEN** it is refused with `manage_locked`

#### Scenario: App restarted
- **WHEN** a request carries manager access from before a restart
- **THEN** it is refused with `manage_locked`

#### Scenario: No manager yet
- **GIVEN** there is no active manager
- **WHEN** a request changes the menu without having opened manager access
- **THEN** it is refused with `manage_locked`

#### Scenario: PIN-free mode
- **GIVEN** the PIN-free mode is on
- **WHEN** a request without manager access changes a price
- **THEN** it is saved
- **AND** once the mode is off, the same request is refused with `manage_locked`

#### Scenario: Sold out from the order view
- **GIVEN** *Ana*, a receptionist, is the current user
- **WHEN** a request of hers without manager access marks an item sold out the way the order view does
- **THEN** it is saved
- **AND** the same request can't change its price, name or anything else
