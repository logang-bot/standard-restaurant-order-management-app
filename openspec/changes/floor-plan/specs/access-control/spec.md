# Spec Delta

## MODIFIED Requirements

### Requirement: The backend enforces manager access
The backend SHALL refuse with status 403 and code `manage_locked` every request that changes the menu, the tables, the floor plan, the employees, the PIN settings or the backup settings, takes or restores a backup, or generates a recovery code, unless it carries the current manager access. Dismissing the restored-data notice has its own rule, and so do marking a dish sold out from the order view and the PIN-free mode. Reading data needs no manager access.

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

#### Scenario: Floor plan
- **GIVEN** *Ana*, a receptionist, is the current user
- **WHEN** a request of hers without manager access saves the floor plan
- **THEN** it is refused with `manage_locked` and nothing changes
- **AND** it is saved without a PIN while the PIN-free mode is on
