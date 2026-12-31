# reservations Specification

## Purpose

The reservations that customers make by phone: who comes, on which business day, for lunch or for dinner, at what time and at which tables, so that a table is never promised twice and anyone at the counter can see who is still expected.

## Requirements

### Requirement: Content of a reservation
A reservation SHALL have the customer's name (1 to 40 characters), a phone number, a day, a time and at least one table. It MAY have the number of people (1 to 200) and a note (up to 200 characters). Spaces around the texts SHALL NOT count. It SHALL also keep who took it and when. Anything else SHALL be refused with `bad_request`.

#### Scenario: Typical reservation
- **GIVEN** *Ana* is the current user
- **WHEN** she reserves *Mesa 4* for *Carla*, 70712345, on Saturday 26 December at 20:00 for 6 people, with the note *cumpleaños*
- **THEN** it is saved as *Reservada* with all of that, and says that *Ana* took it

#### Scenario: Without the number of people
- **WHEN** a reservation is sent without a number of people and with one table
- **THEN** it is saved, and it says that the number of people is unknown

#### Scenario: Out of range
- **WHEN** a reservation is sent with 0 or 201 people, a name of 41 characters, or a note of 201
- **THEN** it is refused with `bad_request` and nothing is saved

### Requirement: Phone number
The phone number SHALL be required. It SHALL have up to 20 characters, only digits, spaces and `+ - ( )`, and at least 7 digits. It SHALL be kept as it was typed.

#### Scenario: Accepted numbers
- **WHEN** reservations are sent with *70712345*, *2 241 5566* and *+591 (2) 241-5566*
- **THEN** all are saved, each with its number as it was typed

#### Scenario: Refused numbers
- **WHEN** reservations are sent with an empty number, *7071*, and *Carla*
- **THEN** each is refused with `bad_request`

### Requirement: Day and time of a reservation
The day of a reservation SHALL be a business day, and its time SHALL be a time within it. A time before the business day starts SHALL be the one after midnight, on the next calendar date.

#### Scenario: Evening
- **WHEN** someone reserves for the business day of 26 December at 20:00
- **THEN** the reservation is for 26 December at 20:00

#### Scenario: After midnight
- **GIVEN** dinner goes from 18:00 to 01:00
- **WHEN** someone reserves for the business day of 26 December at 00:30
- **THEN** the reservation is among those of the 26th, after the one at 23:00, and is for 00:30 on 27 December

#### Scenario: Around the start of the business day
- **GIVEN** lunch goes from 04:00 to 16:00 and dinner from 18:00 to 04:00
- **WHEN** someone reserves for the business day of 26 December at 03:59, and another at 04:00
- **THEN** the first is the last one of that day, on 27 December, and the second is the first one, on 26 December

#### Scenario: New year
- **GIVEN** dinner goes from 18:00 to 02:00
- **WHEN** someone reserves for the business day of 31 December 2026 at 01:00
- **THEN** the reservation is for 1 January 2027 at 01:00, and is among those of 31 December

### Requirement: Lunch and dinner
Each reservation SHALL be for *Almuerzo* or *Cena*, decided by its time and the hours of its day. The start of a shift SHALL be part of it and its end SHALL NOT. A time outside both, or in one that is off that day, SHALL be refused with `reservation_outside_hours` and the hours of that day. A reservation SHALL keep its shift until its day or time is changed.

#### Scenario: Decided by the time
- **GIVEN** lunch goes from 11:00 to 16:00 and dinner from 18:00 to 23:00
- **WHEN** reservations are sent for 11:00, 15:59, 18:00 and 22:59
- **THEN** the first two are for *Almuerzo* and the others for *Cena*

#### Scenario: Between lunch and dinner
- **GIVEN** the same hours
- **WHEN** reservations are sent for 10:59, 16:00, 17:00 and 23:00
- **THEN** each is refused with `reservation_outside_hours` and nothing is saved

#### Scenario: Dinner is off that day
- **GIVEN** dinner is off on 24 December
- **WHEN** someone reserves for that day at 20:00
- **THEN** it is refused with `reservation_outside_hours`
- **AND** a reservation for that day at 13:00 is saved

#### Scenario: Lunch next to dinner
- **GIVEN** lunch goes from 11:00 to 17:00 and dinner from 17:00 to 23:00
- **WHEN** someone reserves at 17:00
- **THEN** it is for *Cena*

### Requirement: Hours of a day
A day SHALL have the usual hours of `restaurant-settings`, unless it was given its own. Whoever is working SHALL be able to give a day its own hours, without a PIN: each shift on or off, with its start and end, under the same limits as the usual ones. It SHALL be possible from today to the last day that can be reserved, and to go back to the usual hours. The backend SHALL keep who did it and when.

#### Scenario: No dinner on Christmas Eve
- **GIVEN** *Ana*, a receptionist, is the current user
- **WHEN** she turns dinner off on 24 December
- **THEN** no PIN is asked for, dinner is off that day only, and the day says that *Ana* changed its hours

#### Scenario: Longer dinner for one day
- **WHEN** someone changes dinner on 31 December to go from 18:00 to 03:00
- **THEN** a reservation for that day at 02:30 is saved, and one for the 30th at 02:30 is refused

#### Scenario: Usual hours changed later
- **GIVEN** 24 December has its own hours
- **WHEN** a manager changes the usual ones
- **THEN** 24 December keeps its own, and the days without any have the new ones

#### Scenario: Back to the usual hours
- **GIVEN** 24 December has dinner off
- **WHEN** someone goes back to the usual hours on that day
- **THEN** dinner can be reserved again, and who did each change is still kept

#### Scenario: Past day
- **GIVEN** it is 04:00 on 21 December
- **WHEN** a request changes the hours of the 20th
- **THEN** it is refused with `bad_request`

#### Scenario: Hours that aren't valid
- **WHEN** a request gives a day a lunch that ends before it starts, or that overlaps with dinner
- **THEN** it is refused with `bad_request` and the day keeps the hours it had

### Requirement: New hours never cancel a reservation
Changing the hours of a day, or the usual ones, SHALL leave every reservation as it is. If some that are *Reservada*, from today on, would no longer be within the hours of their shift, the change SHALL first be refused with `hours_leave_reservations_out`, how many they are and the first day. It SHALL be saved once the user confirms that number.

#### Scenario: Dinner with reservations
- **GIVEN** 24 December has 3 reservations for dinner
- **WHEN** someone turns dinner off on that day
- **THEN** the app says that 3 reservations are left out, and nothing changes until they confirm
- **AND** after confirming, dinner is off and the 3 are still *Reservada* with their tables

#### Scenario: Another one arrives meanwhile
- **GIVEN** someone was told that 3 reservations are left out
- **WHEN** another window takes a fourth for that dinner, and then the first one confirms
- **THEN** it says that they are 4, and nothing changes until that is confirmed

#### Scenario: Already left out before
- **GIVEN** dinner is off on the 24th with 3 reservations left out
- **WHEN** someone changes the lunch of that day without leaving any other out
- **THEN** it is saved without asking

#### Scenario: Only cancelled ones
- **GIVEN** the reservations for dinner on the 24th are *Cancelada* or *No vino*
- **WHEN** someone turns dinner off
- **THEN** it is saved without asking

#### Scenario: What a reservation left out can still do
- **GIVEN** a reservation is outside the hours of its day
- **WHEN** it is moved to *Llegó*, cancelled, or its note is changed
- **THEN** it is saved
- **AND** changing its time to another one outside the hours is refused with `reservation_outside_hours`

### Requirement: Days that can be reserved
A reservation SHALL be for the current business day or one of the next 365. When one is taken or changed for any other day, it SHALL be refused with `bad_request`. A time that has already passed today SHALL be accepted.

#### Scenario: Yesterday
- **GIVEN** it is 04:00 on 21 December
- **WHEN** a reservation is sent for the business day of the 20th
- **THEN** it is refused with `bad_request`

#### Scenario: Before the business day ends
- **GIVEN** it is 03:59 on 21 December
- **WHEN** a reservation is sent for the business day of the 20th
- **THEN** it is saved

#### Scenario: Too far away
- **WHEN** reservations are sent for 365 and 366 days from today
- **THEN** the first one is saved and the second one is refused with `bad_request`

#### Scenario: Time already passed
- **GIVEN** it is 20:15
- **WHEN** a reservation is sent for today at 20:00
- **THEN** it is saved

### Requirement: Tables of a reservation
A reservation SHALL have from 1 to 20 different tables. One that is hidden, or that another reservation holds for that day and shift, SHALL be refused with `reservation_table_unavailable`, naming which ones. The seats of its tables SHALL NOT limit the number of people.

#### Scenario: Two tables
- **WHEN** someone reserves *Mesa 4* and *Mesa 5* for 12 people
- **THEN** the reservation holds both

#### Scenario: Without a table
- **WHEN** a reservation is sent without tables, or with the same table twice
- **THEN** it is refused with `bad_request`

#### Scenario: More people than seats
- **WHEN** someone reserves *Mesa 1*, of 4 seats, for 6 people
- **THEN** it is saved

#### Scenario: Hidden meanwhile
- **GIVEN** a manager hid *Mesa 9* while the form was open
- **WHEN** a reservation of *Mesa 9* is sent
- **THEN** it is refused with `reservation_table_unavailable`

### Requirement: One reservation for each table, day and shift
A table SHALL be held for the whole lunch or the whole dinner of a business day by at most one reservation that is *Reservada* or *Llegó*. *No vino* and *Cancelada* SHALL NOT hold any. This SHALL be so whichever window sends the requests, and also when two arrive together.

#### Scenario: Lunch and dinner
- **GIVEN** *Mesa 4* is reserved on the 26th at 12:30
- **WHEN** someone reserves it for the 26th at 20:00
- **THEN** it is saved, and both reservations hold *Mesa 4*

#### Scenario: Another time of the same dinner
- **GIVEN** *Mesa 4* is reserved on the 26th at 19:00
- **WHEN** someone reserves it for the 26th at 22:00
- **THEN** it is refused with `reservation_table_unavailable`, and the first reservation doesn't change

#### Scenario: Two at the same moment
- **WHEN** two windows reserve *Mesa 4* for the same dinner at the same moment
- **THEN** one is saved and the other is refused with `reservation_table_unavailable`

#### Scenario: One table of two is taken
- **GIVEN** *Mesa 5* is reserved for dinner on the 26th
- **WHEN** someone reserves *Mesa 4* and *Mesa 5* for that dinner
- **THEN** it is refused, the refusal names only *Mesa 5*, and *Mesa 4* is still available

#### Scenario: After a cancellation
- **GIVEN** the reservation of *Mesa 4* for dinner on the 26th was cancelled
- **WHEN** someone reserves it for that dinner
- **THEN** it is saved

#### Scenario: Across midnight
- **GIVEN** dinner goes from 18:00 to 01:00, and *Mesa 4* is reserved for the business day of the 26th at 00:30, which is 27 December
- **WHEN** someone reserves it for the business day of the 27th at 20:00
- **THEN** it is saved

### Requirement: A reservation is saved once
Each new reservation SHALL carry a key made when its form opens. Sending the same reservation again with the same key SHALL save nothing and SHALL give the one that was saved, also if it was changed since.

#### Scenario: The answer was lost
- **GIVEN** a reservation was saved, but the answer never reached the window
- **WHEN** the same request is sent again
- **THEN** it succeeds with that reservation, and there is only one

#### Scenario: Double click
- **WHEN** the user double-clicks *Reservar*
- **THEN** there is one reservation

### Requirement: Same reservation key with other content
A new reservation whose key belongs to a saved one with other content SHALL be refused with `reservation_key_used` and that reservation. The form SHALL then say that it had been saved, and go on as a change to it.

#### Scenario: Changed after a lost answer
- **GIVEN** a reservation for 20:00 was saved, but the answer never reached the window
- **WHEN** the user changes the time to 21:00 and saves
- **THEN** the form says that the reservation was already saved, and saving again changes it to 21:00
- **AND** there is only one reservation

### Requirement: Change a reservation
Everything the user typed in a reservation SHALL be changeable while it is *Reservada*, its tables included. The result SHALL obey the same rules as a new one. It SHALL keep who took it and when. With any other status, a change SHALL be refused with `reservation_not_editable`.

#### Scenario: Another day
- **GIVEN** *Carla* has *Mesa 4* on the 26th
- **WHEN** her reservation is changed to the 27th
- **THEN** *Mesa 4* is available on the 26th and held on the 27th

#### Scenario: The other day has no place
- **GIVEN** *Carla* has *Mesa 4* on the 26th, and *Mesa 4* is also reserved on the 27th
- **WHEN** her reservation is changed to the 27th with the same table
- **THEN** it is refused with `reservation_table_unavailable`, and she still has it on the 26th

#### Scenario: Same shift
- **WHEN** a reservation is changed from 20:00 to 21:00
- **THEN** it is saved with the tables that it already held

#### Scenario: From lunch to dinner
- **GIVEN** *Carla* has *Mesa 4* on the 26th at 13:00, and *Mesa 4* is also reserved at 20:00
- **WHEN** her reservation is changed to 21:00 with the same table
- **THEN** it is refused with `reservation_table_unavailable`, and she still has it at 13:00

#### Scenario: Already arrived
- **GIVEN** a reservation is *Llegó*
- **WHEN** a request changes its note
- **THEN** it is refused with `reservation_not_editable`

### Requirement: Changes to a reservation don't overwrite each other
A change SHALL say which version of the reservation it started from. It SHALL be refused with `reservation_changed` and the reservation as it is now if it was changed since, unless it already is as the change asks. A change that leaves everything as it is SHALL succeed without a new version.

#### Scenario: Two windows
- **GIVEN** two windows have the form of the same reservation open
- **WHEN** the first saves another time and then the second saves another note
- **THEN** the second is refused with `reservation_changed`, and the reservation has the new time and the old note

#### Scenario: The answer to a change was lost
- **GIVEN** a reservation was changed from 20:00 to 21:00, but the answer never reached the window
- **WHEN** the same change is sent again, with the version it started from
- **THEN** it succeeds with the reservation at 21:00, and nothing is added to its history

#### Scenario: More changes after a lost answer
- **GIVEN** a reservation was changed to 21:00, but the answer never reached the window
- **WHEN** the user also adds a note and saves
- **THEN** the form says that it was already saved, and saving again adds the note to the reservation at 21:00

#### Scenario: Nothing changed
- **WHEN** a reservation is saved without changing anything
- **THEN** it succeeds, and nothing is added to its history

### Requirement: Statuses of a reservation
A reservation SHALL start as *Reservada* and SHALL be able to go to *Llegó*, *No vino* or *Cancelada*. A request SHALL say the status it should have. Asking for the one it already has SHALL succeed and change nothing. Any other step SHALL be refused with `reservation_status_changed`.

#### Scenario: The customer arrives
- **WHEN** a reservation of today is moved to *Llegó*
- **THEN** it is *Llegó*, and its tables are still held for the rest of that lunch or dinner

#### Scenario: Nobody came
- **WHEN** a reservation of today is moved to *No vino*
- **THEN** its tables can be reserved again for that lunch or dinner

#### Scenario: Cancelled in another window
- **GIVEN** a reservation was cancelled in one window
- **WHEN** another window moves it to *Llegó*
- **THEN** it is refused with `reservation_status_changed`, and it is still *Cancelada*

#### Scenario: Never marked
- **GIVEN** nobody marked a reservation of the 20th
- **WHEN** the business day of the 21st starts
- **THEN** it is still *Reservada* among those of the 20th, and it can still be moved to any of the three

### Requirement: Not before its day
*Llegó* and *No vino* SHALL be refused with `bad_request` before the business day of the reservation starts. *Cancelada* SHALL be accepted on any day.

#### Scenario: Reservation of tomorrow
- **WHEN** a reservation of tomorrow is moved to *Llegó*
- **THEN** it is refused with `bad_request`

#### Scenario: Cancelled in advance
- **WHEN** a reservation of next week is cancelled
- **THEN** it is *Cancelada*, and its tables are available for that lunch or dinner

### Requirement: Late arrival
A reservation marked *No vino* SHALL be able to go to *Llegó* during its business day, if its tables are still available. Otherwise it SHALL be refused with `reservation_table_unavailable`.

#### Scenario: One hour late
- **GIVEN** *Carla* was marked *No vino* at 20:40, and nobody reserved *Mesa 4* since
- **WHEN** she arrives at 21:10 and is marked *Llegó*
- **THEN** her reservation is *Llegó* and holds *Mesa 4* again

#### Scenario: The table was given away
- **GIVEN** *Carla* was marked *No vino*, and *Mesa 4* was then reserved for *Luis* for the same dinner
- **WHEN** she is marked *Llegó*
- **THEN** it is refused with `reservation_table_unavailable`, and *Mesa 4* is still for *Luis*

#### Scenario: The next day
- **WHEN** a reservation of yesterday that is *No vino* is moved to *Llegó*
- **THEN** it is refused with `reservation_status_changed`

### Requirement: Undo the status of a reservation
A change of status SHALL be undoable for 30 seconds, while it is the last thing that happened to the reservation. A request SHALL say which status it undoes. It SHALL be refused with `reservation_status_changed` if something else happened since, and with `reservation_undo_expired` after that time. Undoing the same change again SHALL succeed and change nothing.

#### Scenario: Wrong row
- **GIVEN** a reservation was moved to *No vino* 5 seconds ago
- **WHEN** that is undone
- **THEN** it is *Reservada* and holds its tables again

#### Scenario: Undo a cancellation
- **GIVEN** a reservation was cancelled 10 seconds ago
- **WHEN** that is undone
- **THEN** it is *Reservada*, with everything it had

#### Scenario: Too late
- **WHEN** a request undoes a change of status after 31 seconds
- **THEN** it is refused with `reservation_undo_expired` and nothing changes

#### Scenario: The answer was lost
- **GIVEN** a cancellation was undone, but the answer never reached the window
- **WHEN** the same undo is sent again
- **THEN** it succeeds, and the history has one undo

### Requirement: An undo never takes a table from another reservation
Undoing *No vino* or *Cancelada* SHALL be refused with `reservation_table_unavailable` when one of its tables was reserved or hidden since. The reservation SHALL then stay as it was.

#### Scenario: Reserved meanwhile
- **GIVEN** a reservation of *Mesa 4* was cancelled, and another window reserved *Mesa 4* for the same dinner 10 seconds later
- **WHEN** the cancellation is undone
- **THEN** it is refused with `reservation_table_unavailable`, and the first one is still *Cancelada*

### Requirement: History of a reservation
The backend SHALL keep who did what to a reservation and when: taking it, each change, each status and each undo, with what the reservation said after it. Nothing SHALL be deleted.

#### Scenario: Several people
- **GIVEN** *Ana* took a reservation for 20:00 at *Mesa 4*, *Luis* changed it to 21:00 at *Mesa 5*, and *Ana* marked it *Llegó*
- **WHEN** its history is read from the database
- **THEN** it has the three entries with who, when, the time and the tables of each

#### Scenario: Refused request
- **WHEN** a change is refused
- **THEN** nothing is added to the history

### Requirement: Read the reservations of a day
The backend SHALL give the reservations of a business day by time, whatever their status, and of today when no day is asked for. With them it SHALL give the hours of that day and every table that isn't hidden, with the reservation that holds it for lunch and for dinner. It SHALL NOT need a current user or manager access. A day that isn't valid SHALL be refused with `bad_request`.

#### Scenario: Without a day
- **GIVEN** it is 02:00 on 21 December
- **WHEN** a request reads the reservations without saying a day
- **THEN** it gets those of the 20th

#### Scenario: Which tables are available
- **GIVEN** on the 26th *Mesa 4* is reserved for lunch, the reservation of *Mesa 5* was cancelled, and *Mesa 6* has none
- **WHEN** a request reads the 26th
- **THEN** it says that *Mesa 4* is held for lunch, by which reservation, and not for dinner, and that *Mesa 5* and *Mesa 6* aren't held at all

#### Scenario: Hours of the day
- **GIVEN** the 24th has its own hours and the 25th doesn't
- **WHEN** a request reads each
- **THEN** it gets the hours of each one, and who gave the 24th its own

#### Scenario: Past day
- **WHEN** a request reads a day of last month
- **THEN** it gets its reservations, with the tables they had

#### Scenario: Not a day
- **WHEN** a request reads *2026-02-30*
- **THEN** it is refused with `bad_request`

### Requirement: Search reservations
The backend SHALL find reservations of any day and status by part of the name, ignoring case and accents, or by part of the phone number, ignoring spaces and signs. Those from today on SHALL come first, the soonest first, and then the past ones, the latest first. It SHALL give at most 50 and say when there are more. An empty text SHALL be refused with `bad_request`. It SHALL NOT need a current user.

#### Scenario: Part of the name
- **GIVEN** there are reservations of *José Pérez* and *Carla*
- **WHEN** someone searches *perez*
- **THEN** only the one of *José Pérez* is found

#### Scenario: Phone number written in another way
- **GIVEN** a reservation has the number *+591 (2) 241-5566*
- **WHEN** someone searches *2415566*, and then *241 55*
- **THEN** it is found both times

#### Scenario: Number in a name
- **GIVEN** there is a reservation of *Grupo 12*, and another one with the number *70712345*
- **WHEN** someone searches *12*
- **THEN** both are found

#### Scenario: Order of the results
- **GIVEN** *Carla* has reservations of last week, yesterday, tomorrow and next month
- **WHEN** someone searches *carla*
- **THEN** they come as tomorrow, next month, yesterday and last week

#### Scenario: Before the business day ends
- **GIVEN** it is 02:00 on 21 December, and *Carla* has a reservation on the 20th
- **WHEN** someone searches her name
- **THEN** it counts as one of today

#### Scenario: Cancelled ones
- **WHEN** someone searches the name of a reservation that is *Cancelada*
- **THEN** it is found, and it says that it is *Cancelada*

#### Scenario: Too many
- **GIVEN** 51 reservations match
- **WHEN** someone searches them
- **THEN** 50 are given, and it says that there are more

#### Scenario: Signs that mean something to the database
- **WHEN** someone searches *%* or *_*
- **THEN** only reservations with that sign in the name are found

### Requirement: Live reservation changes
After every saved change to a reservation, to the hours of a day or to the usual ones, the backend SHALL publish one `reservations.changed` event, and every open window SHALL show it. A refusal, or a request that changed nothing, SHALL NOT publish it. The event SHALL NOT carry the customer's name or phone number.

#### Scenario: Two windows
- **GIVEN** two windows show the reservations of today
- **WHEN** one is moved to *Llegó* in the first
- **THEN** the second shows it as *Llegó* without a reload

#### Scenario: Hours changed while a form is open
- **GIVEN** a window has the form of a reservation open for 24 December at 20:00
- **WHEN** another window turns dinner off on that day
- **THEN** the form says that dinner is off that day, and what was typed is still there

#### Scenario: New business day
- **GIVEN** *Reservas* is on today
- **WHEN** 04:00 passes
- **THEN** it shows the new day's reservations by itself

### Requirement: Customers' data stays out of the log
The backend SHALL NOT write the name, phone number or note of a reservation, nor what is searched, to the log, at any level.

#### Scenario: Reservation taken and refused
- **WHEN** a reservation is saved, another one is refused, and a name is searched, with the most detailed log
- **THEN** none of their names, numbers or notes, nor the text of the search, is in the log

### Requirement: Unknown reservation
A request naming a reservation that doesn't exist SHALL be refused with status 404 and code `reservation_not_found`. One naming a table that doesn't exist SHALL be refused with `table_not_found`. Neither SHALL change anything.

#### Scenario: Reservation that doesn't exist
- **WHEN** a request moves the reservation with ID 999 and there is none
- **THEN** the response is 404 with `reservation_not_found`

### Requirement: Reservas screen
*Reservas* SHALL show the reservations of one business day, today's when it opens. It SHALL have buttons for the day before, the day after and today, and a calendar that goes up to the last day that can be reserved. The heading SHALL say the day, how many reservations are *Reservada* or *Llegó*, how many people they add up to, and how many don't say it.

#### Scenario: Totals of the day
- **GIVEN** Saturday the 26th has a reservation of 6 people, one of 2 that arrived, one without a number of people, and a cancelled one of 10
- **WHEN** the user goes to that day
- **THEN** the heading says *sáb 26 dic*, 3 reservations, 8 people, and 1 without a number of people

#### Scenario: Another day while it loads
- **WHEN** the user goes to the next day
- **THEN** the reservations of one day are never shown under the date of another

#### Scenario: Later and past days
- **WHEN** the user opens the calendar
- **THEN** past days can be chosen, and so can later ones up to 365 days from today

#### Scenario: The day can't be loaded
- **WHEN** a day can't be loaded
- **THEN** the screen says so and offers *Reintentar*

### Requirement: Lunch and dinner in the list
The day SHALL have a group for *Almuerzo* and another for *Cena*, each by time and with its hours, how many reservations are *Reservada* or *Llegó*, and how many people they add up to. A shift that is off SHALL say so. It SHALL still show the reservations it has.

#### Scenario: Both shifts
- **GIVEN** the 26th has 2 reservations for lunch, with 7 people, and 3 for dinner, with 12
- **WHEN** the user looks at that day
- **THEN** *Almuerzo* is first with its hours, 2 reservations and 7 people, and *Cena* follows with its hours, 3 and 12

#### Scenario: A shift without reservations
- **WHEN** lunch is on and has no reservations
- **THEN** its group is there and says that there are none

#### Scenario: Dinner off
- **GIVEN** dinner is off on the 24th
- **WHEN** the user looks at that day
- **THEN** *Cena* says that no reservations are taken

### Requirement: Change the hours of a day from Reservas
*Reservas* SHALL show whether the day has its own hours, and who changed them, and SHALL have a button to change them. Its form SHALL have a switch, a start and an end for each shift, with the current ones filled in, and *Volver al horario habitual* when the day has its own. It SHALL only be offered from today on.

#### Scenario: Turn dinner off
- **GIVEN** the user is on 24 December
- **WHEN** they open the hours, turn *Cena* off and save
- **THEN** a message confirms it, and the day says that it has its own hours and who changed them

#### Scenario: Reservations left out
- **GIVEN** that dinner has 3 reservations
- **WHEN** the user saves
- **THEN** the form says that 3 reservations are left out, that they aren't cancelled and that those customers should be called, and offers to save anyway or go back

#### Scenario: Wrong hours
- **WHEN** the user saves an end that isn't after its start, a time that can't be understood, or a lunch that ends after dinner starts
- **THEN** nothing is sent, and the error is at the field

#### Scenario: Past day
- **WHEN** the user is on yesterday
- **THEN** the hours can be seen and there is no button to change them

### Requirement: A reservation in the list
Each reservation SHALL show its time, name, people, tables, phone number, note, status and who took it. One after midnight SHALL also show its calendar date. *Cancelada* and *No vino* SHALL stay in their place, in muted text that can still be read. One that is *Reservada*, from today on, and outside the hours of its shift SHALL say *Fuera de horario*.

#### Scenario: After midnight
- **GIVEN** the 26th has a reservation at 00:30
- **WHEN** the user looks at that day
- **THEN** it is after the one at 23:00, and says *00:30* and *dom 27 dic*

#### Scenario: Left out by new hours
- **GIVEN** dinner on the 24th was turned off with 3 reservations
- **WHEN** the user looks at that day
- **THEN** the 3 are under *Cena* and say *Fuera de horario*

#### Scenario: Back within the hours
- **GIVEN** a reservation says *Fuera de horario*
- **WHEN** the day goes back to hours that include it, or its time is changed to one within them
- **THEN** it no longer says so

#### Scenario: Long note
- **WHEN** a reservation has a note of 200 characters
- **THEN** all of it can be read, without sideways scrolling, also in a window of 800 by 600

### Requirement: Search in Reservas
*Reservas* SHALL have a field to search by name or phone number. While it has text, the screen SHALL show what it finds instead of the day, each with its calendar date, whether it is for lunch or dinner, and the same buttons as in its day. One after midnight SHALL also say which night it is. Esc or the button in the field SHALL bring the day back. It SHALL say when nothing matches, when there are more than 50, and when the search failed.

#### Scenario: A customer who doesn't remember the day
- **GIVEN** *Carla* has a reservation on 9 January 2027
- **WHEN** the user searches *carla*, opens her reservation from the results and changes the time
- **THEN** it is saved, and the results show the new time

#### Scenario: Found after midnight
- **GIVEN** *Carla* has a reservation for the business day of 26 December at 00:30
- **WHEN** the user searches *carla*
- **THEN** the result says *dom 27 dic*, *00:30 · Cena* and *noche del sáb 26 dic*

#### Scenario: Back to the day
- **GIVEN** the user was on 26 December and searched something
- **WHEN** they press Esc in the field
- **THEN** the field is empty and the 26th is shown again

#### Scenario: Slow answer
- **WHEN** the answer to *car* arrives after the one to *carla*
- **THEN** the results are still the ones of *carla*

#### Scenario: Taken while searching
- **GIVEN** the user searched something
- **WHEN** they take a new reservation
- **THEN** the search is emptied and the list goes to the day of the new one

### Requirement: Nothing to show in Reservas
A day without reservations SHALL say so. One with lunch and dinner off SHALL say that no reservations are taken that day. While the restaurant has no tables, the screen SHALL say that they are needed first and offer to open *Administrar* on *Mesas*, with the PIN it asks for, and SHALL NOT offer a new reservation.

#### Scenario: Free day
- **WHEN** the user goes to a day without reservations
- **THEN** it says that there are none, and offers *Nueva reserva* if that day can be reserved

#### Scenario: Closed day
- **GIVEN** lunch and dinner are off on 25 December
- **WHEN** the user goes to that day
- **THEN** it says that no reservations are taken that day, and doesn't offer *Nueva reserva*

#### Scenario: No tables
- **GIVEN** no table was created yet
- **WHEN** *Ana*, a receptionist, opens *Reservas*
- **THEN** it says that a manager has to add the tables first, and its button asks for a manager's PIN and opens *Mesas*

### Requirement: Form of a reservation
*Nueva reserva* SHALL open a form with the day in view, or today when that one is past. It SHALL say the chosen date in full with its day of the week, the time and whether it is lunch or dinner, and the calendar date when it is after midnight, so that it can be read back to the customer. It SHALL accept times such as *20:00*, *2000* and *20*, and SHALL say when the time has already passed today, without stopping it.

#### Scenario: Read back
- **WHEN** the user chooses 26 December and types *20*
- **THEN** the form says *sábado 26 de diciembre, 20:00 · Cena*

#### Scenario: After midnight
- **GIVEN** dinner goes from 18:00 to 01:00
- **WHEN** the user chooses 26 December and types *00:30*
- **THEN** the form says *domingo 27 de diciembre, 00:30 · Cena*, and that it is the night of Saturday

#### Scenario: Something is missing
- **WHEN** the user saves without a name, a valid phone number, a time or a table
- **THEN** nothing is sent, each of those fields says what is missing, and the first one gets the focus

#### Scenario: Time already passed
- **GIVEN** it is 20:15
- **WHEN** the user types *20* for today
- **THEN** the form says that this time has already passed, and the reservation can still be saved

#### Scenario: Saved
- **WHEN** the reservation is saved
- **THEN** the form closes, the list goes to its day, and the reservation is in view and marked for a moment

### Requirement: The form saves what it reads back
The form SHALL NOT save another time than the one it said while the user typed. A text that can be two times SHALL NOT be taken as either.

#### Scenario: A time that can be two
- **GIVEN** dinner goes from 18:00 to 02:00
- **WHEN** the user types *130*, which can be 1:30 or 13:00 without its last digit, and saves
- **THEN** nothing is sent, and the field asks for a time such as *20:00*

### Requirement: Phone number in the form
Any kind of space in a phone number that is typed or pasted SHALL be sent as a normal one.

#### Scenario: Pasted from a web page
- **WHEN** the user pastes *+591 70712345* with a space that doesn't break, and saves
- **THEN** it is saved with a normal space

### Requirement: Time outside the hours in the form
When the typed time is outside lunch and dinner of the chosen day, the form SHALL say so at the field, with the hours of that day, and SHALL NOT send the reservation. A reservation that is being changed SHALL be able to keep its day and time even so.

#### Scenario: Morning by mistake
- **GIVEN** the day has the usual hours, from 11:00 to 16:00 and from 18:00 to 23:00
- **WHEN** the user types *8*, meaning eight in the evening
- **THEN** the form says that no reservations are taken at 08:00, and says both hours

#### Scenario: Closed day
- **GIVEN** lunch and dinner are off on 25 December
- **WHEN** the user chooses that day in the form
- **THEN** it says that no reservations are taken that day, and another day can be chosen

#### Scenario: Only the note
- **GIVEN** a reservation says *Fuera de horario*
- **WHEN** the user changes only its note and saves
- **THEN** it is saved with the same day, time and tables

### Requirement: Choose the tables
Once the day and time are valid, the form SHALL offer, under *Mesas sin reserva*, only the tables that no other reservation holds for that lunch or dinner, in the manager's order and with their seats. Any number of them SHALL be choosable. When the chosen ones have fewer seats than people, it SHALL say how many are missing, without stopping the reservation.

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

### Requirement: Suggested table
Until the user chooses a table, a new reservation with a valid time SHALL have one chosen: the available one with the fewest seats where everyone fits, and between equals the first in the manager's order. Without a number of people, it SHALL be the first available one. When none is large enough, none SHALL be chosen. The suggestion SHALL follow the day, the time and the number of people, and SHALL never replace what the user chose.

#### Scenario: Fits best
- **GIVEN** *Mesa 1* has 4 seats, *Mesa 2* has 8 and *Mesa 3* has 6, all available
- **WHEN** the user types 5 people
- **THEN** *Mesa 3* is chosen

#### Scenario: The customer didn't say how many
- **WHEN** the number of people is empty
- **THEN** one table is chosen, the first available one

#### Scenario: Nobody fits at one table
- **GIVEN** the largest available table has 8 seats
- **WHEN** the user types 12 people
- **THEN** no table is chosen, and the form says to choose more than one

#### Scenario: Already chosen by the user
- **GIVEN** the user chose *Mesa 2* themselves
- **WHEN** they change the number of people from 5 to 3
- **THEN** *Mesa 2* is still the one chosen

### Requirement: No table left
When every table is held for the chosen lunch or dinner, the form SHALL say so and SHALL NOT let the reservation be saved until another day or time with a table is chosen.

#### Scenario: Full dinner
- **GIVEN** all the tables are reserved for dinner on the 26th
- **WHEN** the user chooses that day at 20:00
- **THEN** the form says that no table is left for that dinner, and *Reservar* sends nothing

#### Scenario: Room at lunch
- **GIVEN** the same day has tables left for lunch
- **WHEN** the user changes the time to 13:00
- **THEN** those tables are offered, and the reservation can be saved

### Requirement: The form follows what happens meanwhile
While the form is open, it SHALL show the tables as they are now. If a chosen one stops being available, it SHALL no longer be chosen and the form SHALL say which one it was. When a save is refused or fails, what was typed SHALL stay, with the reason.

#### Scenario: Taken by another window
- **GIVEN** *Mesa 4* is chosen in the form
- **WHEN** another window reserves it for the same dinner
- **THEN** the form says that *Mesa 4* was just reserved, and the rest of what was typed is still there

#### Scenario: The backend can't be reached
- **WHEN** the user saves and no answer arrives
- **THEN** the form is still open with everything typed and says that the reservation may not have been saved
- **AND** saving again never makes two

#### Scenario: Saved without an answer
- **GIVEN** *Terraza* was the last table for that dinner, and the reservation was saved, but the answer never arrived
- **WHEN** the tables load again
- **THEN** *Terraza* is still chosen, without a warning, and saving again gives the reservation that was saved

#### Scenario: Changed in another window
- **GIVEN** the form of a reservation is open
- **WHEN** another window changes or cancels it, and the user saves
- **THEN** nothing is saved, and the form says that the reservation changed and only offers to close

### Requirement: Mark what happened
A reservation that is *Reservada* SHALL have *Llegó* and a **⋯** with *Cambiar*, *No vino* and *Cancelar reserva*. *Llegó* and *No vino* SHALL only be there once its business day has started, and *Cambiar* until that day ends. One that is *No vino* SHALL have *Llegó* during its day. None SHALL ask for a confirmation or a PIN. A double click SHALL count as one.

#### Scenario: Llegó
- **GIVEN** *Luis*, a receptionist, is the current user
- **WHEN** he clicks *Llegó* on a reservation of today
- **THEN** it is *Llegó*, and no PIN was asked for

#### Scenario: Reservation of another day
- **WHEN** the user looks at a reservation of tomorrow
- **THEN** it only offers *Cambiar* and *Cancelar reserva*

#### Scenario: Double click
- **WHEN** the user double-clicks *Llegó*
- **THEN** the reservation is *Llegó* and no order was started

### Requirement: Undo from Reservas
After each change of status, a message SHALL say what was done and offer *Deshacer* for 5 seconds. A newer one SHALL take its place. It SHALL go away if the reservation changes again. If the undo is refused, a message SHALL say why.

#### Scenario: Cancelled by mistake
- **WHEN** the user cancels the reservation of *Carla* and clicks *Deshacer* within 5 seconds
- **THEN** it is *Reservada* again with its tables

#### Scenario: Reduced motion
- **GIVEN** the system asks for reduced motion
- **WHEN** the message appears
- **THEN** nothing moves, and the button says how many seconds are left

### Requirement: Start the order of an arrival
A reservation of today that is *Llegó* SHALL have *Empezar pedido*. It SHALL open the order view with a new order that has the customer's name, for here. It SHALL NOT register anything, and SHALL NOT change the reservation.

#### Scenario: Start the order
- **GIVEN** *Carla* has arrived and the order bar is empty
- **WHEN** the user clicks *Empezar pedido* on her reservation
- **THEN** the order view opens, the bar has *Carla* as the customer and no dishes, and dishes can be added at once

#### Scenario: Reservation of a past day
- **WHEN** the user looks at a reservation of yesterday that is *Llegó*
- **THEN** it doesn't have *Empezar pedido*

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
