# Spec Delta

## ADDED Requirements

### Requirement: Queue order
A manager SHALL be able to choose in *Ajustes*, under *Orden de los pedidos*, how `order-queue` groups the active orders: *Listos primero*, until changed, or *Nuevos primero*. Each choice SHALL show its order of statuses. It SHALL be saved only with its own *Guardar*, without saving or discarding other unsaved settings. The backend SHALL refuse the change without manager access, with `manage_locked`, and any other value with `bad_request`.

#### Scenario: Nobody chose
- **WHEN** the setting was never saved, or what is saved can't be understood
- **THEN** the queue order is *Listos primero*

#### Scenario: New first
- **WHEN** a manager chooses *Nuevos primero*, clicks *Guardar* and goes back to the orders
- **THEN** a message confirmed it, and the *Nuevo* orders are on top

#### Scenario: Not saved
- **WHEN** a manager chooses *Nuevos primero* and leaves without *Guardar*
- **THEN** the queue order is still *Listos primero*

#### Scenario: The duplicate window stays
- **GIVEN** the duplicate window is 10 minutes, and a manager typed 20 without saving it
- **WHEN** they save the queue order
- **THEN** the window is still 10 minutes, and the 20 is still in its field

#### Scenario: PIN-free mode
- **GIVEN** the PIN-free mode is on
- **WHEN** anyone changes the queue order
- **THEN** it is saved without asking for a PIN

#### Scenario: Restoring a backup
- **GIVEN** the queue order was changed after a backup was taken
- **WHEN** that backup is restored
- **THEN** the queue order is the one in the backup
