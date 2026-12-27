# Design

## Context

See proposal.md for the motivation and the specs for the behavior. What the code has today:

- **The number exists.** `orders.daily_number` is unique within `business_day`, and undone and cancelled orders keep theirs. Nothing shows a day's numbers together.
- **`backend/src/orders.rs`** reads orders with `find` and `select_by`, and `record()` adds an event to the history. Two things look at an order's *last* event: `last_event()`, which decides whether a move can be undone, and a subquery in `select_by`, which gives `finishedAt`. `order_events.kind` has no CHECK.
- **`/api/restaurant`** has the restaurant's name and publishes `restaurant.changed`. Data from before `first-time-setup` can have no name.
- **`OrderActions`** has the next step and the **⋯** menu, and shows nothing on a finished order.
- **`FolderField`** opens the system's folder picker and sends the path to the backend, which does the writing. In a browser there is no picker.
- **The words on screen** come from `src/strings/es.ts`. The backend has no Spanish text yet.
- **The demo** (`docs/demo/js/app.js`) has the approved look of the dialog and of *Talonarios*. It also prints, which this change doesn't.

## Goals / Non-Goals

**Goals:**
- One ticket, built once in Rust. The screen, the PDF and later the printer only paint its lines, so none of them can say something different.
- Nothing built here is thrown away by `ticket-printing`.

**Non-Goals:**
- A general layout engine. A ticket is lines of text of one width, some in bold.
- Keeping tickets. What was printed and when belongs to the print record of `ticket-printing`.
- Protecting *Talonarios* in the backend. Reading data is open today, and the search already gives any order of any day.

## Decisions

### 1. From an order to lines, in two steps

`Ticket` holds what a ticket says, as values: name, header, number, day, time, customer, lines, total, reason. `layout(&Ticket, Paper)` turns it into `Vec<Line>`, where a `Line` is `{ text, bold }` already padded and wrapped. Both are pure, so they are tested without a database.

- *Alternative:* send the values and let each output lay them out. The preview would then be a second layout, and "exactly as the printer will print it" would depend on keeping two in step.
- **Only bold.** Receipt printers can also double the size, but that halves the columns, and the layout in docs/design.md §5.6 doesn't use it.

### 2. The layout

On 58 mm paper, 32 columns, a cancelled order with 2 *Hamburguesa clásica con queso* and 1 *Coca-Cola* with a note:

```
       PENSIÓN DOÑA ROSA            bold
      Av. 6 de Agosto 1234
--------------------------------
        *** ANULADO ***             bold
Motivo: El cliente se fue
--------------------------------
Talonario N° 12      20/12 00:30    bold
Cliente: Carla
Para llevar
--------------------------------
 2  Hamburguesa clásica Bs 48,00
    con queso
 1  Coca-Cola            Bs 8,00
    sin hielo
--------------------------------
TOTAL                   Bs 56,00    bold
Atendido por: Ana
--------------------------------
            Gracias
```

- **Columns:** `Paper::Mm80` has 48 and `Paper::Mm58` has 32. Those are the usual ones of a 203 dpi printer with its standard font: 1.5 mm per character, on 72 and 48 mm of printable width.
- **A dish** has 2 columns for the quantity, 2 spaces, the name, and the amount at the right. The name wraps in its own column, below itself. With the largest amount possible (*Bs 9.899.999,01*) it still has 12 columns on 58 mm.
- **Wrapping** is between words. A word longer than its column is split.
- **The name of the restaurant** is in capitals, as in docs/design.md §5.6.
- **The rule before the footer** is left out when there is no footer. A rule never comes first.
- **Rules are hyphens,** which every printer and font has.

### 3. Characters

`printable()` leaves only what Windows-1252 has. A receipt printer has a code page like it, and the PDF's standard fonts use it. An unknown character loses its accents (`unicode-normalization` is already a dependency), and what is still unknown becomes one `?` for the whole run, because an emoji can be several characters.

It runs when the `Ticket` is built, before the layout, so that every output has the same widths.

### 4. Spanish and formats in the backend

The ticket's words are in `tickets/labels.rs`, and nothing else in the backend is in Spanish. `tickets/format.rs` writes amounts, with the cases of `src/lib/money.test.ts` as its tests, and the date as `20/12 00:30`: the order's business day, and its time in the laptop's time zone.

*Alternative:* the window sends the words. The kitchen screen and the printer would need them too, and docs/design.md §7 says that the backend renders tickets, never the UI.

### 5. API

| Request | Needs | Success |
|---|---|---|
| `GET /api/orders/{id}/ticket` | app token | 200 `{ paperMm, columns, lines: [{ text, bold }] }` |
| `POST /api/orders/{id}/ticket/pdf` `{ "path": "/home/ana/talonario-2026-12-20-N12.pdf" }` | current user | 201 `{ "file": "talonario-2026-12-20-N12.pdf" }` |
| `GET /api/tickets?day=2026-12-20` | app token | 200 `{ businessDay, today, orders, missing: [{ from, to }] }` |
| `GET /api/restaurant` | app token | adds `ticket: { header, footer, paperMm }` |
| `PUT /api/restaurant` `{ "name"?, "ticket"? }` | manager access (free in the PIN-free mode) | 200, as today |

- **One new code,** `ticket_pdf_failed` (409), in `ERROR_CODES`, `shared/error-codes.json` and `es.ts`: *No se pudo guardar el PDF. Compruebe que la carpeta exista y que el archivo no esté abierto en otro programa.*
- **The answer names the file,** because the backend can add `.pdf` to what was typed.
- **`PUT /api/restaurant` takes either field,** as `PUT /api/orders/settings` does. A body without any is `bad_request`, and so is `null`. The setup keeps sending only the name.
- **`orders` are whole orders,** the ones every other route gives. *Talonarios* needs the number, time, customer, status, reason and total, and the dialog needs the order for its title.

### 6. The PDF

`tickets/pdf.rs` uses `pdf-writer` 0.16. It is small (four tiny dependencies), and it takes care of the file's structure and of escaping the text.

- **Courier and Courier-Bold,** two of the fonts that every PDF reader brings, with `WinAnsiEncoding`. Nothing is embedded and the file is about 2 KB.
- **The real size:** 1.5 mm per character (a font of 7.09 pt), 3.75 mm per line, 4 mm above and below. The page is 80 or 58 mm wide and as long as the lines need.
- **Not compressed,** so a test can read the text of the file and compare it with the lines.
- **Tried out** on 2026-12-27 in a throwaway program: both widths, accents, `€`, and the text read back with `pdftotext`.

*Alternatives:*
- *Printing the page to PDF from the webview:* another layout, a dialog of its own, and different on Linux and Windows.
- *Embedding a font:* it would look the same everywhere, but needs a font file in the app, a second crate to cut it down, and makes a bigger file. It stays possible without touching anything else.

### 7. Writing the file

The window asks for the place with `save()` of the dialog plugin, which is already used for folders, and sends the path. The capability gains `dialog:allow-save`.

1. The path has to be absolute, or it is `bad_request`.
2. Without `.pdf` at the end, it is added. The system then hasn't asked about a file with that name, so if there is one it is refused.
3. The PDF is written as `<name>.partial` next to it and renamed, as backups are. If anything fails, the partial file is removed.
4. The event is recorded.

The database is only locked to read the ticket and to record it, so a slow USB stick doesn't hold up the app.

- *Alternative:* the backend sends the bytes and the window writes them. That needs another plugin and permission to write files from the page, and the history would depend on the window saying that it finished.

### 8. The history, without a migration

A new event kind, `pdf_saved`, with the order's status before and after it, which are the same. docs/design.md §5.6 asks for it in the order's history.

**It must not be the "last event" of an order.** `last_event()` and the subquery of `finishedAt` skip it, with one shared condition. Otherwise a PDF would take away *Deshacer*, and would keep a finished card in *Terminados* for 10 more minutes.

No `orders.changed` is published: nothing that a window shows has changed.

- *Alternative:* a table of its own. The print record of `ticket-printing` will need one, with a result and the kind of ticket, but its columns depend on the printer.

### 9. Ticket settings

Keys `ticket.header`, `ticket.footer` and `ticket.paper_mm`, in `tickets/settings.rs`, because `settings.rs` is already long. Missing or unreadable values are empty texts and 80 mm. Texts are saved without spaces around them or at the end of a line, and the limits are checked after that. An empty line between two others stays.

### 10. A day and its gaps

`tickets/control.rs` reads the day with a new `orders::of_day`, by number, and goes through it once to find the numbers that are missing, as ranges. A single wrong number like 9999 would otherwise be thousands of entries.

A missing last number can't be seen: nothing says that it existed. In normal use none can be missing at all, because the number is given in the transaction that saves the order. The check is for data that was changed or damaged outside the app, and it replaces counting stubs.

### 11. The dialog

`TicketDialog` gets the order and today's business day. `useTicket` in `lib/tickets.ts` loads the ticket and loads it again on `orders.changed`, `access.changed`, `restaurant.changed` and a reconnection. An answer to an older request is dropped, as in `lib/menu.ts`.

- **Paper on the left, the rest on the right:** the status, *Vista previa · papel de 80 mm*, *Generar PDF* and *Cerrar*. In a narrow window the second part goes below. Only the paper scrolls, so the buttons stay in view.
- **`TicketPaper`** paints each line with its spaces kept, in the system's monospace font, on a paper as wide as its columns. It is real text for screen readers, except the rules, which are hidden from them.
- **The paper is light in both themes.** Its colours are new names in `index.css`, with their pairs in `theme.test.ts`.
- **What happened with the PDF is said in the dialog,** below its button. The app's messages are at `z-40`, under a dialog's backdrop.
- **Busy from the click until the end,** the system's dialog included, so a double click asks once. The button isn't `disabled`, which would lose the focus.
- **Without a current user,** which only happens in *Administrar*, it says to choose who is working before asking for a place.
- **In a browser,** *Generar PDF* isn't there. `isDesktopApp()` moves from `FolderField` to `lib/backend.ts`.
- **The file name** is built in the window, in `es.ts`: *talonario-2026-12-20-N12.pdf*. It has the year, unlike the demo's, and sorts by date.

### 12. ⋯ on every card

`MoreMenu` moves out of `OrderActions` to its own file. *Ver ticket* is its first entry, and *Anular pedido* comes only on an active order.

- **On a finished card** it goes at the right of the line with the reason or the time, so the card isn't much taller.
- **While an order is being edited** its **⋯** stays disabled, as `order-queue` says. The ticket would show the order as it was before the edit.
- **The focus** goes back to that **⋯** with `moreButtonOf`, as after *Anular pedido*. A cancelled order now keeps its **⋯**, down in *Terminados*, so the focus goes there without scrolling the queue to it.
- **The cancel dialog** gains the sentence it was waiting for: *El ticket queda como anulado.*

### 13. *Talonarios*

`TicketsScreen` keeps the day that was chosen, or none for today. With none it asks for the day without a date, and the backend decides, so it moves on by itself on `business_day.changed`.

- **The heading's day comes from the answer,** like the rows. While another day loads, the old rows never appear under the new date.
- **The day in the list:** time only, since the heading has the date. The reason goes below the customer, in the muted colour.
- **Sections of *Administrar* stay in the page once opened,** so the chosen day is kept, and lost when *Administrar* closes. It opens on today again.
- **The section** is called `tickets` in the code, and it goes after *Empleados*.

**The calendar** is our own: `lib/calendar.ts` has the weeks of a month and moves between days, and `DayPicker` shows it in a Radix popover. It has one tab stop, the arrows move by day and week, and PageUp and PageDown by month. `es.dates` gains the names of the months and days.

- *Alternative:* `<input type="date">`. It shows dates in the system's language and order, and its popup doesn't follow the theme.
- *Alternative:* `react-day-picker`. It brings a date library for something that needs one month and no ranges.

### 14. *Ajustes → Ticket*

`TicketSettings.tsx`, right after the restaurant's name, because both go on the ticket. Two text areas and the width as `RadioPills`, with one *Guardar*. The header's example is an address and a phone number, since docs/design.md §10.1 puts them there.

### 15. Files

Limits for new code: 250 lines per file, 10 per function body and 3 parameters. What needs more is grouped: `Ticket`, `TicketSettings`, and `PdfSaved { order, employee }`.

| | New | Changed |
|---|---|---|
| Backend | `src/tickets/`: `mod.rs`, `layout.rs`, `wrap.rs`, `paper.rs`, `labels.rs`, `format.rs`, `pdf.rs`, `file.rs`, `settings.rs`, `control.rs`; `src/api/tickets.rs`, `tests/tickets.rs`, `tests/ticket_layout.rs`, `tests/tickets_http.rs` | `src/lib.rs`, `src/orders.rs`, `src/settings.rs`, `src/api/mod.rs`, `src/api/error.rs`, `src/api/restaurant.rs`, `Cargo.toml`, `tests/orders.rs`, `tests/restaurant_http.rs` |
| Frontend | `lib/tickets.ts`, `lib/calendar.ts` and their tests; `components/tickets/`: `TicketDialog`, `TicketPaper`, `useSavePdf`, `TicketsScreen`, `DayPicker` and their tests; `components/orders/`: `MoreMenu.tsx`, and `StatusBadge.tsx`, taken out of `OrderCard`; `components/settings/TicketSettings.tsx` and its test, `test/fakeTickets.ts` | `lib/backend.ts`, `lib/restaurant.ts`, `components/orders/`: `OrderActions`, `OrderCard`, `CancelDialog`, `TodaysOrders`, `OrderView`; `components/ui/form.tsx`, `components/manage/ManageArea.tsx`, `components/settings/SettingsScreen.tsx`, `components/backups/FolderField.tsx`, `strings/es.ts`, `index.css`, `theme.test.ts`, `test/fakeBackend.ts` |
| Desktop | | `capabilities/default.json` |

`orders.rs`, `settings.rs`, `SettingsScreen.tsx`, `OrderView.tsx` and `fakeBackend.ts` are already over the limit. They only get what can't go elsewhere: `of_day`, `record_pdf` and the condition of §8, access to `get` and `set`, one line for the new section, the state of the dialog, and the new routes. Splitting them isn't part of this change.

## Risks / Trade-offs

- [Some 80 mm printers have 42 columns, not 48] → The columns are in one place, `Paper`. When the printer is known, `ticket-printing` adds what it needs, and every output follows.
- [A PDF reader without Courier uses another font] → The PDF format expects every reader to have it or one of the same width. It is checked by hand in Edge on Windows and on a phone. If one fails, a font can be embedded (§6).
- [A route that writes a file where it is told] → Only on this laptop, with the app's token and a current user, always a ticket and always `.pdf`. The change that opens the backend to the local network has to leave this route out.
- [The file is written and then recording it fails] → The window says that something went wrong although the file is there. Trying again replaces it. The other order would record PDFs that don't exist.
- [An old ticket shows today's name, texts and width] → On purpose: only the order is kept. If the restaurant needs the original, the print record is the place.
- [The laptop's time zone changes] → The time on the ticket changes with it, as on the cards. The date doesn't, because it is stored.
- [Someone expects the short name on the ticket] → The hint of the form no longer promises it.

## Migration Plan

- The schema doesn't change. Every existing order has a ticket from the first start, with an empty header and footer.
- The backend and the UI ship together, so no other client is affected.
- Rollback: the previous version opens the same database. It doesn't know `pdf_saved`, so on an order whose last event is one, undoing a move fails with an internal error, and a finished order counts as finished when the PDF was saved. Nothing is lost.
