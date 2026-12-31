# Tasks

> Before group 1: if `floor-plan` was archived since 2026-12-31, compare the modified requirement of `access-control` with the main spec.

## 1. The screen in the design project

- [x] 1.1 Draw *Ventas* in the design project in Claude, in light and dark and with invented data: today, a week with a closed day, two whole months, a year by month, *Otras fechas* with its calendar, a chart as a table, all the dishes, a day with only cancelled orders, no orders, a load that failed, *Ventas* asking for the PIN in the PIN-free mode, and at 800×600. Add the line of the PIN-free dialog and the new entry of the navigation, and join them in the *Prototype* board; verify that each state of the `sales` spec that has a look of its own is there
- [x] 1.2 Show them to the user, and write what changes into the specs and design §7 and §8 of this change; verify that the user has accepted them before group 4 starts
- [x] 1.3 Draw what was decided with the user: *Cargando…* over a period that takes long, *Otros motivos*, *Ver pedidos* and its list. Rename the drawing of a day with only cancelled orders; verify that the list, *Ver más* and *Cerrar* work in the board

## 2. The sales in the backend (`sales`)

- [x] 2.1 Write `sales/period.rs` as in design §3; verify with Rust tests: each named period on a Monday, a Wednesday and a Sunday, on 1 January, on 31 March and on 1 March of a leap year, a range of one day, and each refusal of *Periods that are refused*
- [x] 2.2 Write `sales/totals.rs`; verify with Rust tests: each status, a cancelled and an undone order, an average rounded down and up and without orders, one service only, 03:59 and 04:00, the hours from 12 to 0 with those in between, and two days added into one hour
- [x] 2.3 Write `sales/timeline.rs`; verify with Rust tests: one day, a day without sales in the middle, 62 and 63 days, a month cut at each end, December to January, and a first order inside, before and after the period
- [x] 2.4 Write `sales/dishes.rs`; verify with Rust tests: an edited order, a price changed between two orders, a dish renamed, moved to another category and hidden, a hidden category, two dishes with one name, and the same quantity with different amounts
- [x] 2.5 Write `sales/cancelled.rs` and `report`; verify with Rust tests: reasons that differ in case, accents and spaces, undone ones, none, and a month of invented orders of every kind where each part adds up to the total and to the number of orders
- [x] 2.6 Measure `report` in a release build with a database file of three years at 150 orders a day; verify that a year takes under 300 ms on the development laptop, and write the times in design §1. If it takes longer, add an index in a migration and measure again
- [x] 2.7 Update docs/design.md §10.4 with what was decided, its question for the restaurant included; verify that it matches the `sales` delta
- [x] 2.8 Limit the reasons to 10 and add up the rest; verify with Rust tests: 10, 11 and 12 different ones, and that they add up to the number of cancelled orders
- [x] 2.9 Write `sales/cancelled_orders.rs`; verify with Rust tests: what each row has, one that was undone, who cancelled it when someone else registered it, only those of the days, 50 and 51, the page after the first one, and one cancelled between two pages
- [x] 2.10 Write in docs/design.md §10.4 the limit of the reasons, *Ver pedidos*, and what an export to Excel or PDF has to solve; verify that it matches the `sales` delta

## 3. The route and its access (`sales`, `access-control`, `pin-free-mode`)

- [x] 3.1 Add `GET /api/sales` to `management_routes()`, and to the lists of `tests/access_http.rs`; verify with Rust HTTP tests: the whole answer of design §3, without a period at 02:00 and at 04:00, each named period, a range, each refusal with `bad_request`, `manage_locked` without access and after closing, the menu and the orders still read without access, and no event
- [x] 3.2 Add the check of the PIN-free mode as in design §5, with the route in `NEEDS_PIN`; verify with Rust tests: `pin_required` without an access and with one given without a PIN, read with a manager's PIN, refused with a receptionist's and with a wrong one, after closing and once that manager is deactivated, the mode turned on with Administrar open, only its minutes changed, the mode turned off, and a new recovery code that still needs its own PIN
- [x] 3.3 Add a restore to the tests; verify that the sales are those of the backup's orders afterwards
- [x] 3.4 Update docs/design.md §3 (who can read the sales), §3.1 (what still needs a PIN, and how long this one lasts) and §5.6 (where the sums are); verify that they match the `access-control` and `pin-free-mode` deltas
- [x] 3.5 Add `GET /api/sales/cancelled`, also to the lists of `tests/access_http.rs`; verify with Rust HTTP tests: its answer, the next page, `bad_request` without one of the days and for days that make no period, and the same refusals as `/api/sales`

## 4. The section, the period and the figures (`app-shell`, `sales`)

- [x] 4.1 Write `lib/sales.ts`, `lib/salesText.ts` and `test/fakeSales.ts`; verify with Vitest: the path of each choice, loaded again after each event of design §6 and after a lost connection, a late answer dropped, the days in view for one day, for several and in another year, the label of a day, a month and part of a month, and shares of 75 %, 100 %, 0,4 % and 0
- [x] 4.2 Write `PeriodPicker`; verify with React Testing Library tests: the six choices with the mouse and the keyboard, *Otras fechas* from the days in view, *Desde* after *Hasta* and the other way round, days after today disabled, and *Otras fechas* disabled before the first answer
- [x] 4.3 Add the section *Ventas* to `ManageNav` and `ManageArea`, with only its title in `SalesScreen`; verify with React Testing Library tests: its place in the navigation, and the area still opening on *Productos*
- [x] 4.4 Write `Figures` and the rest of `SalesScreen`, with the texts in `es.ts`; verify with React Testing Library tests: the period kept while switching sections and today again after closing Administrar, each scenario of *Ventas screen*, *What the amounts are*, *Nothing to show in Ventas* and *Ventas stays current*, only cancelled orders, and *Ventas after it locks* in the usual mode, with no figure in the page while it is locked
- [x] 4.5 Write `lib/slow.ts` and *Cargando…*; verify with React Testing Library tests: *A period that takes long*, *A period that is quick*, the first load, and nothing said when an order loads the same period again

## 5. The charts and the tables (`sales`)

- [x] 5.1 Update DESIGN.md with the charts of design §7: their forms, colour, sizes, labels and motion; verify that it matches what the user accepted in task 1.2
- [x] 5.2 Write `ColumnChart` with its table; verify with React Testing Library tests: each scenario of *Read a chart*, the highest bar read out at first, bars at zero, one bar, 24 hours and 62 days, the labels that are shown, and the chosen bar after the figures change; and with `src/theme.test.ts`: the colour of the bars on the card and on the track, in light and dark
- [x] 5.3 Write `BarTable` for categories, services and reasons; verify with React Testing Library tests: the order, the shares, a very small one, *Para llevar* at zero, an undone order, no cancelled orders, and *Otros motivos* last
- [x] 5.4 Write `DishTable`; verify with React Testing Library tests: both orders, a tie, 10 and 14 dishes with *Ver todos*, two with the same name, and the order that was chosen kept when an order arrives
- [x] 5.5 Write `CancelledCard`, `CancelledDialog` and `lib/cancelledOrders.ts`; verify with React Testing Library tests: each scenario of *Which orders were cancelled*, the whole width without sales, and the focus after closing the list

## 6. The PIN-free mode (`pin-free-mode`)

- [x] 6.1 Write `lib/salesLock.ts` and `SalesLocked`, split `approve`, and give the code of a refusal in `useAnswer`; verify with React Testing Library tests: the list of *Ver pedidos* closed too, each scenario of *Ventas asks for the PIN* and *How long the PIN for the sales lasts*, a wrong PIN, *Olvidé mi PIN*, the mode turned on and off in another window, the focus after the pad closes, no figure in the page while it is locked, and every existing test of the pads unchanged
- [x] 6.2 Add seeing the sales to the dialog of the PIN-free mode, with what still needs a manager's PIN, and to what *Ajustes* says while it is on; verify with a React Testing Library test
- [x] 6.3 Update docs/design.md §3.1 (the text of the dialog), §5.5 (the navigation and the section) and §11; verify that they match the code

## 7. Integration check

- [x] 7.1 Run `npm test`, `npm run lint` and `openspec validate sales-metrics --strict`; verify that all pass
- [x] 7.2 Run the packaged app on Linux with a copy of a data folder that has several days of orders: add up one day by hand from *Talonarios* and compare it with *Ventas*, then edit one order, cancel another one and register one after midnight; verify that the total, the parts and the number of *anulados* are right each time
- [x] 7.3 In the same run, at 1366×768, 1920×1080 and 800×600, in light and dark, with only the keyboard and with reduced motion; verify that everything can be reached, that 62 bars and their labels fit, and that nothing scrolls sideways
- [x] 7.4 In the same run, let Administrar lock on *Ventas* and open it again. Then turn the PIN-free mode on, enter the PIN in *Ventas*, leave it, come back, and let it lock and hide the screen; verify that the figures are only in view after a PIN, and that the rest of Administrar never asks for one
- [x] 7.5 Update docs/pending-checks.md with the hand checks for Windows (the charts at 125% and 150% scale), for a touch screen (choosing a bar with a finger) and for a screen reader; verify that nothing skipped in this change is missing from it

## Workflow follow-up

- Review the change, for example with `/code-review` and `/design-audit`, and commit when asked.
- Archive the change once it is accepted, which adds `sales` to the main specs.
- Next in docs/design.md §11: `floor-plan`, or `ticket-printing` once the printer arrives.
