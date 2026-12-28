# Spec Delta

## MODIFIED Requirements

### Requirement: Choose the tables
Once the day and time are valid, the form SHALL offer, under *Mesas sin reserva*, only the tables that no other reservation holds for that lunch or dinner, in the manager's order and with their seats. Any number of them SHALL be choosable. When the chosen ones have fewer seats than people, it SHALL say how many are missing, without stopping the reservation. On the plan (`floor-plan`), the others SHALL be shown as reserved, and SHALL NOT be choosable.

#### Scenario: Before the time
- **WHEN** the form opens and no time was typed
- **THEN** no table is offered, and it says to type the time first

#### Scenario: Only the available ones
- **GIVEN** *Mesa 4* is reserved for dinner on the 26th
- **WHEN** the user types 20:00 for that day, and then 13:00
- **THEN** *Mesa 4* isn't offered at first, and is offered after the change

#### Scenario: Large group
- **GIVEN** *Mesa 4* and *Mesa 5* have 6 seats each
- **WHEN** the user types 12 people and chooses *Mesa 4*
- **THEN** the form says that 6 seats are missing, and after also choosing *Mesa 5* it says that everyone fits

#### Scenario: Changing a reservation
- **GIVEN** *Carla* has *Mesa 4* on the 26th
- **WHEN** the user opens her reservation to change it
- **THEN** *Mesa 4* is offered and chosen

#### Scenario: Another day or shift
- **GIVEN** the user chose *Mesa 4* for lunch, and it is reserved for dinner
- **WHEN** they change the time to 20:00
- **THEN** *Mesa 4* is no longer chosen nor offered, and the form says so

#### Scenario: On the plan
- **GIVEN** the form shows the plan, and *Mesa 4* is on it and reserved for dinner on the 26th
- **WHEN** the user types 20:00 for that day
- **THEN** *Mesa 4* is in its place, shown as reserved, and can't be chosen
