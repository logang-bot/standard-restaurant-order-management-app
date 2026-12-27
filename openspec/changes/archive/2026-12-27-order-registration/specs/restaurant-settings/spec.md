# Spec Delta

## ADDED Requirements

### Requirement: Duplicate-check window
A manager SHALL be able to set in *Ajustes* for how many minutes a registered order counts for the duplicate warning: a whole number from 1 to 60, 15 until changed. It SHALL be saved only with its own *Guardar*, without saving or discarding other unsaved settings. The backend SHALL refuse the change without manager access, with `manage_locked`, and any other value with `bad_request`.

#### Scenario: Shorter window
- **GIVEN** #8 was registered for *Carla* 12 minutes ago
- **WHEN** a manager changes the window from 15 to 10 minutes, and another order for *Carla* is registered
- **THEN** it is saved without a warning

#### Scenario: Out of range
- **WHEN** a manager saves 0, 61, 1,5, a text or nothing
- **THEN** nothing is saved, and the error is shown at the field

#### Scenario: PIN-free mode
- **GIVEN** the PIN-free mode is on
- **WHEN** anyone changes the window
- **THEN** it is saved without asking for a PIN

#### Scenario: Restoring a backup
- **GIVEN** the window was changed after a backup was taken
- **WHEN** that backup is restored
- **THEN** the window is the one in the backup
