# Spec Delta

## ADDED Requirements

### Requirement: Dialogs open from their button
Every dialog of the app SHALL grow out of the control that opened it, and SHALL shrink back into it when it closes. One that nobody opened with a control SHALL grow from the middle of the window. Neither SHALL delay anything: what the dialog has can be used from the start, and what is behind it from the moment it closes. With reduced motion, dialogs SHALL appear and go away at once.

#### Scenario: Open
- **WHEN** the user clicks *Nueva reserva*
- **THEN** the form grows out of that button until it is in its place

#### Scenario: Close
- **GIVEN** the form was opened with *Nueva reserva*
- **WHEN** the user saves it, clicks *Volver* or presses Esc
- **THEN** the form shrinks into *Nueva reserva*

#### Scenario: From a menu
- **WHEN** the user taps **⋯** on an order and then *Ver ticket*
- **THEN** the ticket grows out of *Ver ticket*, and goes back there when it closes, although the menu is no longer in view

#### Scenario: With the keyboard
- **GIVEN** the focus is on *Nueva reserva*
- **WHEN** the user presses Enter
- **THEN** the form grows out of that button

#### Scenario: Nobody opened it
- **WHEN** the app opens and asks *¿Quién está atendiendo?*
- **THEN** the question grows from the middle of the window

#### Scenario: One after another
- **WHEN** the user confirms a question that then asks for a manager's PIN
- **THEN** the PIN pad opens, and the question isn't seen leaving on top of it

#### Scenario: Used while it closes
- **WHEN** the user presses Esc in a dialog and clicks a button behind it right away
- **THEN** that button does what it does

#### Scenario: Reduced motion
- **GIVEN** the operating system's reduce-motion setting is on
- **WHEN** a dialog opens or closes
- **THEN** it appears or goes away at once
