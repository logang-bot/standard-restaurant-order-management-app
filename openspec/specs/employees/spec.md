# employees Specification

## Purpose

Who works at the restaurant: their names, roles and PINs, and the rules that keep the list usable and always leave a manager who can get into Administrar.

## Requirements

### Requirement: Create and edit employees
A manager SHALL be able to create employees, rename them and change their role in *Empleados*. A name SHALL have 1 to 40 characters, without counting spaces at its ends. The role SHALL be *Recepción* or *Encargado*. Anything else SHALL be refused with `bad_request`.

#### Scenario: New receptionist
- **WHEN** a manager creates *Ana Quispe* as *Recepción* without a PIN
- **THEN** she appears in *Empleados* as active and can be chosen as the current user

#### Scenario: Empty name
- **WHEN** a manager saves an employee whose name is empty or only spaces
- **THEN** nothing is saved and the form shows the error at the name

#### Scenario: Renaming the current user
- **GIVEN** *Ana Quispe* is the current user
- **WHEN** a manager renames her to *Ana Quispe Rojas*
- **THEN** the header shows the new name without a reload

### Requirement: Unique names among active employees
Two active employees SHALL NOT have the same name, ignoring case, accents and extra spaces. This SHALL be checked when an employee is created, renamed or reactivated. A repeated name SHALL be refused with `employee_name_taken`.

#### Scenario: Same name with other accents
- **GIVEN** *José Pérez* is active
- **WHEN** a manager creates *jose perez*
- **THEN** it is refused with `employee_name_taken` and the form shows the error at the name

#### Scenario: Same name as an inactive employee
- **GIVEN** *José Pérez* is inactive
- **WHEN** a manager creates another *José Pérez*
- **THEN** the new employee is created

#### Scenario: Reactivating a repeated name
- **GIVEN** one *José Pérez* is inactive and another is active
- **WHEN** a manager reactivates the first
- **THEN** it is refused with `employee_name_taken` and the first stays inactive

### Requirement: Deactivate instead of delete
A manager SHALL be able to deactivate and reactivate an employee. An inactive employee SHALL NOT be offered as current user, and their PIN SHALL open nothing. They SHALL stay in *Empleados* with an *Inactivo* tag. Employees SHALL never be deleted.

#### Scenario: Employee who left
- **WHEN** a manager deactivates *Ana Quispe*
- **THEN** she is no longer in the list of names, and *Empleados* still shows her as *Inactivo*

#### Scenario: Inactive manager's PIN
- **GIVEN** a manager was deactivated and another one is active
- **WHEN** someone enters the inactive manager's PIN to open Administrar
- **THEN** it is refused as a wrong PIN

#### Scenario: Reactivated employee
- **GIVEN** an inactive employee has a PIN
- **WHEN** a manager reactivates them
- **THEN** they are offered as current user again, with the same role and PIN

### Requirement: Always an active manager
Once there is an active manager, a change that would leave none SHALL be refused with `last_manager`.

#### Scenario: Deactivating the only manager
- **GIVEN** *Marcelo* is the only active manager
- **WHEN** someone deactivates him
- **THEN** it is refused with `last_manager` and he stays active

#### Scenario: Changing the only manager's role
- **GIVEN** *Marcelo* is the only active manager
- **WHEN** someone changes his role to *Recepción*
- **THEN** it is refused with `last_manager`

#### Scenario: A second manager exists
- **GIVEN** *Marcelo* and *Rosa* are active managers
- **WHEN** *Marcelo* is deactivated
- **THEN** it is saved

### Requirement: The first employee is a manager
While there is no active manager, only a manager SHALL be accepted as a new employee. Creating a receptionist SHALL be refused with `first_manager_needed`.

#### Scenario: Form for the first employee
- **GIVEN** there are no employees
- **WHEN** the setup reaches its last step
- **THEN** it creates an *Encargado*, without offering another role, and the PIN is required

#### Scenario: Receptionist first
- **GIVEN** there are no employees
- **WHEN** a request creates a receptionist
- **THEN** it is refused with `first_manager_needed`

### Requirement: Employee PINs
A PIN SHALL be exactly 4 digits. A manager SHALL always have one. A change that would leave a manager without a PIN SHALL be refused with `manager_needs_pin`. A receptionist MAY have none. Two employees MAY have the same PIN, and the app SHALL NOT say so.

#### Scenario: Manager without a PIN
- **WHEN** a manager is created without a PIN
- **THEN** it is refused with `manager_needs_pin` and the form shows the error at the PIN

#### Scenario: Promoting a receptionist without a PIN
- **GIVEN** *Ana* is a receptionist without a PIN
- **WHEN** a manager changes her role to *Encargado* and sets a PIN in the same save
- **THEN** both are saved
- **AND** without the PIN, the save is refused with `manager_needs_pin`

#### Scenario: PIN that starts with zero
- **WHEN** a manager sets the PIN *0042*
- **THEN** it is saved, *0042* works, and *42* is not accepted as a PIN

#### Scenario: Not 4 digits
- **WHEN** a PIN of 3 digits, 5 digits or with a letter is sent
- **THEN** it is refused with `bad_request`

### Requirement: Set and reset PINs
A manager SHALL be able to give any employee a new PIN without knowing the old one. The form SHALL ask for the new PIN twice. A manager SHALL also be able to remove a receptionist's PIN, so that they create their own when PIN login asks for it.

#### Scenario: Forgotten PIN
- **WHEN** a manager sets a new PIN for *Ana*
- **THEN** the new PIN works and the old one doesn't

#### Scenario: The two entries differ
- **WHEN** the repeated PIN is different from the first
- **THEN** nothing is saved and the form says that they don't match

#### Scenario: Editing without touching the PIN
- **WHEN** a manager only changes an employee's name
- **THEN** their PIN stays the same

### Requirement: PINs are never revealed
PINs and the recovery code SHALL be stored only as slow, salted hashes. The app SHALL NOT show a saved PIN, return one from the API, or write one to the log. The API SHALL only say whether an employee has a PIN.

#### Scenario: Employee list from the API
- **WHEN** the employees are requested
- **THEN** each one says whether they have a PIN, and neither the PIN nor its hash is included

#### Scenario: Log file
- **WHEN** PINs are created, entered right and wrong, and a recovery code is used
- **THEN** none of them appear in the log, also at its most detailed level

#### Scenario: Typing a PIN
- **WHEN** someone types a PIN in the pad or in a form
- **THEN** the screen shows dots instead of the digits

### Requirement: Employee list
*Empleados* SHALL list each employee's name, role, whether they have a PIN, and an *Inactivo* tag when it applies. Active employees SHALL come first, each group in alphabetical order. It SHALL say so when the list can't be loaded and offer to try again.

#### Scenario: Order
- **GIVEN** *Zoe* and *Ana* are active and *Bruno* is inactive
- **WHEN** *Empleados* is shown
- **THEN** the order is *Ana*, *Zoe*, *Bruno*

#### Scenario: Form keeps what was typed
- **WHEN** a save is refused
- **THEN** the form stays open with everything typed and the error at its field

#### Scenario: Double click on save
- **WHEN** someone double-clicks the button that creates an employee
- **THEN** exactly one employee is created

### Requirement: Live employee changes
After every saved change to the employees or the PIN settings, the backend SHALL publish an `access.changed` event without names or PINs in it, and every open window SHALL show the current data. A refused change SHALL NOT publish it.

#### Scenario: Two windows
- **GIVEN** two windows are open
- **WHEN** an employee is added in one
- **THEN** the other offers the new name without a reload

#### Scenario: Refused change
- **WHEN** a change is refused
- **THEN** no `access.changed` event is published

### Requirement: Unknown employee
A request naming an employee that doesn't exist SHALL be refused with `employee_not_found` and SHALL change nothing.

#### Scenario: Employee that doesn't exist
- **WHEN** a request changes employee 999 and there is none
- **THEN** the response is 404 with `employee_not_found`
