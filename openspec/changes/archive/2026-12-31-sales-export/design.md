# Design

## Context

See proposal.md for the motivation and the specs for the behavior. What the code has on 2026-12-31:

- **`sales::report(conn, today, period)`** gives everything that *Ventas* shows, from one reading. For a year at 150 orders a day it takes about 150 ms.
- **`Db`** is one connection behind a mutex. What one `Db::call` reads is of one moment, and nothing else is read or saved meanwhile.
- **`tickets/file.rs`** writes a PDF where the user chose: it adds `.pdf`, refuses a name that is taken only with its ending, writes to `.partial` next to it, and renames it. The ending is fixed, and so is the error code, `ticket_pdf_failed`.
- **`useSavePdf.ts`** asks for the place in the desktop app or downloads in a browser, runs once at a time, and says how it ended. `SavePdf`, in `TicketDialog.tsx`, is its button with the spinner and the result.
- **`SalesReader`** refuses whoever can't read the sales. It doesn't say who can, although the access knows whose PIN opened it (`OpenedBy::Manager`).
- **A test in `tests/access_http.rs`** reads the source of `management_routes()` and fails when a route isn't in one of its two lists.
- **The log** has a line for each request, with the path and without what was asked. 14 daily files are kept (`LOG_FILES_KEPT`). No employee is named in it today.
- **`ManageArea`** keeps each section in the page once it was opened, also while Administrar is locked.

## Goals / Non-Goals

**Goals:**
- The file can't disagree with *Ventas*: both come from `report`.
- One way to save a file, for the ticket and for the sales.
- The database is only held while it is read.

**Non-Goals:**
- A general export of any table. There are two sheets, and each one is written by hand.
- Progress in percent. It would need a job in the backend and events, for something that takes seconds.
- Cancelling an export that has started.

## Decisions

### 1. Read everything at once, then let go of the database

One `Db::call` reads the report and the orders into memory. The file is made and written afterwards, in `spawn_blocking`.

Measured on 2026-12-31 with `tests/sales_speed.rs`, in a release build: three years of invented orders at 150 a day, on the development laptop, the best of five.

| Period | Orders | The database is held | The whole export | Memory | File |
|---|---|---|---|---|---|
| A day | 150 | 0.7 ms | 3 ms | | 0.01 MB |
| A month | 4,650 | 15 ms | 51 ms | | 0.16 MB |
| A year | 54,750 | 213 ms | 0.66 s | 70 MB | 1.7 MB |
| Three years | 164,250 | 618 ms | 2 s | 170 MB | 5.1 MB |

A year is under 300 ms, the limit that `sales-metrics` set for itself. The report alone takes 151 ms of those 213. Writing on a slow drive adds to the whole export and not to the database.

- *Alternative:* reading in parts, as docs/design.md §10.7 asks. An order could be edited between two parts, and the sheets wouldn't add up to the same total. It would save the counter a quarter of a second, once.
- *Alternative:* a second connection that only reads. SQLite allows it in this mode, and the counter would never wait. But a restore needs to be the only one that has the database open, so it would have to know about every export.

### 2. The library

`rust_xlsxwriter` 0.108, with its `chrono` feature. It only writes, which is all that is needed, and brings `zip` for the compression.

- **It keeps every cell in memory.** By its own figures 400,000 cells are about 73 MB, and a year has some 440,000. It is freed when the file is done.
- **A year needs about 70 MB** (§1), well under the 200 MB that were set as the limit, so the library's low-memory mode isn't used. That mode keeps one row in memory and the rest in a temporary file. It is the way out if someone ever needs many more years.
- **The app is 2.1 MB larger** with it: 29.0 MB instead of 26.9, on Linux (2026-12-31).
- *Alternative:* CSV. No dependency, but it has one sheet, no types, and Excel reads its commas and accents by the settings of the computer.
- *Alternative:* writing the XML by hand. An `.xlsx` is a zip of several files that have to match each other, and Excel offers to repair one that is slightly wrong.

`calamine` reads the files back in the tests, so that they check what is in the file and not what was meant to be written. It only reads cells, so the tests also use `zip`, in the version that `rust_xlsxwriter` brings, to look into every part of the file: that no customer is in any of them, the fixed first row and the filters.

### 3. The API

| Request | Answer |
|---|---|
| `POST /api/sales/export` `{ "from": "2026-12-01", "to": "2026-12-31", "path": "/home/rosa/ventas.xlsx" }` | 201 `{ "file": "ventas.xlsx" }` |
| `POST /api/sales/export/download` `{ "from": "2026-12-01", "to": "2026-12-31" }` | 200, the file |

- **Both go in `management_routes()`** and take `SalesReader`, which is checked before the body is read. In `tests/access_http.rs` they go in `NEEDS_PIN`.
- **The window sends days, never a name such as *this month*,** as for the cancelled orders: at 04:00 the file is still of the days in view. `Asked::resolve` checks them.
- **One new code,** `sales_export_failed` (409), in `ERROR_CODES`, `shared/error-codes.json` and `es.ts`: *No se pudo guardar el archivo. Compruebe que la carpeta exista y que el archivo no esté abierto en otro programa.*
- **It is a `POST`** although it only reads: it leaves a file and a line in the log.
- **A file that can't be made** (more orders than a sheet has rows) is `sales_export_failed` in both routes.
- **The first one writes on the laptop's own disk,** so it stays for the desktop app, like the one of the ticket (docs/design.md §9).

### 4. The backend

| File | What it has |
|---|---|
| `sales/export/mod.rs` | `Contents { restaurant, made_at, report, orders }`, and `read(conn, moment, period)` |
| `sales/export/orders.rs` | `OrderRow`, and the query of the orders by day and number |
| `sales/export/workbook.rs` | `render(&Contents)`, which gives the bytes of the file |
| `sales/export/blocks.rs` | What each block of *Resumen* says, out of the report |
| `sales/export/summary_sheet.rs` | *Resumen*, which writes those blocks one below the other |
| `sales/export/orders_sheet.rs` | *Pedidos* |
| `sales/export/formats.rs` | Amount, day, time, share, heading |
| `sales/export/labels.rs` | Every Spanish word of the file |
| `saved_file.rs` | What `tickets/file.rs` has: `save(path, ending, bytes)` and `FileError` |
| `api/files.rs` | What the routes that give a file share: the answer, the download, and the refusal with the code of each route |
| `api/sales_export.rs` | The two routes, and the line in the log |

- **`Moment`** already has what `read` needs: the business day and the time.
- **`FileError` no longer has one code.** Each route says which one its failure has, instead of one `From` for all.
- **Who exported:** `require_sales_reader` gives the manager whose PIN opened the access, and `SalesReader` carries them. Before the first manager exists there is nobody, and the line says so.
- **The line** is written once the file is complete, with the manager's ID and name and both days. It doesn't have the path, because a folder can have anyone's name.
- *Alternative:* a table with the exports. It needs a migration and a place to show them. The user chose the log, knowing that it lasts two weeks.
- *Alternative:* the history of the orders, as the PDF of a ticket. An export has thousands of orders, and it happens to none of them.

### 5. The sheets

***Resumen*** is one column of blocks with an empty row between them. The four columns always mean the same, so that the amounts are one below the other:

| Block | A | B | C | D |
|---|---|---|---|---|
| Total | *Total vendido*, *Pedidos*, *Promedio por pedido* | | orders | amount |
| By day | day | | orders | amount |
| By month | first day | last day | orders | amount |
| By hour | *12:00 a 13:00* | | orders | amount |
| By category | category | share | dishes sold | amount |
| By service | *Para aquí*, *Para llevar* | | orders | amount |
| Dishes | dish | category | sold | amount |
| Cancelled | reason, and the total at the end | | orders | |

Above them are the restaurant's name, *Desde*, *Hasta*, *Generado* and what the amounts are. When nothing was sold there is only the total and the cancelled orders, as in *Ventas*.

***Pedidos*:** *Día*, *N°*, *Hora*, *Servicio*, *Estado*, *Total*, *Atendido por*, *Motivo*. Its first row is fixed and has filters.

- **The day and the time are two columns.** The day is the business day, as on the ticket, so an order of 00:30 is in the day before. One column with both would read as the wrong date. The time has no seconds: with them, each program would decide whether 17:14:53 is shown as 17:14, as *Talonarios* does, or as 17:15.
- **An amount** is the centavos divided by 100 when the cell is written, with the format `"Bs" #,##0.00`. Nothing is added up after that. Excel uses decimals anyway, and shows two.
- **A share under 1 %** says *menos de 1 %*, as *Ventas* does. The cell is still a number: its format has that condition.
- **The date that the file was created on** is the moment of the export, and not the one of the computer that the library would take. Then both routes give the same bytes for one moment.
- **The separators are those of the computer.** A fixed text would always look right, and couldn't be added up.
- **Texts are written as texts,** never through a function that guesses the type. Then a reason that begins with `=` can't become a formula.
- **A cancelled order has an empty total,** not a zero: a zero would count in an average.
- **The statuses and services are written again in `labels.rs`,** with the words of `es.ts`. The ticket already does it: the backend can't read the texts of the window.

### 6. The frontend

| File | What it has |
|---|---|
| `lib/useSaveFile.ts` | `FileToSave { name, route, body, texts }`, and `useSaveFile()`: once at a time, choose a place or download, and how it ended |
| `components/SaveFile.tsx` | The button with its spinner, and the result below |
| `components/tickets/useSavePdf.ts` | Only what is of a ticket: its name, its route, and that someone has to be working |
| `components/sales/ExportSales.tsx` | *Exportar a Excel*, for the days in view |

- **Both routes that save follow one rule:** the download is at the same path with `/download`. `api.download` can send a body now.
- **`SalesScreen` has the progress,** and not the button. The button leaves the page when the sales lock, and what happened has to be there after the PIN.
- **The spinner starts when the place is chosen,** and not after 0.3 seconds as *Cargando…*. Someone has just pressed a button and has to see that it worked. *Generar PDF* does the same.
- **The button isn't disabled while it works,** or it would lose the focus. `aria-busy` says it, and a click does nothing.
- **A refusal for lack of access** isn't shown as an error. `pin_required` locks the sales, as when reading them, and `manage_locked` already locks Administrar.
- **The name of the file** is built in `es.ts` from the days of the answer.

### 7. The look

*Drawn on 2026-12-31 in the design project, and accepted by the user the same day.*

- **At the right of the periods,** and below them, still at the right, where they don't fit. In *Ventas* there is nothing else to press, and DESIGN.md puts the button of a page at the right, below its band. With *Otras fechas*, what happened is beside *Desde* and *Hasta*.
- **Soft, not gold.** The chosen period is gold already, and reading the sales is what the page is for. Its icon is `FileSpreadsheetIcon`, from the pack in use.
- **The result goes below the button,** in the success or the danger text colour with its icon, as in the dialog of a ticket. A message that goes away by itself would be missed after a long export.
- **It is 22rem wide at most,** and the name of the file goes whole to its own line when it doesn't fit: it would break in the middle of a date.

## Risks / Trade-offs

- **Whoever has the file sees the sales.** → It has no customer names, and *Ventas* asks where to save it each time. A password on the file was left out.
- **A reason can have a customer's name,** because anyone types it. → It is written as it is. Without the reasons, the cancelled orders say little.
- **Anyone at an unattended laptop can export** during the 5 minutes before the sales lock. → They could also read them. The user preferred it to one more PIN.
- **The record is gone after two weeks.** → The user knows. A table can be added later, but the exports made until then won't be in it.
- **A very long period needs a lot of memory for a moment.** → §2 has the limit and the way out.
- **The app is closed while the file is written.** → The name that was chosen never has half a file. A `.partial` can be left next to it, as with a PDF.
- **Moving the code of the ticket's PDF can break it.** → Task group 2 does only that, and the tests of the ticket don't change what they expect.
- **More than 1,048,575 orders don't fit in a sheet.** → That is 19 years at 150 a day. The export would fail and say that it couldn't be saved.

## Migration Plan

Nothing to migrate. The database keeps its version, so an older version of the app can still open it. Taking the change out leaves the files that were already saved.
