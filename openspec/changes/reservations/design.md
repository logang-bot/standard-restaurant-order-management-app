# Design

## Context

See proposal.md for the motivation and the specs for the behavior. What the code has today:

- **Nothing about tables, later days or phone numbers.** Every day in the app is today or before it.
- **`backend/src/orders.rs`** has the patterns that a reservation needs: an idempotency key, a version, a history, changes in an immediate transaction with one reading of the clock, and an undo of 30 seconds that looks at the last event. Its helpers are private.
- **`backend/src/menu.rs`** has the pattern for the tables: a unique name among the visible ones, hiding, and an order changed by dragging (`moved`).
- **`business_day.rs`** turns a local time into its business day, but not the other way round. The start is a constant, 04:00.
- **`Shell` in `App.tsx`** shows `OrderView` while Administrar is closed, and `ManageArea` otherwise. `OrderView` leaves the page then. The half-made orders are in `DraftProvider`, above both, so they stay.
- **`lib/tickets.ts`** has `useAnswer`, which loads a path, loads it again on some events and drops late answers. It is private.
- **`DayPicker`** and the day buttons of *Talonarios* stop at today.
- **`TodaysOrders`** has the search field, and `useOrderSearch` waits for the typing to stop and drops late answers. Settings are saved by section, each with its own route or field, and a setting that can't be read counts as its default.
- **A database without rows in any table but `settings` counts as empty** for the backups. New tables are included by themselves.

## Goals / Non-Goals

**Goals:**
- A table can't be promised twice, even if a rule in Rust had a mistake.
- Which tables are available is decided in one place, in the backend.
- Reuse what orders, the menu and *Talonarios* already have, without copying it.

**Non-Goals:**
- A general booking engine: two fixed shifts, no durations, no waiting list.
- Tables on orders. `dining_tables` can serve for that later, but nothing here prepares it.
- Splitting `orders.rs`, `menu.rs` or `OrderView.tsx`. They only lose what moves to a shared file.

## Decisions

### 1. Five tables in the database

`0006_reservations.sql`, version 6. It inserts nothing.

| Table | Columns |
|---|---|
| `dining_tables` | `name`, `name_key`, `seats`, `sort_order`, `active`. Unique `name_key` where `active = 1` |
| `reservations` | `idempotency_key` (unique), `business_day`, `shift`, `starts_at`, `customer_name`, `customer_key`, `phone`, `phone_digits`, `people` (null when unknown), `note`, `status`, `version`, `created_by`, `created_at`. Index on `(business_day, starts_at)` |
| `reservation_tables` | `reservation_id`, `version`, `table_id`, `business_day`, `shift`, `holds`. Primary key `(reservation_id, version, table_id)` |
| `reservation_events` | `reservation_id`, `kind`, `from_status`, `to_status`, `version`, what the reservation said, `employee_id`, `at` |
| `reservation_hours` | `business_day`, `hours` (null for the usual ones), `employee_id`, `at`. The last row of a day counts |

- **The guarantee is an index:** `UNIQUE (table_id, business_day, shift) WHERE holds = 1`. Rust checks first, to say which table it is. The index is the safety net, as `employees_active_name` is for names.
- **A change adds rows to `reservation_tables` with the next version** and takes `holds` from the old ones, as `order_lines` does with an edit. The history of tables is there without another table.
- **`business_day` and `shift` are repeated** in `reservation_tables`, because an index can't look at another table.
- **`shift` is stored,** `lunch` or `dinner`, and not worked out from the time. When the hours change, a table that is promised stays promised for the same shift, and two reservations can never end up in one.
- **`customer_key` and `phone_digits`** are for the search, as `customer_key` is in `orders`.
- **Kinds of event:** `taken`, `changed`, `moved` and `move_undone`.
- *Alternative:* a single `table_id` in `reservations`. A large group needs more than one.
- *Alternative:* names of tables copied into the reservation, as dishes are in an order. A renamed table is the same table, and the receptionist has to find it by the name it has now.

### 2. Day and time

The window sends the business day and the time: `{ "day": "2026-12-26", "time": "00:30" }`. `business_day.rs` gains the inverse of `business_day()`: the local date and time of a time within a business day, which is the next calendar date when it is before 04:00.

- **`starts_at` is local time without a zone,** `2026-12-27T00:30`. "At eight" stays at eight if the laptop's time zone is corrected. Orders store UTC because they record a moment that happened.
- **It sorts by itself,** so 00:30 comes after 23:00.
- **Both are stored,** so a later change of the business day's start doesn't move reservations to another day.
- **The answer has `dayStart` and the hours of the day,** so the form can show the calendar date and the shift while someone types, without knowing the 04:00 by itself. Which day is today still comes only from the backend.

### 3. API

| Request | Needs | Success |
|---|---|---|
| `GET /api/tables` | app token | 200 `{ tables: [{ id, name, seats, active }] }` |
| `POST /api/tables` `{ name, seats }` | manager access | 201 `{ id }` |
| `PATCH /api/tables/{id}` `{ name?, seats?, active? }` | manager access | 200 `{ id }` |
| `POST /api/tables/{id}/move` `{ beforeId }` | manager access | 200 `{ id }` |
| `GET /api/reservations?day=2026-12-26` | app token | 200, below |
| `GET /api/reservations/search?text=` | app token | 200 `{ reservations, more }` |
| `GET /api/reservations/settings` | app token | 200 `{ dayStart, hours }`, the usual ones |
| `PUT /api/reservations/settings` `{ hours, confirmed? }` | manager access | 204 |
| `PUT /api/reservations/days/{day}/hours` `{ hours, confirmed? }` | current user | 204 |
| `POST /api/reservations` | current user | 201 the reservation, or 200 if it was already saved |
| `PUT /api/reservations/{id}` | current user | 200 the reservation |
| `POST /api/reservations/{id}/status` `{ to }` | current user | 200 the reservation |
| `POST /api/reservations/{id}/status/undo` `{ from }` | current user | 200 the reservation |

```json
{
  "businessDay": "2026-12-26", "today": "2026-12-21", "lastDay": "2027-12-21", "dayStart": "04:00",
  "hours": {
    "lunch": { "open": true, "starts": "11:00", "ends": "16:00" },
    "dinner": { "open": true, "starts": "18:00", "ends": "23:00" }
  },
  "ownHours": { "changedBy": { "id": 2, "name": "Ana" }, "changedAt": "2026-12-21T19:30:00.000Z" },
  "reservations": [{
    "id": 7, "businessDay": "2026-12-26", "shift": "dinner", "startsAt": "2026-12-26T20:00", "outsideHours": false,
    "customerName": "Carla", "phone": "70712345", "people": 6, "note": "cumpleaños",
    "tables": [{ "id": 4, "name": "Mesa 4", "seats": 6 }],
    "status": "booked", "version": 1,
    "createdAt": "2026-12-21T19:02:11.000Z", "createdBy": { "id": 2, "name": "Ana" }
  }],
  "tables": [{ "id": 4, "name": "Mesa 4", "seats": 6, "heldBy": { "lunch": null, "dinner": 7 } }]
}
```

- **One request serves the list and the form.** The form offers a table when `heldBy` of the shift is `null` or the reservation being changed.
- **The window never sends the shift.** The backend works it out from the time, and the window only shows it.
- **`ownHours` is `null`** on a day with the usual ones. `hours: null` in the request goes back to them.
- **`confirmed`** is the number of reservations left out that the user was told about.
- **A new one is sent as** `{ idempotencyKey, customerName, phone, day, time, people, tableIds, note }`. A change has `version` in place of the key, and everything else, as with orders.
- **Statuses** are `booked`, `arrived`, `no_show` and `cancelled`.
- **Cancelling is a status like the others,** because it has no reason.
- **Events** `tables.changed` and `reservations.changed`, both with empty data. A change of hours publishes the second one.

Error codes, in `ERROR_CODES`, `shared/error-codes.json` and `es.ts`:

| Code | Status | Data |
|---|---|---|
| `table_name_taken` | 409 | |
| `table_has_reservations` | 409 | `day`, the first one |
| `table_not_found` | 404 | |
| `reservation_table_unavailable` | 409 | `tables`, the ones that can't be had |
| `reservation_outside_hours` | 409 | `hours`, those of the day |
| `hours_leave_reservations_out` | 409 | `count` and `day`, the first one |
| `reservation_key_used`, `reservation_changed` | 409 | `reservation`, as it is now |
| `reservation_not_editable`, `reservation_status_changed`, `reservation_undo_expired` | 409 | |
| `reservation_not_found` | 404 | |

### 4. Taking and changing

Each change is one immediate transaction with one reading of the clock. The order of the checks decides which refusal the user sees:

1. The limits of each field, before the transaction.
2. The key: an equal reservation is given back, a different one is `reservation_key_used`. It is compared with the event `taken` and the tables of version 1, so a late retry is recognised after a change.
3. For a change: the status, then the version. In between, a change that asks for what is already saved gives it back, so one whose answer was lost can be sent again.
4. The day, from today to 365 days later.
5. The hours: the shift that the time belongs to. A change that leaves the day and the time as they were skips this and keeps its shift, so the note of a reservation that is *Fuera de horario* can still be changed.
6. The tables: that they exist, and then that they are visible and not held by another reservation for that day and shift.

A change first lets go of the tables it had and then takes the new ones. It is all in the transaction, so a refusal leaves everything as it was.

### 5. Status and undo

| To | From | When |
|---|---|---|
| `arrived` | `booked` | its business day has started |
| `arrived` | `no_show` | its business day is today |
| `no_show` | `booked` | its business day has started |
| `cancelled` | `booked` | always |

Two small functions, `hold` and `release`, change `holds` for the tables of the current version. `hold` is the only way to take tables, whether for a new reservation, a change, a late arrival or an undo, so the check is in one place. None of them looks at the hours: a customer who arrives has arrived.

The undo follows `orders::undo_move`: the last event has to be the move to `from`, at most 30 seconds ago, and repeating it changes nothing. If the status it goes back to holds tables and the current one doesn't, it calls `hold`.

### 6. What moves to a shared place

In a step of its own, before anything new, with the existing tests as they are:

| From | To |
|---|---|
| `text_enum!` and `parsed` (`orders.rs`) | `backend/src/db/columns.rs` |
| `write` (`orders.rs`), generic over the error | `backend/src/db/change.rs` |
| `valid_text` (`orders.rs`, `menu.rs`) and `valid_key` | `backend/src/text.rs`. They return the message, and each module wraps it in its own error |
| `moved` (`menu.rs`), which puts an entry before another one | `backend/src/placing.rs` |
| `useAnswer` and `Requests` (`lib/tickets.ts`) | `src/lib/answer.ts`. `retry` stays and a `reload` that can be awaited is added |
| `DayPicker` and `DayButtons` (`components/tickets/`) | `src/components/dates/`, with the last day as a prop. *Talonarios* gives today |
| The texts of the calendar (`es.tickets`) | `es.dates` |
| The search field with its ✕ and Esc (`TodaysOrders`), and the wait after typing (`useOrderSearch`) | `src/components/ui/search-field.tsx`, `src/lib/useSettled.ts` |
| `useSecondClick`, `useOffer`, `useHere`, `NoticeArea` (`components/orders/`) | `src/components/notices/` |

- *Alternative:* copy them. There would be two undo rules and two calendars to keep in step.

### 7. The third view

`Shell` gains `view: 'orders' | 'reservations'`. While Administrar is closed it decides what is in the page.

- **Opening Administrar sets it back to `orders`,** once the PIN was right, so *Volver a pedidos* does what it says and a cancelled PIN pad leaves *Reservas* where it was.
- ***Reservas* closes Administrar** with `access.closeManage()`, which ends the manager access.
- **`Target` gains `tables`,** for the button of the screen without tables.
- **`ReservationsView` leaves the page when it closes,** like `OrderView`. It opens on today again.
- *Alternative:* a tab next to *Pedidos de hoy*. The column is 21rem wide, and docs/design.md §8 rejected hiding the recent orders behind tabs.
- *Alternative:* a section of Administrar. It would ask the receptionist for a manager's PIN with the customer on the phone.

`ReservationsButton` in the header loads today's reservations with the same hook and counts the `booked` ones. That is a second small request to the same laptop for each event, and saves a provider around the whole app.

### 8. The screen

- **Two tables,** *Almuerzo* and *Cena*, each under its hours and its totals. **Rows** as in *Talonarios*: time, customer with the phone number and note below, people, tables, status and actions. Under 1024px, people and tables go below the customer.
- ***Fuera de horario*** is a `Tag` in the warning colours, next to the status.
- **The status** uses `StatusBadge` with colours that already mean the same: *Reservada* as *Nuevo* (blue), *Llegó* as *Listo* (green), *No vino* as *Entregado* (grey) and *Cancelada* as *Anulado* (red). No new colours.
- ***Llegó* is outlined,** like the next step of an order. Only *Nueva reserva* is solid teal.
- **A row changes with the answer, not before it.** Its buttons are busy until the day has loaded again.
- ***Empezar pedido* takes the place of *Llegó*.** They are two different buttons for React, by key. `useSecondClick` then stops the second click of a double click, because it lands on another button.
- **`useReservationMoves`** sends the status, offers the undo and says what went wrong, as `useMoves` does for orders. They aren't joined: the texts, the refusals and the next step are different, and only the shell would be shared.

### 9. The form

A `FormDialog` with, from top to bottom: name, phone, day and time, people, tables, note.

- **The state is one reducer,** `lib/reservationForm.ts`, tested without a page. It has what was typed, the tables, and whether the user chose them.
- **The tables come after the time,** because it decides the shift. Until it is valid, their place says to type it first.
- **The time is a text field.** `parseTime` in `lib/timeOfDay.ts` takes *20:00*, *20.00*, *2000*, *830* and *20*. Below it, the whole date and the shift are written as they are understood. An *8* that should have been *20* is outside the usual hours, so the field says it.
  - *Alternative:* `<input type="time">`. It follows the system's language and can ask for a. m. and p. m., and it looks different on Linux and Windows.
- **The suggestion** is a pure function of the available tables, in their order, and the people. It runs again when the day, the time, the people or the tables change, until the user touches a table. Emptying the choice by hand counts as touching it.
- **Combinations aren't suggested.** Which tables can be joined depends on the room, and the app doesn't know it.
- **Tables as `RadioPills`, but with checkboxes:** *Mesa 4 · 6 lugares*. In a short window they scroll with the form.
- **A chosen table that stops being available** is taken out, and named in a line above the tables. So is one that was only suggested, although another one takes its place.
- **While another day loads,** the tables of the day before aren't offered, and *Reservar* waits.
- **Three digits that start with an hour aren't a time,** such as *130*: 1:30, or 13:00 without its last digit. While someone types, they are read as that hour, so taking them as 1:30 in the end would save another time than the one that was read back. *830* can only be 8:30. The hours of lunch and dinner use the same `parseTime`.
- **What was sent counts as the form's own** (`Sent`) until the backend says what was saved. It may have been saved without an answer, and then its tables are held by a reservation that the form doesn't know. If someone else has them, the refusal says so.
- **After `reservation_changed`** the form compares the reservation of the refusal with everything it sent. If it says the same as one of them, that was a change of this form whose answer was lost: as with a new one, it says that it was already saved and goes on from it.
- **After `reservation_key_used`** the form keeps what was typed and goes on as a change of that reservation, with its version.
- **After any other `reservation_changed`, or `reservation_not_editable`,** it only offers *Cerrar*, as the order bar only offers *Descartar*.
- **The calendar takes the focus when the popover asks for it,** not before: the dialog around it would take it back, and the arrows would do nothing. It opens at the side of its button, so that six weeks fit in a window 600 high.
- **The focus goes back to what opened the form.** `DESIGN.md` asks for it, but `FormDialog` and `ConfirmDialog` only did it when told where. Now it is what they do by default (`useFocusReturn` in `components/ui/form.tsx`), also for the forms from before. One opened from a **⋯** says it: that **⋯**.

### 10. Starting an order

`dispatch({ type: 'open', draft: { ...newDraft(), customerName } })` and `view: 'orders'`. `open` already sets a half-made order aside and replaces an empty one, and the bar already says that one is waiting. Nothing changes in `lib/draft.ts`. Names have the same limit in both, 40 characters.

### 11. *Mesas*

`TablesScreen` and `TableForm` follow `CategoriesScreen` and `CategoryForm`, with `SortableRows`. The section is `tables` in the code.

The dialog that turns on the PIN-free mode lists what anyone will be able to change, so its first line gains *las mesas*. The mode itself needs no change: every management route is open in it.

### 12. Hours

One type, `Hours { lunch, dinner }`, each a `ShiftHours { open, starts, ends }`, in `reservations/hours.rs`. `Shift` is only which of the two a reservation is for. The usual ones and those of a day are the same type, with the same checks.

- **Times are compared as minutes since the start of the business day.** 01:00 comes after 23:00, and an end of 04:00 is the last minute of the day. This is the only place that knows it.
- **The end isn't included,** so lunch until 17:00 and dinner from 17:00 share no time.
- **The usual ones are one setting,** `reservations.hours`, as JSON. Separate keys could be read half old and half default.
- **Those of a day are rows that are only added.** The last one counts, and the others say who changed what. Going back to the usual ones is a row too.
- **`outsideHours` is worked out on reading,** for what is `booked` from today on: its shift is off, or its time isn't within it. Nothing has to be updated when the hours change, and it goes away by itself when they include it again.
- **Left out** means that it was within the hours before the change and isn't after it. For the usual hours, only days without their own count. The count is made in the transaction that saves, and more than `confirmed` is refused again, as a newer duplicate is for an order.
- **On screen,** `ShiftFields` has the switch and the two times of a shift, for `DayHours` in *Reservas* and `ReservationHours` in *Ajustes*. Both ask about the ones left out with the same `ConfirmDialog`.
- *Alternative:* let the receptionist choose *Almuerzo* or *Cena*. It is one more thing to ask, and it can contradict the time.
- *Alternative:* refuse to change the hours while there are reservations. The restaurant may have to close anyway, and then the app would be wrong about it.

### 13. Search

`reservations/search.rs`, after `orders::search`: `instr` on `customer_key`, or on `phone_digits` when the text has only digits, spaces and `+ - ( )`. A text of digits looks in both. It looks through the whole table, which is a few thousand rows a year.

- **Order:** from today on by `starts_at`, then the past ones by `starts_at` downwards. Today is the business day.
- **On screen,** `useAnswer` with the path of the search, once the typing has settled. It already drops late answers and loads again on events, so a changed reservation is current in the results.
- **The results are the rows of the list,** with the date and the shift in place of the groups, and the same `ReservationActions`.
- **The query string isn't logged** today for any route, and `log_secrets.rs` checks it for this one too.

### 14. Files

Limits for new code: 250 lines per file, 10 per function body and 3 parameters. What needs more is grouped, for example `Booking { content, tables }`.

| | New | Changed |
|---|---|---|
| Backend | `migrations/0006_reservations.sql`; `src/dining_tables.rs`; `src/reservations/`: `mod.rs` (types and errors), `content.rs` (limits), `time.rs` (times within a business day), `hours.rs` (the hours and their checks), `day_hours.rs` (those of a day, and what a change leaves out), `history.rs` (who changes what), `read.rs`, `search.rs`, `holding.rs`, `book.rs`, `status.rs`, `day.rs`; `src/db/columns.rs`, `src/db/change.rs`, `src/placing.rs`; `src/api/tables.rs`, `src/api/reservations.rs`; one test file for each part, to stay under the limit: `tests/db_reservations.rs`, `tests/dining_tables.rs`, `tests/reserved_tables.rs`, `tests/reservation_*.rs`, `tests/restore_reservations.rs`, `tests/tables_http.rs`, `tests/reservations_http.rs`, with their setup in `tests/common/` | `src/lib.rs`, `src/db/mod.rs`, `src/db/migrations.rs`, `src/business_day.rs`, `src/text.rs`, `src/orders.rs`, `src/menu.rs`, `src/api/mod.rs`, `src/api/error.rs`, `tests/access_http.rs`, `tests/log_secrets.rs`, `shared/error-codes.json` |
| Frontend | `lib/`: `answer.ts`, `diningTables.ts`, `reservations.ts`, `reservationForm.ts`, `reservationTables.ts`, `reservationHours.ts`, `timeOfDay.ts`, `useSettled.ts`, `useNow.ts`, `key.ts`; `components/reservations/`: `ReservationsView`, `DayContent`, `ShiftGroup`, `ReservationTable`, `SearchResults`, `ReservationActions`, `useReservationMoves`, `ReservationsButton`; there too, for the hours: `DayHours`, `ShiftFields`, `LeftOutDialog`, `useHoursForm`; and for the form: `ReservationForm`, `WhenFields`, `TablePicker`, `useReservationForm`, `useTakenTables`; `components/tables/`: `TablesScreen`, `TableForm`; `components/settings/ReservationHours.tsx`, `components/ui/search-field.tsx`, `components/ui/actions-menu.tsx` (the **⋯** of `MoreMenu`); `components/dates/`, `components/notices/`; `test/fakeReservations.ts`, `test/reservationsView.tsx`, `test/reservationForm.tsx` | `App.tsx`, `components/Header.tsx`, `components/manage/ManageArea.tsx`, `components/settings/SettingsScreen.tsx`, `components/tickets/TicketsScreen.tsx`, `components/orders/OrderView.tsx`, `components/orders/TodaysOrders.tsx`, `components/orders/MoreMenu.tsx`, `components/orders/useOrderSearch.ts`, `components/ui/form.tsx`, `components/settings/ConfirmDialog.tsx` and the files that import what moves, `lib/tickets.ts`, `lib/dates.ts`, `strings/es.ts`, `test/fakeBackend.ts` |

- **The conversion of the new errors** goes in `api/tables.rs` and `api/reservations.rs`. `api/error.rs` is over the limit and only gains the codes.
- **`es.ts`** stays over it: `localization` asks for one file.

## Risks / Trade-offs

- [A table is held for a whole lunch or dinner, so it can't take two groups in one evening] → Decided by the restaurant. If it changes, the unique index gives way to a check of times, and `starts_at` is already stored.
- [The restaurant closes every Sunday evening] → Each date has to be changed by itself. If that is a nuisance, the usual hours can get days of the week without touching what is stored for each date.
- [A receptionist turns off a day by mistake] → Nothing is cancelled, the day says who did it, and going back is one click.
- [Someone confirms and forgets to call the customers left out] → They stay in the list as *Fuera de horario*, and in the number of the header when the day comes.
- [The app offers a table where someone who didn't reserve is sitting] → The screen says *Mesas sin reserva*. Knowing more needs tables on orders.
- [The same customer reserves twice by mistake, and holds two tables] → The day's list shows both. A warning like the one of orders can come later, with the name and phone that are stored.
- [Opening Administrar from *¿Quién está atendiendo?* with a half-filled form of a reservation loses it] → It needs a lock in the middle of a call and a manager opening Administrar right then. Signing in keeps the form.
- [Moving shared pieces breaks orders or *Talonarios*] → It is a step of its own, and their tests don't change except for the paths they import.
- [The header doesn't fit in 800px with one more button] → It already wraps to a second line. It is checked with the backup warning and the lost connection in view.
- [Phone numbers in the backups] → They are as protected as customers' names are today: by who can reach the folder.

## Migration Plan

- Version 6 only adds tables, so it takes no time and changes no existing row. The app opens with no tables and the usual hours by default, and *Reservas* says what to do first.
- The backend and the UI ship together, so no other client is affected.
- Rollback: the previous version refuses a database of version 6, as with every migration. Going back means restoring a backup from before the update, which has no reservations.
