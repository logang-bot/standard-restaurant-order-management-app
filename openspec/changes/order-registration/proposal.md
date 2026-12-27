# Proposal

## Why

The app can manage a menu and employees, but it can't take an order yet: the order view is empty. This change adds what the restaurant asked for first: registering an order in a few taps, catching a duplicate before the kitchen makes it twice, and fixing a mistake right away.

This change implements docs/design.md:
- §3 **Current user** (every order records who made it) and marking an item sold out without a PIN.
- §4 **Order**, **Daily order numbers**, **Order line** and **Status change**.
- §5.2 Register an order.
- §5.4 Edit a registered order.
- §5.5 **Settings**: the duplicate-check window; and the sold-out exception.
- §6 crash and double-submit protection for orders.
- §11 proposal 7, `order-registration`.

It also closes the points that docs/pending-checks.md left for this change.

## What Changes

- **The order view.** Menu on the left with category pills, tiles that adapt to the number of dishes, and typing to search. The order bar is below, and *Pedidos de hoy* is always visible on the right.
- **Order bar.** One line per dish with −/+ and a note, the customer's name, *Para comer aquí* or *Para llevar*, and the total on *Registrar*.
- **Daily numbers.** Each order gets the next number of the business day when it is saved. A number is never used twice in a day, also after an undo.
- **Duplicate warning.** An order with the same dishes or the same customer name as a recent one is not saved until someone chooses *Registrar de todos modos*.
- **Undo** for 8 seconds. The order goes back to the bar, and its number stays as *Anulado*.
- **Edit while *Nuevo*,** with an *Editar* button on the card. From *Preparando* on there is no button, and the backend refuses the change.
- **Nothing half made is lost.** An order in the bar survives a lock, a hidden screen, Administrar and a change of user. Undoing or editing another order sets it aside, and it comes back afterwards.
- ***Vaciar*** empties the bar, and can be undone.
- **Sold out from a tile,** by right-click or press and hold, without a PIN.
- **Duplicate window in *Ajustes*:** 1 to 60 minutes, 15 by default.
- **A record of every change to an order:** who, when, and what the order was before.

### Departures from docs/design.md

1. **Dine-in or takeaway is part of the order** (decided 2026-12-26). It was open in §10.2. *Para comer aquí* is preselected, because asking every time would add a tap to each order.
2. **Editing opens with a button, not by tapping the card** (§5.4, decided 2026-12-26). `order-queue` will put the large *Empezar a preparar* button on that card, and a near miss would open the edit.
3. ***Pedidos de hoy* shows the newest first.** §5.2 puts a new order at the top, and §5.3 groups by status with the oldest first. Without status moves, the first is more useful. `order-queue` brings the grouping.
4. **The backend accepts an undo for 30 seconds,** though the button shows for 8. Without a limit it would be a way to cancel without a reason.
5. **An undone order is marked as undone** instead of storing the reason "Undone", so no Spanish or English text is stored for it.
6. **Setting an order aside, and *Vaciar*,** are new. In the demo, *Deshacer* overwrote whatever was in the bar.

### Out of scope

- Moving orders through statuses, grouping and searching *Pedidos de hoy*, and cancelling with a reason (`order-queue`). Until then, an order can be edited after the 8 seconds, but not cancelled.
- Tickets, their preview, PDF and printing (`talonarios`, `ticket-printing`).
- Extras with a price, allergens, and separate lines for the same dish.
- The business day start and the queue order in *Ajustes*.
- Keeping a half-made order after the app closes.
- Accounting, payments, invoicing, reports.

## Capabilities

### New Capabilities

- `orders`: what an order is and the rules it obeys: its content, daily number, single registration, duplicate check, undo, editing, history and live changes.
- `order-entry`: the order view, where an order is made, registered, corrected and seen.

### Modified Capabilities

- `access-control`: registering, editing and undoing orders and marking sold out from the order view need a current user; the last one is no longer refused without manager access.
- `menu-catalog`: anyone who is working can mark an item sold out, not only a manager.
- `restaurant-settings`: adds the duplicate-check window.
- `local-api`: an error can carry data, such as the order that looks like a duplicate.

## Impact

- **Database:** migration `0005_orders.sql` with three new, empty tables. An older app then refuses the database, as after every migration.
- **API:** new `GET` and `POST /api/orders`, `PUT /api/orders/{id}`, `POST /api/orders/{id}/undo`, `PUT /api/orders/settings` and `PUT /api/menu/items/{id}/sold-out`. New event `orders.changed`. Nine new error codes.
- **Backend:** a new orders module; small changes to the router, errors, settings and clock.
- **Frontend:** the order view and its state; changes to the messages at the bottom of the window, *Ajustes*, and the theme's colours. No new dependencies.
- **Backups:** nothing to change. Orders are in the database, so they are copied and restored with it, and a database with orders doesn't count as empty.
- **Docs:** docs/design.md, DESIGN.md and docs/pending-checks.md.
