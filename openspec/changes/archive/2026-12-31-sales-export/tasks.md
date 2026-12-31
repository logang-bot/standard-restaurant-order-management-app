# Tasks

> Before group 1: if `floor-plan` was archived since 2026-12-31, compare the modified requirement of `access-control` with the main spec.

## 1. The button in the design project

- [x] 1.1 Draw *Exportar a Excel* in *Ventas* in the design project in Claude, in light and dark: ready, *Generando archivo…* with its spinner, saved, failed, with *Otras fechas* open, and at 800×600. Join them in the *Prototype* board; verify that each state of the `sales` delta that has a look of its own is there
- [x] 1.2 Show them to the user, and write what changes into the specs and design §7 of this change; verify that the user has accepted them before group 5 starts

## 2. One way to save a file, in the backend (`tickets`)

- [x] 2.1 Move `tickets/file.rs` to `saved_file.rs`, with the ending as a parameter, and have each route say the error code of its failure, as in design §4; verify that every existing test of the ticket's PDF passes without changing what it expects, and with Rust tests of `saved_file.rs` for `.pdf` and `.xlsx`: the ending added, one that is there in capitals, and a name that is taken only with its ending

## 3. The file (`sales`, `localization`)

- [x] 3.1 Add `rust_xlsxwriter` with `chrono`, and `calamine` for the tests; verify that `cargo build` and the packaging on Linux succeed, and write in design §2 how much larger the app is
- [x] 3.2 Write `sales/export/mod.rs` and `orders.rs`; verify with Rust tests: each status, a cancelled and an undone order, an edited one, 03:59 and 04:00, the order of the rows across two days and after midnight, who registered an order that someone else cancelled, only those of the days, and no restaurant name
- [x] 3.3 Write `formats.rs`, `labels.rs`, `orders_sheet.rs` and `workbook.rs`; verify with Rust tests that read the file back: the headings, each column with its type, a cancelled order without a total, the reason *=1+1* as a text, accents and an emoji in a reason, the totals adding up to the one of the report, and no name of a customer in any part of the file
- [x] 3.4 Write `summary_sheet.rs`; verify with Rust tests that read the file back: a month of invented orders where each figure is the one of `report`, one day without the block by day, 62 and 63 days, a month that begins on the 15th, 14 dishes, *Otros motivos*, only cancelled orders, no restaurant name, and the text that says what the amounts are
- [x] 3.5 Open one file with LibreOffice; verify that nothing is repaired, that a column of totals can be sorted, filtered and added up, that the headings stay in view, and that no column shows *####*
- [x] 3.6 Add the export to `tests/sales_speed.rs`, and measure it in a release build with three years at 150 orders a day: how long the database is held, the whole time, the memory and the size of the file, for a month, a year and three years; verify that a year holds the database for less than 300 ms, and write the times in design §1. If a year needs more than 200 MB, use the low-memory mode of design §2 and measure again
- [x] 3.7 Update docs/design.md §10.7 with what was decided: what goes in the file, that there is no PDF yet, and that the orders are read at once; verify that it matches the `sales` delta

## 4. The routes, who can export and the log (`sales`, `access-control`, `pin-free-mode`)

- [x] 4.1 Have `require_sales_reader` and `SalesReader` say which manager it is; verify with Rust tests: with a PIN in the usual and in the PIN-free mode, before there is a manager, and that `/api/sales` and `/api/sales/cancelled` answer as before
- [x] 4.2 Add `POST /api/sales/export` and `POST /api/sales/export/download` to `management_routes()`, and to `NEEDS_PIN` in `tests/access_http.rs`, with the new error code in its three places; verify with Rust HTTP tests: the file and its answer, the same bytes from both routes at one moment, a name without `.xlsx`, `sales_export_failed` for a folder that isn't there with the old file as it was and nothing left behind, `bad_request` for each path and each pair of days of the delta, `manage_locked` and `pin_required` without any file, and no event
- [x] 4.3 Write the line in the log; verify with Rust tests: the manager and both days after saving and after downloading, the manager and not the current user, no line after a failure, and no amount, customer nor path in it, also at the most detailed level
- [x] 4.4 Verify with a Rust test that an order is registered while a file is being written to a place that doesn't end
- [x] 4.5 Update docs/design.md §3 and §3.1 (exporting is like reading the sales) and §9 (the route that takes a path stays for the desktop app); verify that they match the `access-control` and `pin-free-mode` deltas

## 5. The button (`sales`)

- [x] 5.1 Write `lib/useSaveFile.ts` and `components/SaveFile.tsx` out of the ticket's, and let `api.download` send a body; verify that every existing test of *Generar PDF* passes without changing what it expects, and with a Vitest test of `api.download` with and without a body
- [x] 5.2 Update DESIGN.md with the button of design §7: its place, its look, what it says while it works and where the result goes; verify that it matches what the user accepted in task 1.2
- [x] 5.3 Write `ExportSales` and put it in `SalesScreen`, with its texts in `es.ts`; verify with React Testing Library tests: each scenario of *Export the sales*, *Say that the file is being made*, *Say how the export ended* and *Export outside the desktop app*, the name for one day and for several, and the button in its place with *Otras fechas* open
- [x] 5.4 Join it with the lock of the sales; verify with React Testing Library tests: each scenario of *Who can export the sales* in the usual and in the PIN-free mode, a file that ends while the sales are locked, no error shown for a refusal of access, and each scenario of *The export can't be saved* that has something on screen
- [x] 5.5 Update docs/design.md §2, §5.5 and §11; verify that they match the code

## 6. Integration check

- [x] 6.1 Run `npm test`, `npm run lint` and `openspec validate sales-export --strict`; verify that all pass
- [x] 6.2 Run the packaged app on Linux with a copy of a data folder that has several days of orders: export today, a month and *Otras fechas*, and compare each figure of *Resumen* with *Ventas*, and the rows of one day with *Talonarios*; verify that they are the same
- [x] 6.3 In the same run, with a year of invented orders: export it and register an order meanwhile; verify that the spinner is there until the end and that the order is saved at once
- [x] 6.4 In the same run, at 1366×768 and 800×600, in light and dark, with only the keyboard and with reduced motion; verify that the button and its result can be reached and read, and that nothing scrolls sideways
- [x] 6.5 Update docs/pending-checks.md with the hand checks for Windows: the system's dialog, opening the file in Excel in Spanish, saving over one that is open in Excel, and the result with a screen reader; verify that nothing skipped in this change is missing from it

## Workflow follow-up

- Review the change, for example with `/code-review` and `/design-audit`, and commit when asked.
- Archive the change once it is accepted, which adds the export to the main specs.
- The PDF of the summary, if the client asks for it, is a change of its own.
