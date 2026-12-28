# Spec Delta

## MODIFIED Requirements

### Requirement: The backend enforces manager access
The backend SHALL refuse with status 403 and code `manage_locked` every request that changes the menu, the tables, the employees, the PIN settings or the backup settings, takes or restores a backup, or generates a recovery code, unless it carries the current manager access. Dismissing the restored-data notice has its own rule, and so do marking a dish sold out from the order view and the PIN-free mode. Reading data needs no manager access.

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

#### Scenario: Tables
- **GIVEN** *Ana*, a receptionist, is the current user
- **WHEN** a request of hers without manager access creates, changes, moves or hides a table
- **THEN** it is refused with `manage_locked` and nothing changes

## ADDED Requirements

### Requirement: Reservations need a current user
Taking or changing a reservation, changing its status, undoing that, and changing the hours of one day SHALL need a current user, whatever their role, and no PIN. Without one, the backend SHALL refuse the request with status 403 and code `session_required`, and change nothing. The app SHALL then ask who is working. Reading and searching the reservations, and reading the tables, SHALL NOT need one.

#### Scenario: Who did what
- **GIVEN** *Ana* took a reservation and *Luis*, a receptionist, is the current user
- **WHEN** he marks it *Llegó*
- **THEN** it is saved without a PIN, the reservation still says that *Ana* took it, and the history says that *Luis* marked it

#### Scenario: Nobody is working
- **WHEN** a request with a valid app token but no current user takes, changes, moves or undoes a reservation, or changes the hours of a day
- **THEN** it is refused with `session_required` and nothing changes

#### Scenario: Usual hours and hours of one day
- **GIVEN** *Ana*, a receptionist, is the current user and nobody opened Administrar
- **WHEN** a request of hers changes the hours of 24 December, and another one the usual hours
- **THEN** the first is saved, and the second is refused with `manage_locked`

#### Scenario: The app locks with the form open
- **GIVEN** PIN login is on with an idle lock, and *Ana* left the form of a reservation half filled
- **WHEN** the app locks and *Luis* signs in
- **THEN** the form is as it was, and if he saves it, it says that *Luis* took it

#### Scenario: PIN-free mode
- **GIVEN** the PIN-free mode is on and nobody is the current user
- **WHEN** a request takes a reservation
- **THEN** it is refused with `session_required`
