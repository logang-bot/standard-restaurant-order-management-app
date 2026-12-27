# Spec Delta

## MODIFIED Requirements

### Requirement: Sold out for the business day
A manager SHALL be able to mark an item sold out, or available again, with one click in the item list. Anyone who is working SHALL be able to do the same from the order view, without a PIN. A mark SHALL count only during the business day it was made and SHALL end by itself when the next one starts, whether or not the app was running.

#### Scenario: Mark sold out
- **WHEN** a manager switches an item from *Disponible* to *Agotado*
- **THEN** the item shows *Agotado*, and still does after restarting the app on the same business day

#### Scenario: Available again the same day
- **GIVEN** an item sold out today
- **WHEN** a manager switches it back
- **THEN** it shows *Disponible*

#### Scenario: After midnight, before the day ends
- **GIVEN** an item marked sold out at 23:00
- **WHEN** it is 03:59
- **THEN** it is still sold out

#### Scenario: Marked after midnight
- **GIVEN** an item marked sold out at 01:00
- **WHEN** it is 04:00 on the same calendar day
- **THEN** it is available

#### Scenario: Laptop off overnight
- **GIVEN** an item marked sold out, and the laptop then turned off
- **WHEN** the app opens after the next business day started
- **THEN** the item is available without anyone doing anything

#### Scenario: App left open overnight
- **GIVEN** the item list is open and shows an item as *Agotado*
- **WHEN** the next business day starts
- **THEN** the list shows it as *Disponible* within two minutes, without a reload

#### Scenario: Marked from the order view
- **GIVEN** *Ana*, a receptionist, is the current user
- **WHEN** she marks *Chairo* sold out from its tile
- **THEN** the item list in Administrar shows it as *Agotado*, and the mark ends when the next business day starts
