# Proposal

## Why

*Ventas* only shows the sales on screen. The client may want them in a file, to keep them or to work with them outside the app, and today someone would have to copy them by hand.

This change implements docs/design.md:
- §2 Scope, **export of the sales**.
- §10.7 Export to Excel or PDF, with its three points to decide.
- §11 proposal 15, `sales-export`.

It uses the periods and the rules of §10.4, which `sales-metrics` built.

## What Changes

- ***Exportar a Excel* in *Ventas*.** It makes an Excel file with the sales of the days in view, and asks each time where to save it.
- **Two sheets.** *Resumen* has what *Ventas* shows. *Pedidos* has one row for each order, also the cancelled ones, with their reason.
- **Real numbers and dates,** so that Excel can add them up, sort them and filter them.
- **The button says that it is working,** with a spinner and *Generando archivo…*, until the file is complete. The rest of the app can be used meanwhile, and registering an order doesn't wait for the file.
- **Each export leaves a line in the app's log:** whose PIN opened the sales, when, and which days.

### Decided here, from §10.7 *(2026-12-31, with the user)*

1. **What goes in the file:** the summary and the list of orders. Customer names are left out: a file has no PIN, and the day and the number are enough to find an order in *Talonarios*. The dishes of each order are left out too: they would triple the rows, and the summary has the totals by dish.
2. **Who can make it:** whoever can read the sales at that moment, without another PIN. The same sales are already in view, and they lock after 5 minutes without use.
3. **Where it is saved, and whether it is recorded:** the system's dialog asks each time, as *Generar PDF* does. The record is a line in the log and not in the database. The app keeps 14 daily log files, so that record is gone after two weeks. The user knows.

### Departures from docs/design.md

1. **There is no PDF.** §10.7 plans one of the summary. The user left it for later.
2. **The orders aren't read in parts.** §10.7 asks for it so that the counter doesn't wait. Reading a year at once takes about as long as *Ventas* already takes, and the database is free while the file is made. The figures are in design §1.

### Unchanged on purpose

- **What *Ventas* shows,** its periods, its charts and its lock.
- **Orders:** what is stored of them, and their history. An export isn't something that happened to an order.
- ***Generar PDF*** of a ticket does what it did. Only where its code is changes.

### Out of scope

- A PDF of the summary, and printing it.
- Customer names, the dishes of each order, and reservations in the file.
- Charts inside the file, and a password on it.
- A list of the exports in the app, or a record that lasts longer than the log.
- Exports that happen by themselves or are sent anywhere.
- Accounting, taxes, payments and invoicing. The amounts are order totals, and the file says so.

## Capabilities

### New Capabilities

None. The export is one more way to read the sales, with the same periods and rules.

### Modified Capabilities

- `sales`: the export, what the file has and leaves out, what the screen says meanwhile, what happens when it can't be saved, and its line in the log.
- `access-control`: exporting the sales needs manager access, as reading them does.
- `pin-free-mode`: exporting them needs a manager's PIN there, the one that already opened *Ventas*.
- `localization`: the words of the file come from the backend, as those of a ticket. Its amounts are numbers, and the program that opens it writes their separators.

## Impact

- **Database:** no migration. The export only reads.
- **API:** two new routes, `POST /api/sales/export` and `POST /api/sales/export/download`, and one new error code, `sales_export_failed`. No new event.
- **Backend:** a new part of the `sales` module. The code that saves a ticket's PDF moves out of `tickets` so that both use it. The check of who reads the sales also says who it was.
- **Frontend:** the button in *Ventas*. The code that chooses a place, saves and says how it ended moves out of the ticket so that both use it.
- **New dependencies:** `rust_xlsxwriter` to write the file (MIT or Apache-2.0), and `calamine` to read it back, only in tests.
- **Order of the changes:** it doesn't depend on `floor-plan`, which is planned and not started. Both change the same requirement of `access-control`, so the second one to be archived has to keep what the first one wrote.
- **Docs:** docs/design.md, DESIGN.md and docs/pending-checks.md.
- **Design project:** the button and its states are drawn there first, as docs/design.md §11 asks.
