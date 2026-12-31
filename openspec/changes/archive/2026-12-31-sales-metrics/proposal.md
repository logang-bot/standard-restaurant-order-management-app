# Proposal

## Why

The client asked for the sales report and other useful metrics, for today or for any range of dates. The app already records everything they need, but it adds nothing up: whoever wants to know what was sold in a day has to add the tickets by hand.

This change implements docs/design.md:
- §2 Scope, **Sales metrics**.
- §10.4 Sales metrics, with its starting point and the three points to decide in the proposal.
- §11 proposal 14, `sales-metrics`.

It also takes over the sums of money that §5.6 leaves out of *Talonarios*.

## What Changes

- ***Administrar → Ventas*,** a new section between *Empleados* and *Talonarios*. It opens on today.
- **Periods:** *Hoy*, *Ayer*, *Esta semana*, *Este mes*, *Mes pasado*, and *Otras fechas* with a first and a last day. Always business days.
- **What it shows:** total sold, number of orders and average per order; sales by day or by month, and by hour; by category; for here and to take away; the best-selling dishes; and the cancelled orders with their reasons.
- **Which orders were cancelled,** one by one, with *Ver pedidos*: the day, the number, the customer, why and who cancelled it.
- **It says what the amounts are:** the totals of the orders, not money received, because the app doesn't record payments.
- **It stays current.** A new, edited or cancelled order changes it without a reload.
- **Only a manager can read it, always with a PIN.** The report is for the owner, to see how the business is going. The backend refuses the sales without manager access, and in the PIN-free mode without a manager's PIN. It is the first thing that can't be read without one.
- **In the PIN-free mode,** *Ventas* asks for that PIN when someone wants to see the sales, and again after they leave it or don't use the app for 5 minutes. The rest of Administrar stays open.

### Decided here, from §10.4

1. **A sale is every order that isn't cancelled or undone,** also one that isn't delivered yet. Counting only the delivered ones would leave out those that nobody marked. The screen says so.
2. **Amounts are order totals.** A line under the figures says it.
3. **A dish counts in the category that it has now,** with the name that it has now, also for its past sales. Nothing new is stored, and orders are saved as before. The cost: moving a dish to another category moves its past sales too. The totals never change with it.
4. **The sales need a manager's PIN also in the PIN-free mode** *(decided by the user on 2026-12-31)*. §10.4 had it as a question for the restaurant. The PIN of any active manager is accepted: the app doesn't know who the owner is.
5. **There is no export** *(same day)*. The report is read on screen, by the owner. The client may want Excel or PDF later: that is a change of its own, and docs/design.md §10.4 says what it has to solve.

### Decided with the drawings *(2026-12-31, with the user)*

1. **No list grows with the number of orders.** The tables of the charts have a row for each bar, and there are as many dishes as in the menu. Reasons are free text, so only the 10 most common are listed and the rest are added up as *Otros motivos*. The cancelled orders are read 50 at a time.
2. **The screen says that it is working** when another period takes more than a moment. Before, the new period looked chosen while the old figures were still there.
3. **One text of *Ajustes* changes too.** It said that only some changes ask for a PIN in the PIN-free mode, and seeing the sales isn't a change.

### Departures from docs/design.md

1. ***Mes pasado*** isn't in the filters of §10.4. A month is mostly read once it is over, and on the 1st *Este mes* has only one day.
2. **Reading needs manager access.** §3 only asks for it to open Administrar, and the backend lets anyone who has the app read everything else.
3. **The PIN-free mode protects one thing more** (§3.1): seeing the sales. The dialog that turns it on lists it with what still needs a manager's PIN. Unlike the others, this PIN isn't for one action: it lasts while someone reads the sales.

### Unchanged on purpose

- **Orders.** How they are registered, edited, moved and cancelled, and what is stored of them.
- ***Talonarios*** still has no sums of money.
- **The rest of the PIN-free mode.** Everything else that it allows is still done without a PIN.

### Out of scope

- Saving the report or the orders as a file (Excel, PDF) or printing it. It comes later, as a change of its own.
- Reservations, sales by employee, and comparing a period with the one before. Orders and reservations already record what they need, so they can come later and also cover old data.
- Goals, costs, profit, taxes, payments, cash register, invoicing and accounting.
- Keeping the category that a dish had when it was sold.
- A role for the owner. If some managers shouldn't see the sales, that is a change of its own.
- The business day start in *Ajustes*.

## Capabilities

### New Capabilities

- `sales`: what counts as a sale, the periods, what is added up for each one, who can read it, and the screen that shows it.

### Modified Capabilities

- `access-control`: reading the sales needs manager access. Reading anything else still doesn't.
- `pin-free-mode`: the sales stay protected, with a PIN that lasts while someone reads them.
- `app-shell`: the Manage area has the section *Ventas*.

## Impact

- **Database:** no migration and no new index. The sales are worked out from the orders each time.
- **API:** two new routes, `GET /api/sales` and `GET /api/sales/cancelled`. No new event and no new error code.
- **Backend:** a new module, `sales`, and one more check in the access module. The orders module doesn't change.
- **Frontend:** the *Ventas* screen with its charts and its lock, the navigation of Administrar, and two texts of the PIN-free mode. No new dependencies.
- **Backups:** nothing to change. After a restore, the sales are those of the backup's orders.
- **Order of the changes:** it doesn't depend on `floor-plan`, which is planned and not started. Both change the same requirement of `access-control`, so the second one to be archived has to keep what the first one wrote.
- **Docs:** docs/design.md, DESIGN.md and docs/pending-checks.md.
- **Design project:** the screen is drawn there first, as docs/design.md §11 asks.
