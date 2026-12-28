# Tasks

## 1. The screens in the design project

- [x] 1.1 Draw, in the design project in Claude and in light and dark: *Reservas* with lunch and dinner, with one of them off, on a closed day, with reservations *Fuera de horario*, without reservations, without tables, after a load that failed, and with a search that finds and one that doesn't; the hours of a day, also when they leave reservations out; the form when it opens, with a large group, with a full dinner, with a time outside the hours, with errors and changing a reservation; *Horario de reservas* in *Ajustes*; *Administrar → Mesas* with tables, without any, and its form; and the header with the new button. Join them in the *Prototype* board; verify that each state of the `reservations`, `restaurant-settings` and `dining-tables` specs that has a look of its own is there
- [x] 1.2 Show them to the user and write what changes into the specs and design of this change; verify that the user has accepted the screens before group 4 starts

## 2. Shared pieces, without changing what they do

- [x] 2.1 Move the backend pieces of design §6 (`columns.rs`, `change.rs`, `placing.rs`, `text.rs`); verify that every Rust test passes without being changed
- [x] 2.2 Move the frontend pieces of design §6 (`answer.ts`, `useSettled.ts`, the search field, `components/dates/`, `components/notices/`, the texts of the calendar) and add `reload` to `useAnswer`; verify that every Vitest test passes with only its imports changed, plus a new test of `reload` that waits for the answer
- [x] 2.3 Give `DayPicker` and the day buttons a last day; verify with React Testing Library tests: later days chosen up to the last one with the mouse and the keyboard, the ones after it disabled, the months before and after, and *Talonarios* still stopping at today

## 3. Tables in the backend (`dining-tables`, `access-control`)

- [x] 3.1 Write migration 6 as in design §1 and register it; verify with Rust tests: a version 5 database with menu, employees, orders and settings keeps all of it, the new tables are empty, a new database still counts as empty and one with a single table doesn't, and the database refuses two active tables with the same name, 0 and 51 seats, an unknown status or shift, and two rows that hold the same table on the same day and shift, but not one for lunch and one for dinner
- [x] 3.2 Write `dining_tables.rs`: create, change, hide, show, move and read; verify with Rust tests: names of 20 and 21 characters and of only spaces, seats of 0, 1, 50 and 51, a name taken ignoring case and accents, also when shown again, a hidden name used again, a new one last, moved first, last and before an unknown one, and an unknown table
- [x] 3.3 Add the routes of the tables with `tables.changed`, their error codes and Spanish texts, and their entries in the lists of `tests/access_http.rs`; verify with Rust HTTP tests: status and body of each success and refusal, `manage_locked` without access, saved without a PIN in the PIN-free mode, one event per saved change and none for a refusal, and reading without a current user
- [x] 3.4 Update docs/design.md: the entity **Table** in §4, *Mesas* in §5.5, and the list of the PIN-free mode in §3.1; verify that it matches the `dining-tables` delta

## 4. *Administrar → Mesas* (`dining-tables`, `app-shell`)

- [x] 4.1 Write `lib/diningTables.ts` and `TableForm`; verify with React Testing Library tests: created and changed with one request, each limit with its error at the field, a taken name, a table with reservations that says the day of the first one, a double click, a click outside, and what was typed after a failure
- [x] 4.2 Write `TablesScreen` and its section in *Administrar*; verify with React Testing Library tests: the order of the sections, the list with *Oculta*, no tables yet, a failure with *Reintentar*, dragged with the keyboard, a move that fails, and a change in another window
- [x] 4.3 Add *las mesas* to the dialog that turns on the PIN-free mode; verify with the existing tests of the dialog

## 5. Hours, taking and changing in the backend (`reservations`, `restaurant-settings`)

- [x] 5.1 Add to `business_day.rs` the date and time of a time within a business day; verify with Rust tests: 03:59, 04:00, 23:59, 00:30, 31 December, 28 February, and that `business_day` gives back the same day for every hour
- [x] 5.2 Write `hours.rs` as in design §12, with the usual hours as a setting; verify with Rust tests: the default when missing or unreadable, each limit of the `restaurant-settings` delta, an end at 04:00 and at 04:01, one shift off, both off, one right after the other, and the shift of 10:59, 11:00, 15:59, 16:00, 17:59, 18:00, 22:59, 23:00 and, with a late dinner, 00:30 and 03:59
- [x] 5.3 Write the content and its limits; verify with Rust tests: name, note and people at each limit and one beyond, no people, the three accepted and three refused phone numbers of the spec, no tables, 20 and 21 tables, a repeated one, and days from yesterday to 366 days ahead, at 03:59 and at 04:00
- [x] 5.4 Write `holding.rs` and taking a reservation; verify with Rust tests: one and two tables, the same table for lunch and for dinner, twice for the same dinner, one of two taken with only that one named, a hidden and an unknown one, more people than seats, across midnight, a time outside the hours and in a shift that is off, two at the same moment from two connections with one saved, the same key again, also after a change, and the same key with other content
- [x] 5.5 Write the change; verify with Rust tests: each field, another day and from lunch to dinner with the tables freed and taken, without place in the other one that leaves everything as it was, another time of the same shift with the same tables, an old version, nothing changed, each status that can't be changed, only the note of one outside the hours, its time to another one outside them, and who took it and when kept
- [x] 5.6 Write `day_hours.rs`: the hours of a day and what a change leaves out; verify with Rust tests: a day with and without its own, back to the usual ones with every row kept and who did it, yesterday and 366 days ahead refused at 03:59 and 04:00, the count and first day for one day and for the usual hours, days with their own not counted for the usual ones, only `booked` ones from today on, those already left out before not counted, the right number confirmed, and one more that arrived meanwhile
- [x] 5.7 Read a day; verify with Rust tests: by time with 00:30 after 23:00, every status, the hours of the day and whose they are, tables without the hidden ones and who holds each for lunch and for dinner, `outsideHours` before and after a change of hours and never on a past day, a day of last month, today at 02:00 and at 04:00, and a renamed table
- [x] 5.8 Write the search; verify with Rust tests: each scenario of *Search reservations*, today at 02:00 and at 04:00, 50 and 51 matches, `%`, `_` and a lone `+`, and an empty text refused
- [x] 5.9 Refuse hiding a table that is held from today on; verify with Rust tests: today, later, only past, only cancelled or *No vino*, and at 03:59 and 04:00 of the next day
- [x] 5.10 Update docs/design.md §4 (**Settings**, with the hours, their limits and defaults) and §5.5; verify that they match the `restaurant-settings` delta

## 6. Statuses, history and routes in the backend (`reservations`, `access-control`)

- [x] 6.1 Write the change of status of design §5; verify with Rust tests: each step of its table, every other pair refused, the status it already has without an event, *Llegó* and *No vino* before its day, a cancellation in advance, a reservation of yesterday that nobody marked, one outside the hours, tables freed and reserved again, a late arrival with its table available, given away and on the next day
- [x] 6.2 Write the undo; verify with Rust tests: each status, 30 and 31 seconds, something else since, the same undo twice with one event, its table reserved for the same dinner, for the lunch of that day, or hidden meanwhile, and the undo of a late arrival, which frees the tables again
- [x] 6.3 Check the history; verify with a Rust test: a reservation taken, changed to another table and time, marked and undone by two employees has each event with who, when, the status before and after, and the tables of its version
- [x] 6.4 Add the routes of the reservations with `reservations.changed`, their error codes and Spanish texts; verify with Rust HTTP tests: status and body of each success and refusal in design §3, `session_required` for the four changes and not for reading or searching, 200 for a repeated key, `2026-02-30` refused, and one event with empty data per saved change and none for a refusal or a repeat
- [x] 6.5 Add the routes of the hours, and the usual ones to the lists of `tests/access_http.rs`; verify with Rust HTTP tests: status and body of each, `hours: null`, both warnings with their number confirmed, `session_required` for those of a day, `manage_locked` for the usual ones and saved without a PIN in the PIN-free mode, and one event per saved change
- [x] 6.6 Extend `log_secrets.rs` with a reservation that is saved, one that is refused and a search, and write `restore_reservations.rs` with tables, reservations and both kinds of hours that come back from a backup; verify that both pass
- [x] 6.7 Update docs/design.md: the entity **Reservation** with its shift and statuses in §4, and the answers in §10.3 with their date; verify that it doesn't contradict the `reservations` delta

## 7. The *Reservas* screen (`reservations`, `app-shell`, `localization`)

- [x] 7.1 Add the dates with their day of the week to `lib/dates.ts`; verify with Vitest: the examples of the `localization` delta, every day of a week, and the same result in another time zone
- [x] 7.2 Write `lib/reservations.ts`, `fakeReservations.ts` and `ReservationsButton`; verify with Vitest and React Testing Library tests: the count of the spec's example, none, a load that failed, updated by an event and by a new business day, and no button during the setup
- [x] 7.3 Add the third view to `Shell` as in design §7; verify with React Testing Library tests: opened and closed, from Administrar with its access ended, Administrar from *Reservas* with the PIN right and cancelled, *Mesas* from the screen without tables, a half-made order still in the bar, and the order view after restarting
- [x] 7.4 Write `ReservationsView` with its two groups; verify with React Testing Library tests: the heading and the totals of the spec's examples, a shift without reservations, one that is off with and without reservations, a closed day, *Fuera de horario*, no reservations, no tables, a failure with *Reintentar*, the days and the calendar, never the rows of a day under another date, 00:30 with its calendar date, and the statuses that can't be changed any more
- [x] 7.5 Write the actions and `useReservationMoves`; verify with React Testing Library tests: which actions each status has yesterday, today and tomorrow, a double click on *Llegó*, the message with *Deshacer* for 5 seconds, a newer one in its place, gone after a change in another window, each refusal with its text, no current user, no connection, and the seconds in the button with reduced motion
- [x] 7.6 Write the search on screen; verify with React Testing Library tests: one request after several characters, a late answer dropped, the date and shift of each result, an action and a change from the results, a change in another window, no match, more than 50, a failure with *Reintentar*, and Esc and the ✕ back to the same day
- [x] 7.7 Update docs/design.md §5 with the flow of a reservation and §8 with the header's button, and DESIGN.md with the groups, the rows, the colours of the statuses and the number in the header; verify that neither contradicts the specs of this change

## 8. The hours on screen (`reservations`, `restaurant-settings`)

- [x] 8.1 Write `lib/timeOfDay.ts` and `lib/reservationHours.ts`; verify with Vitest: *20:00*, *20.00*, *2000*, *830*, *8*, *24:00*, *12:60* and a word; the date read back before and after 04:00; the shift of a time; and the checks of the hours with the same cases as task 5.2
- [x] 8.2 Write `ShiftFields` and `DayHours`; verify with React Testing Library tests: the current hours filled in, one turned off, each error at its field, the reservations left out with their number, going back and saving anyway, a number that grew meanwhile, *Volver al horario habitual*, who changed them, no button on a past day, and what was typed after a failure
- [x] 8.3 Write `ReservationHours` in *Ajustes*; verify with React Testing Library tests: the default values, saved with one request, a shift off and on again with its hours, the reservations left out with their first day, other unsaved settings that stay, locked access asking for the PIN, and a change in another window with and without something half-typed
- [x] 8.4 Update DESIGN.md with both forms and the *Fuera de horario* tag; verify that it matches the code

## 9. The form (`reservations`)

- [x] 9.1 Write `lib/reservationTables.ts`; verify with Vitest: the suggestion and the seats that are missing in each scenario of *Suggested table* and *Choose the tables*, for lunch and for dinner
- [x] 9.2 Write `lib/reservationForm.ts`; verify with Vitest: no tables until the time is valid, the suggestion follows the day, the time and the people until a table is touched, a chosen table that is taken or isn't available in another day or shift is dropped and named, and the tables of a reservation that is being changed stay
- [x] 9.3 Write `ReservationForm` and `TablePicker` for a new reservation; verify with React Testing Library tests: the request of the spec's example, each missing field with the focus on the first, the date and shift read back, a time already passed, a time outside the hours with the hours of that day, a closed day, a full dinner with room at lunch, two tables, a double click, a click outside, and the day of the list afterwards with the reservation marked and the search emptied
- [x] 9.4 Add changing a reservation; verify with React Testing Library tests: its values and tables shown, saved with its version, nothing changed, only the note of one that is *Fuera de horario*, changed or cancelled in another window, and a day that is over meanwhile
- [x] 9.5 Handle what goes wrong; verify with React Testing Library tests: no answer and then the same key, the same key with other content, a table taken at the last moment, a dinner turned off meanwhile, no current user, a lock with the form open, and tables that change in another window without losing what was typed
- [x] 9.6 Update DESIGN.md with the form and its tables; verify that it matches the code

## 10. Starting the order of an arrival (`reservations`, `order-entry`)

- [x] 10.1 Add *Empezar pedido* as in design §10; verify with React Testing Library tests: only on *Llegó* of today, an empty bar, a half-made order set aside and back after registering and after emptying, an order being edited, one that is being saved at that moment, and nothing sent to the backend
- [x] 10.2 Update docs/design.md §5.2 (an order can start from a reservation), §2 and §11; verify that it doesn't contradict the `order-entry` delta

## 11. Integration check

- [x] 11.1 Run `npm test`, `npm run lint` and `openspec validate reservations --strict`; verify that all pass
- [x] 11.2 Run the packaged app on Linux with a copy of a version 5 data folder: create tables, reserve for 12 people at two tables, reserve one of them for lunch of the same day, change the day, turn off that dinner and go back, find a reservation by its phone number, mark *Llegó*, *No vino* and *Cancelar* with their undo, and start an order with another one half made; close and open the app; verify that each does what its spec says and that nothing from before is missing
- [x] 11.3 In the same run, at 1366×768 and 800×600 and in light and dark: the header with every warning in view, a day of 30 reservations with long names and notes, the form with 40 tables, the hours of a day, and the calendar; verify that every button can be reached, that nothing scrolls sideways, and that everything works with only the keyboard and with reduced motion
- [x] 11.4 Take a backup, restore it, and verify that the tables, reservations and hours are back; verify also that the log has no name, number, note or search
- [x] 11.5 Update docs/pending-checks.md with the hand checks for Windows (the forms, the time fields, the calendar, the header at 125% and 150% scale), for a touch screen and for a screen reader; verify that nothing skipped in this change is missing from it

## 12. What the review found (`reservations`)

- [x] 12.1 The form never saves another time than the one it read back, keeps the shift of a reservation whose day and time stay, and sends normal spaces in a phone number; verify with Vitest and React Testing Library tests: *130* with Enter and with a click, new hours that put the time in the other shift, and a number pasted with other spaces
- [x] 12.2 A lost answer is never told as a refusal; verify with Rust tests: the same change sent again, once in the history and announced once; and with React Testing Library tests: the last table saved without an answer, the day loading before the answer, and the table really taken by someone else
- [x] 12.3 The list follows the user; verify with React Testing Library tests: another day chosen before an answer arrives, a reservation moved to another day brought into view once it has loaded, and the date of a result after midnight
- [x] 12.4 A change whose answer was lost, with more changes since, goes on from what was saved; verify with a Rust test that the refusal has the reservation as it is now, and with React Testing Library tests: saved again with its new version, after a second try that never arrived, and one that another window really changed
- [x] 12.5 The question about reservations left out stays when a click lands outside; verify with a React Testing Library test in *Ajustes*

## Workflow follow-up

- Review the change, for example with `/code-review` and `/design-audit`, and commit when asked.
- Show it to the restaurant with its real tables and hours, and ask whether any day of the week is always closed for lunch or dinner.
- Archive the change once it is accepted, which adds `dining-tables` and `reservations` to the main specs.
- Next in docs/design.md §11: `sales-metrics`, which can count the reservations too.
