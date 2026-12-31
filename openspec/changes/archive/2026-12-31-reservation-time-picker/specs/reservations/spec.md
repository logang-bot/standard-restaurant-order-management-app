# Spec Delta

## ADDED Requirements

### Requirement: Choose the time from a list
The form of a reservation SHALL let the user choose the time from a list, opened with a button in the field of the time. A chosen time SHALL be the same as a typed one in everything that follows. The list SHALL close once a time is chosen, and SHALL show which one the field has, if it is there. Any time SHALL still be able to be typed.

#### Scenario: Two clicks
- **GIVEN** the user opened *Nueva reserva* on 21 December
- **WHEN** they open the list and choose 20:00
- **THEN** the list closes, the field says *20:00*, the form says *lunes 21 de diciembre, 20:00 · Cena*, and a table is suggested

#### Scenario: Instead of a wrong one
- **GIVEN** the field says that no reservations are taken at 08:00
- **WHEN** the user chooses 20:00 from the list
- **THEN** the error goes away, and the reservation can be saved

#### Scenario: Between two of the list
- **WHEN** the user types *2015* and opens the list
- **THEN** no time of the list is shown as chosen, and leaving the list keeps 20:15

#### Scenario: Changing a reservation
- **GIVEN** *Carla* has a reservation at 20:00
- **WHEN** the user opens it to change it, and opens the list
- **THEN** 20:00 is shown as chosen, and another one can be chosen

### Requirement: Times of the list
The list SHALL have every hour and half hour when the chosen day takes reservations, under *Almuerzo* and *Cena* and in the order of the business day. The end of a shift SHALL NOT be one, and a shift that is off SHALL NOT be there. While there is no time to choose, the list SHALL NOT open.

#### Scenario: Usual hours
- **GIVEN** the day has the usual hours, from 11:00 to 16:00 and from 18:00 to 23:00
- **WHEN** the user opens the list
- **THEN** *Almuerzo* goes from 11:00 to 15:30 and *Cena* from 18:00 to 22:30

#### Scenario: A day with its own hours
- **GIVEN** 24 December has only lunch, from 12:00 to 14:00
- **WHEN** the user chooses that day and opens the list
- **THEN** it has 12:00, 12:30, 13:00 and 13:30, and there is no *Cena*

#### Scenario: Start between two half hours
- **GIVEN** lunch starts at 11:15
- **WHEN** the user opens the list
- **THEN** the first time is 11:30, and 11:15 can be typed

#### Scenario: After midnight
- **GIVEN** the business day starts at 04:00 and dinner goes from 18:00 to 01:00
- **WHEN** the user opens the list
- **THEN** 00:00 and 00:30 are the last ones of *Cena*, after 23:30

#### Scenario: Closed day
- **GIVEN** lunch and dinner are off on 25 December
- **WHEN** the user chooses that day
- **THEN** the button of the list is disabled, and the form says that no reservations are taken that day

### Requirement: The list of times with the keyboard
The list SHALL be usable with only the keyboard. It SHALL open on the time that the field has, or on its first one. The arrows SHALL move by half an hour and by an hour, and Enter SHALL choose. Esc SHALL close only the list, and the focus SHALL then be on its button again.

#### Scenario: Without the mouse
- **GIVEN** the field says *20:00*
- **WHEN** the user opens the list, presses the down arrow and then Enter
- **THEN** the field says *21:00*, and the focus is on the button of the list

#### Scenario: Leaving it
- **GIVEN** the list is open and a name was typed in the form
- **WHEN** the user presses Esc
- **THEN** the list closes, and the form stays open with the name and the time that it had
