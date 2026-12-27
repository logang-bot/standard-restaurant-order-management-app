# Proposal

## Why

The restaurant's second problem is that nobody is sure which order is next. Orders can be registered today, but they all stay *Nuevo*: they can't be moved on, cancelled with a reason or searched, and *Pedidos de hoy* is only a list with the newest first. This change turns it into the shared queue the restaurant asked for, and it is what `order-registration` needs before the restaurant can use it.

This change implements docs/design.md:
- §4 **Order status state machine**, **Status change**, and the search rules of **Daily order numbers**.
- §5.3 Move an order through statuses.
- §5.5 **Settings**: the queue order.
- §11 proposal 8, `order-queue`.

It also closes the points that docs/pending-checks.md left for this change.

## What Changes

- **One large button per card with the next step:** *Empezar a preparar*, *Marcar listo*, *Marcar entregado*. One tap, no menus.
- **Undo a mis-tap.** Each move offers *Deshacer* for 5 seconds.
- **A queue instead of a list.** Active orders are grouped by status, the oldest first in each group, and *Siguiente* marks the one to start next.
- ***Terminados*.** Delivered and cancelled orders go below the active ones for 10 minutes, and then leave the column.
- **Cancel an order** behind a **⋯** button, with a required reason: one of four suggestions or free text. The order keeps its number.
- **Search orders** by name or number, today's and those of previous days. An order found can be moved on or cancelled from there.
- ***Orden de los pedidos* in *Ajustes*:** *Listos primero* (default) or *Nuevos primero*.
- **A record of every move, undo and cancellation:** who and when.

### Departures from docs/design.md

1. **Cancelled and undone orders also leave the column after 10 minutes.** §5.3 says it only for delivered ones, and "the last few" for the rest.
2. **An order that is being edited can't be moved on or cancelled from the same window** until the edit is saved or discarded. Otherwise one tap would throw away what was typed.
3. **The backend accepts the undo of a move for 30 seconds,** though the button shows for 5, as it does for a registration. Without a limit it would be a way to go backwards.
4. **A number in a search also finds names that contain it.** §4 only says that "12" finds #12. Some restaurants write *Mesa 4* as the customer. With `#` it finds only the number.

### Unchanged on purpose

- **An order nobody finished leaves the queue when the next business day starts,** as the current specs say. It can still be found by search, and moved on or cancelled from there. Keeping it would put every order nobody marked *Entregado* on top of the next morning's queue.
- **Cancelling needs a current user, not a PIN,** and can't be undone.

### Out of scope

- Tickets, *Ver ticket* and PDF (`talonarios`), and any printing (`ticket-printing`).
- The kitchen screen (`kitchen-display`).
- Showing an order's history. It is stored, as before.
- The business day start in *Ajustes*.
- Reopening a cancelled order, or skipping a status.
- Accounting, payments, invoicing, reports.

## Capabilities

### New Capabilities

- `order-queue`: how the orders being worked on are shown and handled: their order, which is next, the next step, undoing a move, cancelling, finished orders and searching.

### Modified Capabilities

- `orders`: adds the allowed status changes, undoing one, cancelling with a reason and searching; the history, the list of today and the live changes cover them.
- `order-entry`: *Pedidos de hoy* is grouped instead of the newest first; a new order is highlighted in its place; the card has the reason of a cancellation; and *Ver pedido existente* also works for an order that left the column.
- `access-control`: moving an order, undoing a move and cancelling need a current user.
- `restaurant-settings`: adds the queue order.

## Impact

- **Database:** no migration. `0005_orders.sql` already has the five statuses, the reason, and a history that accepts new kinds.
- **API:** new `POST /api/orders/{id}/status`, `POST /api/orders/{id}/status/undo`, `POST /api/orders/{id}/cancel` and `GET /api/orders/search`. An order gains its reason and when it was finished, and the list gains the queue order. `PUT /api/orders/settings` accepts either setting. One new error code.
- **Backend:** the orders module and its handlers, and the settings.
- **Frontend:** *Pedidos de hoy* and its cards, the messages above the order bar, and *Ajustes*. No new dependencies.
- **Backups:** nothing to change. A restore brings back the queue order of the backup.
- **Docs:** docs/design.md, DESIGN.md and docs/pending-checks.md.
