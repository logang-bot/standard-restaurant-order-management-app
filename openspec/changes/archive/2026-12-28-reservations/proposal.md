# Proposal

## Why

Customers reserve by phone, and the restaurant has no place in the app to write it down. The client asked for one on 2026-12-27. Without it, nobody at the counter can see who is coming today or which tables are already promised, and the same table can be given to two customers.

This change implements docs/design.md:
- §2 Scope, **Reservations**.
- §10.3 Reservations, whose three open questions were answered on 2026-12-28: the restaurant reserves specific tables, once for lunch and once for dinner; there is no maximum; and there are no dishes in advance or deposits.
- §11 proposal 11, `reservations`.

## What Changes

- **The restaurant's tables,** in *Administrar → Mesas*: a name and a number of seats, in the order the manager wants. A table is hidden, never deleted.
- **A *Reservas* button in the header,** with how many are still expected today. It opens a screen of its own in place of the order screen, and needs no PIN.
- **The reservations of one day,** today's first and any other day a click or two away, in two groups: *Almuerzo* and *Cena*. The day and each group show how many reservations and people there are.
- **Take a reservation:** name, phone, day, time, number of people, tables and an optional note. The time decides whether it is lunch or dinner. The form then shows only the tables that nobody has reserved for it, and suggests one.
- **A table has one reservation for lunch and one for dinner,** each business day. The backend refuses another one, also when two windows ask at the same moment.
- **Hours that can be changed.** *Ajustes → Horario de reservas* has the usual lunch and dinner: each on or off, with its start and end. In *Reservas*, one specific day can have its own hours, for example no dinner on 24 December, without a PIN.
- **New hours never cancel a reservation.** The app first says how many are left out, and marks them *Fuera de horario* so that someone can call those customers.
- **Search by name or phone number,** over every day, for the customer who calls to change a reservation and doesn't remember when it is.
- **Mark what happened:** *Llegó*, *No vino* or *Cancelar*, each with *Deshacer* for a few seconds. *No vino* and *Cancelar* leave the tables available again.
- **Start the order of whoever arrived:** *Empezar pedido* opens a new order with the name filled in. An order that was half made is set aside and comes back.

### Departures from docs/design.md

1. **The app has tables.** §10.3 said that it had none. They only exist for reservations: an order still doesn't know its table.
2. **The number of people is optional.** §10.3 has it as part of every reservation. If the customer doesn't say it, the reservation gets one table.
3. **Cancelling a reservation asks for no confirmation and no reason,** unlike an order (§5.3). It costs nothing to the kitchen and can be undone, and §8 prefers undo to "Are you sure?".
4. **The header has one more button,** *Administrar* one more section and *Ajustes* one more block than §5.5 lists. The order screen is still the home (§8).
5. **A receptionist can change the hours of one day.** Settings belong to the manager (§3), but this is needed with the customer on the phone, like marking a dish sold out (§5.5). It keeps who did it, and the usual hours still need the manager's PIN.

### Unchanged on purpose

- **An order doesn't say which reservation it came from.** Nothing about registering an order changes.
- **A reservation isn't an order.** Phone orders stay out of scope (§2).

### Out of scope

- Which tables are occupied by customers who didn't reserve. The app can't know, so the screen says *Mesas sin reserva*, not that they are free.
- More than one reservation of a table in the same lunch or dinner, and shifts other than those two.
- Hours by day of the week, such as no dinner on Sundays. Each date is changed by itself.
- A maximum of people or reservations, dishes in advance, deposits and any other payment.
- A warning when the same customer reserves twice, reminders and messages.
- A map of the room, and tables on orders or tickets.
- Counting reservations in reports. `sales-metrics` can do it later with what this change stores.

## Capabilities

### New Capabilities

- `dining-tables`: the restaurant's tables, their seats and order, and hiding them.
- `reservations`: taking, changing, finding and following the reservations of each business day, for lunch and dinner; the hours of a day; and which tables are still available.

### Modified Capabilities

- `app-shell`: the header has *Reservas*, and the Manage area has the section *Mesas*.
- `restaurant-settings`: adds the usual hours of lunch and dinner.
- `access-control`: changing the tables needs manager access. Taking or changing a reservation, and the hours of one day, need a current user and no PIN.
- `order-entry`: the order view gives its place to *Reservas* while that is open, and an order can start from a reservation. Half-made orders are kept in both cases.
- `localization`: dates of reservations say the day of the week.

## Impact

- **Database:** one migration, `0006_reservations.sql`, with five new tables. Nothing that exists changes.
- **API:** new routes under `/api/tables` and `/api/reservations`, two new events and twelve new error codes.
- **Backend:** new modules for tables and reservations. Pieces that are private to orders and the menu today move to shared files, without changing what they do.
- **Frontend:** the *Reservas* and *Mesas* screens, the header, the Manage area and *Ajustes*. The calendar of *Talonarios* also learns to go to later days. No new dependencies.
- **Backups:** nothing to change. A restore brings back the reservations, tables and hours of the backup. An older version of the app can't open the new database, as with every migration.
- **Personal data:** customers' phone numbers are stored for the first time, on the laptop and in its backups. They never go to the log.
- **Docs:** docs/design.md, DESIGN.md and docs/pending-checks.md.
- **Design project:** the new screens are drawn there first, as docs/design.md §11 asks.
