# Spec Delta

## MODIFIED Requirements

### Requirement: Ask who is working at start
Every time the app opens, it SHALL ask *¿Quién está atendiendo?* with the active employees' names and roles, before the order view can be used. It SHALL NOT remember the last user. While there is no active manager, it SHALL NOT ask, and the setup is shown instead, as `first-time-setup` specifies.

#### Scenario: Opening in the morning
- **GIVEN** *Ana* was the current user when the app closed last night
- **WHEN** the app opens
- **THEN** it asks who is working, and nobody is the current user until a name is tapped

#### Scenario: PIN login off
- **GIVEN** PIN login is off
- **WHEN** someone taps *Ana*
- **THEN** she is the current user at once, also if she has a PIN

#### Scenario: New database
- **GIVEN** there are no employees
- **WHEN** the app opens
- **THEN** the setup is shown and no name is asked for

#### Scenario: First employee just created
- **GIVEN** the first manager was just created in the setup and nobody is the current user
- **WHEN** they click *Volver a pedidos*
- **THEN** the app asks who is working

#### Scenario: The names can't be loaded
- **WHEN** the employees can't be loaded
- **THEN** the app says so and offers to try again

### Requirement: No PIN until there is a manager
While there is no active manager, the backend SHALL give manager access without a PIN, so that the setup can save its steps. The app SHALL show the setup instead of Administrar. Creating the manager SHALL leave Administrar open with that same access.

#### Scenario: New database
- **GIVEN** there are no employees
- **WHEN** the app opens
- **THEN** the setup is shown and no PIN is asked for

#### Scenario: Manager created
- **WHEN** the first manager is created
- **THEN** Administrar opens without asking for the PIN, and the next time it is opened it asks for it

#### Scenario: Restored backup without employees
- **GIVEN** a backup from before employees existed was restored
- **WHEN** the app restarts
- **THEN** the setup is shown and no PIN is asked for

### Requirement: Reset a manager's PIN with the recovery code
The Administrar pad SHALL offer *Olvidé mi PIN*. With the right recovery code, it SHALL set a new PIN for an active manager and open Administrar. The code SHALL then stop working, and a new one SHALL be shown once. A wrong code SHALL be refused with `recovery_code_wrong` and change nothing.

#### Scenario: Every manager forgot the PIN
- **WHEN** someone enters the recovery code, chooses *Marcelo* and types a new PIN twice
- **THEN** *Marcelo*'s new PIN works, Administrar opens, and a new code is shown

#### Scenario: Used code
- **GIVEN** a recovery code was used
- **WHEN** it is entered again
- **THEN** it is refused with `recovery_code_wrong`

#### Scenario: How it is typed
- **WHEN** the right code is entered in lower case, or without its dashes
- **THEN** it is accepted

#### Scenario: Receptionist chosen
- **WHEN** a request uses the right code for a receptionist or an inactive manager
- **THEN** it is refused, and the code still works

#### Scenario: Before the first manager
- **GIVEN** there is no active manager
- **WHEN** the app is opened
- **THEN** *Olvidé mi PIN* isn't offered, because the setup is shown and no PIN is asked for
