# Design

## Context

See proposal.md for the motivation and the specs for the behavior. What the code has on 2026-12-31:

- **`orders`** has the business day, the service, the status, the total and the time in UTC. `UNIQUE (business_day, daily_number)` is already an index by day.
- **`order_lines`** has every version of each order. The lines of an order are those with its current `version`. They keep the name and the price of the dish, and its ID, but not its category.
- **`backend/src/orders.rs`** is 750 lines. Everything else that reads orders for another purpose is in its own module, as `tickets/` does.
- **`Db`** is one connection behind a mutex. What one `Db::call` reads is from one moment, and nothing else is read or saved meanwhile.
- **`management_routes()`** in `api/mod.rs` asks for manager access, and lets everyone in while the PIN-free mode is on. It only has changes so far. A test in `tests/access_http.rs` reads its source and fails when a route isn't in one of its two lists: what is free in that mode, and what needs a PIN.
- **In the PIN-free mode** each protected action sends a manager's PIN in its own request. `approve` in `lib/access.ts` runs the action, and when it is refused with `pin_required` it shows the pad and runs it again with the PIN.
- **`useAnswer`** (`src/lib/answer.ts`) loads a path, loads it again on some events and after a lost connection, keeps the last answer while another path loads, and drops late answers. Without a path it has nothing.
- **`ManageArea`** keeps each section in the page once it was opened, and leaves the page when Administrar closes. While Administrar is locked it stays, under the PIN pad, but its access has ended.
- **`DayPicker`** takes the current business day and the last day that can be chosen.
- **DESIGN.md** has no charts. Its largest size is 1.875rem.

## Goals / Non-Goals

**Goals:**
- Every figure of the screen comes from one answer, worked out in Rust.
- Nothing in the way orders are saved changes.
- The rules about periods, days without sales and rounding are pure functions, tested without a database.

**Non-Goals:**
- Sums that are stored or kept in memory.
- A general chart component. There are two kinds of bars, and each does one thing.
- Splitting `orders.rs` or `es.ts`, which are over the limit of 250 lines already. The first isn't touched. The second has to stay one file, as `localization` asks.

## Decisions

### 1. Worked out each time, from the orders

The sales are read with three queries over the orders of the period, without a new table, index or migration.

Measured on 2026-12-31 on the development laptop, in a release build, with a database file of 164,250 invented orders (three years at 150 orders a day) with three lines each. It is the whole report, the fastest of five times, in each of three runs:

| Period | Time |
|---|---|
| A day | 0.5 ms |
| A month | 10 to 11 ms |
| A year | 146 to 157 ms |
| Three years | 434 to 440 ms |

`backend/tests/sales_speed.rs` measures it again. Other work on the laptop at the same time makes it slower: one run during the load test of another project went over 300 ms for a year.

- *Alternative:* a table with the sums of each day. It is faster for years, but every edit, cancellation and undo has to correct it, and a restore or a mistake can leave it wrong. A total that doesn't match the orders is worse than one that takes a moment.

### 2. A dish has the category and the name that it has now

The dishes are grouped by their ID and joined with the menu as it is.

- It covers the orders from before this change like the new ones, and it is the menu that the manager knows.
- Correcting the category of a dish also corrects its past sales.
- **The cost:** a report of last month can say something else for a category after a move. The totals, the days, the hours and the dishes never change with it.
- *Alternative:* a `category_id` in `order_lines`, copied when the order is saved, like the name and the price. Past reports would never move. It needs a migration that fills the old lines with the category of that day, which is a guess, and it changes how an order is registered and edited. If the restaurant asks for it later, it can be added then, but the moves made until that day can't be known.

### 3. The API

`GET /api/sales`, in `management_routes()`.

| Request | Period |
|---|---|
| `/api/sales` | Today |
| `/api/sales?period=today`, `yesterday`, `this_week`, `this_month`, `last_month` | The one it names |
| `/api/sales?from=2026-12-01&to=2026-12-10` | Those days, both included |

- **The backend knows what *this week* is.** Then the 04:00 limit, the week from Monday and the end of a month have one owner, tested in Rust. The window asks for the same path again when the business day changes, and gets the new days.
- **No new error code.** The screen never sends what is refused, so `bad_request` is enough.
- **Days after today are refused,** and not left out in silence: the days of the answer are then always the ones that were asked for.
- *Alternative:* only `from` and `to`, with the periods worked out in the window. After 04:00 it would need one request to learn the new day and another one for its sales.
- *Alternative:* one route for each part of the screen. An order registered between two of them would leave parts that don't add up.

```json
{
  "today": "2026-12-30", "from": "2026-12-28", "to": "2026-12-30",
  "totalCentavos": 1250000, "orders": 96, "averageCentavos": 13021,
  "services": {
    "dineIn": { "orders": 70, "totalCentavos": 900000 },
    "takeaway": { "orders": 26, "totalCentavos": 350000 }
  },
  "timeline": {
    "unit": "day",
    "bars": [{ "from": "2026-12-28", "to": "2026-12-28", "orders": 30, "totalCentavos": 400000 }]
  },
  "hours": [{ "hour": 12, "orders": 40, "totalCentavos": 520000 }],
  "categories": [{ "id": 3, "name": "Segundos", "color": "red", "quantity": 80, "totalCentavos": 700000 }],
  "dishes": [{ "id": 11, "name": "Silpancho", "categoryId": 3, "quantity": 30, "totalCentavos": 114000 }],
  "cancelled": { "orders": 4, "reasons": [{ "reason": "El cliente se fue", "orders": 3 }, { "reason": null, "orders": 1 }], "others": 0 }
}
```

- `averageCentavos` is `null` without orders, and `timeline` is `null` for a single day.
- `reason` is `null` for the undone ones. The window has their text already (`es.orders.today.undone`).
- `reasons` has 10 at most, and `others` counts the orders with any other one. Anyone can type a reason, so without a limit a year could send hundreds.
- `dishes` are by quantity. The window orders them by amount: it has all of them, and it is only another view of the same rows.

**The cancelled orders:** `GET /api/sales/cancelled?from=2026-12-01&to=2026-12-31&before=812`, next to the other one.

```json
{ "orders": [{ "id": 811, "businessDay": "2026-12-05", "number": 12, "customerName": "Carla", "reason": "El cliente se fue", "cancelledBy": "Ana" }], "more": true }
```

- It gives 50, the newest first, and only those with a smaller ID than `before`. An ID never changes, so an order that is cancelled meanwhile moves none of the others to another page.
- The window sends the days that are in view, never a name: at 04:00 the list and the figures are still of the same days.
- *Alternative:* page numbers. With one more cancelled order, page 2 would start with the last one of page 1.
- *Alternative:* the orders in the answer of `/api/sales`. It is loaded again with every order, and nobody may open the list.

### 4. The backend module

| File | What it has |
|---|---|
| `sales/mod.rs` | `Report`, and `report(conn, today, period)`, which reads and puts the parts together |
| `sales/period.rs` | `Asked` (what the request says), `Period { from, to }`, and how one becomes the other |
| `sales/totals.rs` | `Sale { day, at, service, total_centavos }`, `Amount { orders, total_centavos }`, and the total, the average, the services and the hours |
| `sales/timeline.rs` | The days or months, with those that have nothing |
| `sales/dishes.rs` | The dishes, and the categories added up from them |
| `sales/cancelled.rs` | How many, and the reasons |
| `sales/cancelled_orders.rs` | The cancelled orders, a page at a time |
| `api/sales.rs` | The two routes |

- **One list of sales.** `totals.rs` reads one row for each order. The total, the average, the services, the hours and the timeline are folds over that list, so they can't disagree. A year at 150 orders a day is about 55,000 small rows.
- **The hour** is the one of `created_at` in the laptop's time, as `tickets/format.rs` writes it. SQLite could do it with `'localtime'`, but then two libraries would decide what time it was. The order of the hours is that of the business day: `(hour + 24 - start) % 24`.
- **The average** is worked out with integers: `(total + orders / 2) / orders`.
- **The timeline** begins on the later of the first day of the period and the day of the first order that the app has. It is counted after that: up to 62 days by day, which always fits two whole months, and by month from there on. A month at either end only covers the days of the period.
- **The categories** are added up from the dishes, so both have the same total.
- **The reasons** are grouped with `text::name_key`, and written as in the latest order that has them.
- *Alternative:* `GROUP BY` for each part. It is shorter to run and longer to write, and each query would repeat what a sale is.

### 5. Who can read them

- **The route goes in `management_routes()`,** so the PIN of Administrar and its lock need nothing new.
- **In the PIN-free mode it also needs a PIN.** `POST /api/manage` with a PIN already gives, in that mode too, an access that remembers whose PIN opened it (`OpenedBy::Manager`). The access without a PIN is another one (`OpenedBy::PinFree`). A new `Access::require_sales_reader(token)` calls `require_manager` and refuses with `PinRequired` when nobody's PIN opened it and the mode is on. The handler calls it before it reads anything.
- **The access is only worth more for the sales.** What needs a PIN for each action still asks for one in its own request (`approve` and `approved` don't look at the access).
- **Turning the mode on ends the access** that Administrar had. In that mode nothing else needs it, and otherwise a PIN from before would still open the sales. Changing only the minutes doesn't end it.
- **In `tests/access_http.rs`** the route goes in `NEEDS_PIN`.
- **This hides the sums, not the orders.** The list of today's orders and *Talonarios* give the total of each order without manager access, as today. Someone who knows how to use the API could add them up. What was asked for is that nobody at the counter sees the sales by using the app.
- *Alternative:* the PIN in the header of each request, as for one action. The sales load again with every order, so the window would have to keep the PIN in memory, and the backend would hash it each time.
- *Alternative:* a separate access only for the sales, next to the one of Administrar. It is one more token, header and way to end it, for what the first one already knows.

### 6. The frontend

| File | What it has |
|---|---|
| `lib/sales.ts` | The types of the answer, `Choice` (a named period, or `{ from, to }`), its path, and `useSales(choice)` |
| `lib/salesText.ts` | The days in view, the label of each bar and the shares, as text |
| `lib/salesLock.ts` | Whether the sales can be read now, asking for the PIN, and when that ends |
| `lib/cancelledOrders.ts` | The cancelled orders of some days, a page at a time |
| `lib/slow.ts` | Whether something has been waited for longer than a moment |
| `components/sales/SalesScreen.tsx` | The section: the period that was chosen, and what goes in it |
| `components/sales/SalesLocked.tsx` | What it shows instead in the PIN-free mode: why, and *Ver ventas* |
| `components/sales/PeriodPicker.tsx` | The six choices, and *Desde* and *Hasta* |
| `components/sales/Figures.tsx` | The total, the orders, the average, and what the amounts are |
| `components/sales/ColumnChart.tsx` | The bars by day, month and hour, with the line that reads them out |
| `components/sales/BarTable.tsx` | Categories, services and reasons: a table whose rows have a bar |
| `components/sales/DishTable.tsx` | The dishes, with their two orders and *Ver todos* |
| `components/sales/CancelledCard.tsx` | How many were cancelled, the reasons and *Ver pedidos* |
| `components/sales/CancelledDialog.tsx` | The list of *Ver pedidos*, with *Ver más* |

- **It loads again** on `orders.changed`, `menu.changed` and `business_day.changed`.
- **While the sales are locked it has no path:** `useAnswer(open ? path : undefined)`. A request would be refused then, and nothing asks again after the PIN, so the screen would keep old figures. Without a path the figures leave the page, and they load again once it opens. The period is in the state of the screen, so it stays. The figures aren't behind the glass of the pad either.
- **They are open** when Administrar is open and, in the PIN-free mode, a PIN was entered for them. `salesLock.ts` holds that, only while the screen is in the page, so closing Administrar ends it.
- **The PIN** is asked for with the pad of the protected actions. `approve` is split in two, so that the pad can be asked for without a refusal first. *Ver ventas* sends the PIN to `POST /api/manage`, and later requests carry that access.
- **It locks again** when the section isn't the one in view any more, whichever way it was left, and after `MANAGE_IDLE_MS` with `watchIdle`. It ends the access in the backend, as closing Administrar does. The rest of Administrar doesn't need it in that mode.
- **A refusal while the sales are in view** (the manager was deactivated, or another window opened its own access) locks them too. `useAnswer` keeps the last answer when a load fails, so it also has to give the code of the refusal.
- **The mode turned on or off elsewhere** needs nothing else: whether they are open is worked out from the mode that there is now.
- **Two dates that cross** are put right where they are chosen: the other end moves to the same day. So the screen never sends a range that is refused, and `DayPicker` needs no first day.
- ***Otras fechas* starts from the days of the answer.** It is disabled until there is one.
- **The figures and the days come from the same answer,** as in *Talonarios*, so they are never of two periods. While another one loads, the last one stays.
- **After 0.3 seconds of waiting** for another period, *Cargando…* appears next to the days with a spinner, and the figures fade. Before that nothing changes, so a quick answer doesn't flash. Loading the same period again after an order says nothing: nobody asked for it.
- **The pages of the list are put together by ID.** An event loads the first page again, and what was already there stays. A cancelled order never stops being one, so no row has to go away.
- **The list is inside what the lock takes out of the page,** so it closes with the figures.

### 7. The charts

| What | Form | Why |
|---|---|---|
| Total, orders, average | Three figures, the total largest | They are single numbers |
| By day or month, by hour | Upright bars from zero | Time goes from left to right, and each bar is a whole day, month or hour |
| Categories, services, reasons | Rows with a bar | Names are long, and they are compared with each other |
| Dishes | A table | There can be 80, with two figures each |

- **One colour:** `--gold-edge`, which the theme already has. Against `card` it is 3.5:1 in light and 5.1:1 in dark, and against the muted track of a row 3.0:1 and 4.7:1. Nothing is told apart by colour, so a legend isn't needed. A category has its dot next to its name, as in *Productos*.
- **HTML and CSS,** without a library. They are rectangles with a height in percent, text keeps the sizes of DESIGN.md, and `rawColors.test.ts` covers them.
- **A line of fixed height below the bars** says what the chosen one has: *jue 24 dic · Bs 1.240,00 · 31 pedidos*. It starts with the highest one. Nothing floats over the bars, and it works the same with the mouse, a finger and the keyboard.
- **The chosen bar** has a muted background as tall as the chart, its label in the text colour, and `--primary` instead of `--gold-edge`. In dark, the background alone was hard to find.
- **Each bar is a button as tall as the chart,** so a low one is as easy to point at. They are one stop for Tab and the arrows move between them, as in the calendar. Its name for screen readers is the text of that line.
- **62 bars fit at 800×600:** each has about 7px there, and 17 at 1366×768. They are never wider than 24px.
- **Labels** go under the bars. Every hour has its own: two digits fit also with 24 at 800×600. Days and months have all of them up to 12, a day in two lines (*jue* and *24*), and one in seven from there on. The highest bar has a thin line with its amount. There is no other axis.
- ***Ver como tabla*** changes the bars for a table with the same rows, for these two charts. The others are tables already.
- *Alternative:* a chart library such as Recharts. It is a new dependency for two kinds of bars, and its text, focus and colours would have to be made to match.
- *Alternative:* a pie for the categories. Two similar slices can't be compared, and there can be more than six.

### 8. The layout

The content is 72rem wide, as in *Productos*. From top to bottom: the title with the days in view, the periods, the figures with what the amounts are beside them, the bars by day or month, the bars by hour, the categories with the services and the cancelled orders beside them, and the dishes. Under 1024px everything is in one column, and the category of a dish goes below its name. Without sales, *Anulados* takes the whole width. With more than five rows of reasons it is taller than the categories, so the services go below these, and both columns end at a similar height.

The user accepted the drawings of the design project on 2026-12-31. What changed with them is already here.

## Risks / Trade-offs

- **Any manager sees the sales,** and not only the owner. → The user knows. A role for the owner is a change of its own.
- **The sales stay in view when the manager gets up** in the PIN-free mode. → They lock after 5 minutes, as Administrar does in the usual mode, and at once when someone goes to another section.
- **An amount is read as money in the drawer.** → The line under the figures says that the app doesn't record payments.
- **The report of a past day changes** when one of its orders is cancelled later, or when a dish changes category. → The first one is right: that order wasn't sold. The second one is decision 2.
- **A very long period holds the database** while an order is being registered. → Under half a second for three years (§1). If a year ever takes over 300 ms on a real laptop, an index with the status, the service and the total of each order would spare reading the orders themselves.
- **Every order loads the sales again** while the screen is open. → Only one laptop registers orders, and whoever does it isn't in Administrar.
- **An order from a day after today,** because the laptop's clock was set back, is in no period. → *Talonarios* doesn't offer those days either. They are back once the clock is right.
- **`floor-plan` changes the same requirement of `access-control`.** → Its tasks already say to compare it with the main specs first. Whichever is archived second keeps both sentences.

## Migration Plan

Nothing to migrate. The database keeps its version, so an older version of the app can still open it, and taking the change out loses no data.
