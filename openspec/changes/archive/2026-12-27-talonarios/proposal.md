# Proposal

## Why

Managing "talonarios" is one of the restaurant's key requirements: numbered tickets where every number is accounted for. Each order already gets its number when it is registered, but nobody can see a ticket, hand one over as a file, or check that a day's numbers are complete. This change adds that, and lets the restaurant approve the ticket before it buys the printer.

This change implements docs/design.md:
- §5.6 Talonarios and ticket printing, the phase called **Now**.
- §4 **Daily order numbers** (the ticket is identified by date and number) and **Settings** (ticket texts and paper width).
- §5.5 the *Talonarios* and *Ticket* parts of the Manage area.
- §10.1 the layout to use until the restaurant says otherwise.
- §11 proposal 9, `talonarios`.

It also closes the point that docs/pending-checks.md left for this change: the restaurant's name on the ticket.

## What Changes

- **A ticket for every order,** also cancelled ones and those of previous days. It has the restaurant's name, the header text, the number with its business date and time, the customer, the dishes with their notes, the total, who registered it and the footer text.
- ***Ver ticket*** in the **⋯** of every order card and in *Talonarios*. It shows the ticket as the receipt printer will print it, at the chosen paper width. No PIN is asked for.
- ***Generar PDF*** in that dialog. It asks where to save the file and creates it only then. Who did it and when is recorded.
- ***Administrar → Talonarios*.** One business day at a time, today's by default: every number with its time, customer, status (*emitido* or *anulado*) and total, and a check that says whether any number is missing.
- ***Ajustes → Ticket*.** The header text, the footer text and the paper width (80 or 58 mm).

### Departures from docs/design.md

1. **The ticket has the dish's full name.** §4 says that the short name is for "the kitchen screen/tickets later", and the product form says so too. An order only keeps the full name, and using the menu's short name would change old tickets when someone edits it. A long name takes more than one line. The form's hint becomes *para la cocina*.
2. **The ticket says *Para llevar*** when the order is to take away. The layout in §5.6 was written before orders had that.
3. **A cancelled order's ticket says so,** with *ANULADO* and the reason as printed lines. §5.6 doesn't say how. The demo has a tilted stamp, which a receipt printer can't print as text.
4. **Finished cards get a ⋯** with only *Ver ticket*. §5.6 offers it from every card, and finished ones had no menu.
5. **Characters that a receipt printer doesn't have,** such as emoji, are shown as `?`, also in the preview.

### Unchanged on purpose

- **Numbering.** The talonario number is the order's daily number, as today.
- **A ticket isn't stored.** It is built from the order as it is now, and from the current name, texts and paper width.
- ***Talonarios* has no sums of money.** What was sold in a day belongs to `sales-metrics`.

### Out of scope

- Physical printing and everything that comes with it: COPIA, MODIFICADO, *impreso*, copies, the print queue and the printer's settings (`ticket-printing`).
- A logo on the ticket, and a preview of the ticket inside *Ajustes*.
- The business day start in *Ajustes*.
- Showing an order's history. It is stored, as before.
- Accounting, payments, invoicing, reports.

## Capabilities

### New Capabilities

- `tickets`: what a ticket says and how it fits the paper, seeing it, saving it as a PDF, and the control screen of a day's numbers.

### Modified Capabilities

- `orders`: the history also records each PDF, which doesn't count as something that happened to the order. Undoing a move and the time an order was finished stay as they were.
- `order-queue`: every card, finished ones included, offers *Ver ticket*.
- `restaurant-settings`: adds the ticket's texts and paper width; the live changes cover them.
- `access-control`: saving a PDF needs a current user, and seeing a ticket doesn't.
- `app-shell`: the Manage area has the section *Talonarios*.
- `localization`: the words of the ticket come from one file in the backend, which builds it.

## Impact

- **Database:** no migration. The PDF is a new kind in the history, and the ticket settings are new keys.
- **API:** new `GET /api/orders/{id}/ticket`, `POST /api/orders/{id}/ticket/pdf` and `GET /api/tickets`. `GET` and `PUT /api/restaurant` gain the ticket settings. One new error code.
- **Backend:** a new `tickets` module, and small additions to the orders module. New dependency: `pdf-writer`.
- **Frontend:** the ticket dialog, the *Talonarios* screen with its calendar, the **⋯** of the cards, and *Ajustes*. No new dependencies.
- **Desktop app:** permission to open the system's save dialog.
- **Backups:** nothing to change. A restore brings back the ticket settings of the backup.
- **Docs:** docs/design.md, DESIGN.md and docs/pending-checks.md.
