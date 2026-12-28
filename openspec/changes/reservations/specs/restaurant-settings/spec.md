# Spec Delta

## ADDED Requirements

### Requirement: Usual hours of the reservations
The restaurant SHALL have usual hours for *Almuerzo* and for *Cena*, each with a switch, a start and an end. Until they are changed, both SHALL be on, from 11:00 to 16:00 and from 18:00 to 23:00. A shift SHALL end after it starts, within the same business day, so an end can be up to 04:00 of the next date. While both are on, lunch SHALL end before dinner starts, or at the same time. Anything else SHALL be refused with `bad_request`.

#### Scenario: Nobody changed them
- **WHEN** the hours were never saved, or what is saved can't be understood
- **THEN** lunch goes from 11:00 to 16:00 and dinner from 18:00 to 23:00, both on

#### Scenario: Dinner after midnight
- **WHEN** a manager saves dinner from 19:00 to 01:00, and then from 19:00 to 04:00
- **THEN** both are saved, and dinner ends on the next date

#### Scenario: Limits
- **WHEN** requests save lunch from 16:00 to 11:00, lunch from 12:00 to 12:00, dinner from 19:00 to 04:01, and lunch until 19:00 with dinner from 18:00
- **THEN** each is refused with `bad_request`, and the hours from before stay

#### Scenario: One right after the other
- **WHEN** a manager saves lunch until 17:00 and dinner from 17:00
- **THEN** it is saved

#### Scenario: One of them off
- **GIVEN** the restaurant doesn't serve dinner
- **WHEN** a manager turns *Cena* off and saves lunch until 20:00
- **THEN** it is saved, and no day without its own hours takes reservations for dinner

### Requirement: Change the usual hours of the reservations
A manager SHALL be able to change the usual hours in *Ajustes*, under *Horario de reservas*, saved together and only with their own *Guardar*, without saving or discarding other unsaved settings. The backend SHALL refuse the change without manager access, with `manage_locked`. The hours of a shift that is off SHALL be kept for when it is turned on again.

#### Scenario: Longer lunch
- **WHEN** a manager changes the end of lunch to 17:00 and clicks *Guardar*
- **THEN** a message confirms it, and a reservation at 16:30 is taken on any day without its own hours

#### Scenario: Reservations left out
- **GIVEN** there are 4 reservations between 15:00 and 16:00 on days with the usual hours, the first one on 26 December
- **WHEN** a manager changes the end of lunch to 15:00 and clicks *Guardar*
- **THEN** it says that 4 reservations are left out, the first on *sáb 26 dic*, that they aren't cancelled, and nothing changes until they confirm

#### Scenario: Wrong time
- **WHEN** a manager saves a time that can't be understood, or a lunch that ends after dinner starts
- **THEN** nothing is saved, and the error is at the field

#### Scenario: Other unsaved settings
- **GIVEN** a manager typed another restaurant name without saving it
- **WHEN** they save the hours
- **THEN** the saved name is still the old one, and the new one is still in its field

#### Scenario: Off and on again
- **GIVEN** dinner goes from 19:00 to 01:00
- **WHEN** a manager turns it off, saves, turns it on and saves
- **THEN** it goes from 19:00 to 01:00

#### Scenario: PIN-free mode
- **GIVEN** the PIN-free mode is on
- **WHEN** anyone changes the usual hours
- **THEN** they are saved without asking for a PIN

#### Scenario: Restoring a backup
- **GIVEN** the usual hours and the hours of one day were changed after a backup was taken
- **WHEN** that backup is restored
- **THEN** both are the ones in the backup
