# Restaurant Order System: Design

> Status: draft, 2026-12-20. This is the source document for the OpenSpec project context and the first proposals.
> Items marked *(Builder call)* were decided during design review and can be changed if they don't fit.
> Items marked **(open)** are listed in [§10 Open questions](#10-open-questions).

---

## 1. Purpose and problems

The restaurant takes walk-in orders at the counter and has three recurring problems:

1. **Duplicate orders.** The receptionist and the manager sometimes both register the same customer's order, so the kitchen makes it twice. This is human error, not a technical glitch.
2. **Nobody is sure which order is next.** There is no shared, visible queue.
3. **Mistakes while registering.** Wrong items, wrong quantities, forgotten items.

The restaurant also named **managing "talonarios"** as a key requirement: pre-numbered tickets that will be **printed on a receipt printer**. The printer isn't available yet, so printing is a follow-up. See [§5.6](#56-talonarios-and-ticket-printing) and the details still open in [§10.1](#101-talonarios-details-to-confirm).

**What success looks like**
- Accidental duplicates are caught before they are saved.
- Anyone can see what's in the queue and what's next at a glance.
- A typical order is registered in a few taps, and a new employee can do it without training.
- No order data is ever lost.
- The app looks modern and polished.

## 2. Scope

**In scope**
- Menu items and categories (create, edit, organize)
- Registering orders
- Order statuses and the queue
- Employees, a manager PIN, and optional PIN login for everyone
- Local storage and backups
- **Talonarios:** numbered tickets, a control screen, an on-screen ticket preview and an on-demand PDF (see §5.6)
- **Reservations** made by phone, for lunch or dinner, and the tables they hold *(asked for by the client, added 2026-12-27)*. See [§5.7](#57-reservations)
- **Sales metrics** for today or any range of dates *(asked for by the client, added 2026-12-27)*. See [§10.4](#104-sales-metrics-decided)
- A **floor plan** to choose the tables of a reservation, as an option next to the list *(idea added 2026-12-28, planned for later)*. See [§10.5](#105-floor-plan-planned)
- An **export of the sales** to Excel *(added 2026-12-31)*. See [§10.7](#107-export-to-excel-decided)
- A **redesign of the whole app**, with a more elegant look *(added 2026-12-28)*. See [§10.6](#106-redesign)

**Out of scope for now**
- Accounting, payments, cash register, invoicing
- **Physical ticket printing:** a follow-up once the restaurant has the receipt printer. The design is ready in §5.6.
- Phone, delivery or online orders (walk-in only). A reservation books a visit, it isn't an order
- More than one person using the app at the same time

**Designed for, built later**
- A **kitchen screen** on a separate device on the local network. Reception and kitchen are far apart, so a second monitor on a cable isn't an option. See [§9](#9-future-kitchen-display).

## 3. Users and roles

| Role | Can do |
|---|---|
| **Receptionist** | Register orders, edit orders that are still New, move orders through statuses, mark an item sold out |
| **Manager** | Everything the receptionist can, plus the Manage area: items, categories, employees, sales, backups, settings. Protected by a PIN. |

- One person uses the app at a time, on one laptop at the reception counter.
- **Current user (decided).** The current employee's name is always shown in the header. Every order and status change records who made it, which is what lets the duplicate warning say "registered by Manager, 3 min ago". Switching user: tap the name in the header, then tap your name in the list.
- **Optional PIN login (decided).** In Manage → Settings, a manager can turn on **"Require PIN to use the app"**:
  - **Off (default):** tap your name and you're in. This is identification, not security.
  - **On:** tap your name, then enter your 4-digit PIN. This applies when the app starts and every time the user switches.
  - *(Builder call)* When PIN login is turned on, an employee who has no PIN yet is asked to create one the first time they tap their name. A manager can reset anyone's PIN from Employees.
  - *(Builder call)* When PIN login is on, an extra setting **"Lock after N minutes idle"** (off by default) returns to the name list after inactivity, so an unattended laptop isn't left open. The order draft in progress is kept.
  - *(Builder call)* After 5 wrong PINs in a row, that name is locked for 30 seconds.
- **Manage always needs a manager PIN,** whatever the setting and even if a manager is the current user, so the area can't be left open by accident. The one exception is the PIN-free mode ([§3.1](#31-pin-free-mode)).
  - **It also locks after 5 minutes without use (decided 2026-12-25),** with PIN login on or off. The PIN pad covers it, and what was half-typed is still there after the PIN. There is no lock, and no PIN is asked for, until the first manager exists.
- **Only a manager can read the sales (decided 2026-12-31).** They are for the owner, to see how the business is going. The backend refuses them without manager access, and in the PIN-free mode without a manager's PIN ([§3.1](#31-pin-free-mode)). Everything else can be read by anyone who has the app open, also the total of each order. Any active manager's PIN is accepted: the app doesn't know who the owner is. **Exporting them to a file** *(decided 2026-12-31)* needs the same as reading them, and no other PIN ([§10.7](#107-export-to-excel-decided)).

### 3.1 PIN-free mode
*(Proposed 2026-12-25, decided 2026-12-26 in `pin-free-mode`.)* A manager can turn on a mode where everyone can use the whole app, Manage included, without a PIN. It is off by default. It is for a restaurant that trusts everyone at the counter and finds the PIN a nuisance. It is part of the restaurant's data, so restoring a backup brings back the mode it had.

**While it is on**
- Manage opens without a PIN and doesn't lock after 5 minutes. Anyone can change the menu, prices, the tables, the restaurant's name, employee names and the settings, create a receptionist without a PIN, deactivate or reactivate a receptionist, and take a backup.
- *(Builder call)* The app still asks who is working, without a PIN, so orders and status changes keep a name.
- **Idle:** after N minutes without use (1 to 60, 5 by default, changed without a PIN), the whole screen is hidden. Any key or click shows it again as it was, with the same current user. *(Builder call)* That first key or click does nothing else. This only hides the screen, it doesn't protect it.
- *(Builder call)* "Require PIN to use the app" can't be on at the same time. Turning this mode on turns it off, and it doesn't come back by itself.

**What still needs a manager PIN,** each time. Otherwise anyone could give themselves a manager's PIN, and the mode would no longer be the managers' to control:
- Setting, changing or removing anyone's PIN, receptionists included.
- Creating a manager, making someone a manager, or demoting, deactivating or reactivating one. *(A reactivated manager's old PIN works again.)*
- Generating a new recovery code.
- Changing the backup folder or the days to keep. *(Otherwise someone could lose the older backups, or send new ones where nobody looks.)*
- *(Builder call)* Restoring a backup, because it replaces every PIN with the ones from that date.
- Turning this mode on or off.

Each PIN is for one action: the next one asks again. *Olvidé mi PIN* is in that same pad.

**Seeing the sales also needs a manager PIN** *(decided 2026-12-31)*, but that one isn't for one action. It lasts while someone reads them: until they leave *Ventas*, close Manage, or don't use the app for 5 minutes. It also allows exporting them, and nothing else, and the rest of Manage stays open without it. Turning the mode on ends an access from before, so a PIN that was entered to open Manage doesn't open the sales afterwards.

**Turning it on or off** is done in Manage → Settings. Both ways, a dialog first explains what will change, and then asks for a manager PIN. The text for turning it on:

> **¿Usar la aplicación sin PIN?**
>
> **Cualquier persona frente a esta laptop podrá:**
> - Cambiar el menú, los precios, las mesas y el nombre del restaurante
> - Agregar, desactivar o reactivar empleados de recepción, y cambiar nombres
>
> **Seguirán necesitando el PIN de un encargado:**
> - Ver las ventas
> - Poner, cambiar o quitar un PIN
> - Agregar o quitar encargados
> - Generar un código de recuperación nuevo
> - Restaurar una copia de seguridad
> - Cambiar la carpeta o los días de las copias
> - Desactivar este modo
>
> Después de 5 minutos sin uso, la pantalla se ocultará, pero cualquier tecla la mostrará de nuevo. Esto no protege la aplicación.

**Without an active manager** the mode has no effect, even if it was saved as on. The first-time setup and the repair for a lost PIN therefore work as usual.

## 4. Domain entities

Everything below is stored in the local SQLite database.

### Category
| Field | Notes |
|---|---|
| name | Required, unique among active categories |
| color | Used for the tile's colored edge and the pill dot |
| icon | Optional |
| display order | Manager can reorder |
| active | Hidden categories don't appear on the order screen |

### Menu item
| Field | Notes |
|---|---|
| name | Required, unique among the visible items of its category (see the catalog rules below) |
| category | Required, exactly one |
| price | Required, in Bolivianos (BOB), stored as an integer number of centavos (no floating-point money) |
| description | Optional, shown in Manage, not on the tile |
| photo | **Deferred.** Not shown on tiles (the chosen style has no food photos). Backups copy only the database, so photos kept in the data folder would be lost on a restore; where to store them is decided if they are ever needed |
| short name | Optional, a shorter label for the kitchen screen later. The ticket has the full name: an order only keeps that one, and the menu's short name would change old tickets when someone edits it *(decided 2026-12-27)* |
| display order | Order within its category. ★ Popular has no order of its own: it follows category order, then item order |
| show in ★ Popular | Flag. Popular is the default tab on the order screen. |
| sold out on | The business day the item was marked sold out, if any. The item is sold out only while that day is today |
| active | Hidden items disappear from ordering but are **never deleted**, because old orders refer to them |

**Catalog rules (decided 2026-12-25)**
- **Sold out** is stored as a business day, not as a yes/no. It ends by itself when the next business day starts (04:00 by default), even if the laptop was off at that moment. An item that is out for longer is hidden instead.
- **Duplicate names:** two visible items in the same category can't have the same name, ignoring case and accents. This is checked when an item is created, renamed, moved to another category or shown again.
- **Hiding:** a category with visible items can't be hidden, and an item can't be shown while its category is hidden. A hidden item keeps its Popular mark.
- **Order:** new items, and items moved to another category, go last.

**(open)** Modifiers/extras (for example "extra cheese +Bs 5") and allergens. To be confirmed with the restaurant.

### Table
*(Added 2026-12-28 in `reservations`.)* The restaurant's tables exist only to be reserved. An order still doesn't know its table.

| Field | Notes |
|---|---|
| name | Required, up to 20 characters. Unique among the visible ones, ignoring case, accents and extra spaces |
| seats | A whole number from 1 to 50. Changing it doesn't touch the reservations the table has |
| display order | Manager can reorder. The form of a reservation offers them in this order, and a new one goes last |
| active | A hidden table isn't offered any more, but it is **never deleted**: its past reservations still name it |

- A renamed table is the same table: its reservations, old ones included, say the new name.
- A table that a reservation of today or later holds can't be hidden. Those reservations have to be changed first.

### Order
| Field | Notes |
|---|---|
| id | Internal |
| idempotency key | 16 random bytes made when the order draft starts; UNIQUE in the DB, so a double-submit can never create two orders |
| daily number | #1, #2… restarting every business day, easy to call out. It is also the **talonario number** printed on the ticket. See "Daily order numbers" below |
| customer name | Required, up to 40 characters. It's how the customer is called when the order is ready |
| service | **For here** or **to take away**. Always one of them; a new order starts as *for here* *(decided 2026-12-26)* |
| lines | 1 to 50 order lines, each for a different item |
| status | See the state machine below |
| total | Computed from the lines and stored |
| created by / created at | Employee and timestamp |
| version | Goes up with each edit. An edit from an older version is refused, so two windows can't overwrite each other |
| undone | Cancelled with *Undo* right after registering, instead of with a reason |
| cancel reason | Required when cancelled, unless it was undone. 1 to 80 characters: one of the suggestions or free text |

**Daily order numbers.** Every order has two identifiers:
- An **internal ID** that never repeats. Only the system uses it.
- A short **daily number** that people see and call out ("¡Número 12, Carla!"). It starts at #1 every business day (at 04:00 by default, see Settings) and goes up by one with each registered order.

Rules:
- Numbers are given out in registration order and never reused within the day. An order that is undone or cancelled keeps its number, and the next order gets the next one.
- The same number exists on different days, so anywhere outside "today" (search results, history) the number is always shown with its date, for example *#12 · 20 dic*.
- Searching "12" or "#12" finds today's #12 first. Older orders with that number appear below, labelled with their dates.
- "12" also finds customers whose name contains it, because some restaurants write *Mesa 12* as the customer. "#12" finds only the number *(decided 2026-12-27)*. A search gives at most 50 orders, and says when there are more.
- **The daily number is the talonario number.** Talonarios don't have a numbering of their own: the ticket shows the order's daily number and date, and a ticket is identified by both (for example *20/12 · N° 12*). See §5.6.
- The future kitchen screen uses the same numbers.

### Order line
| Field | Notes |
|---|---|
| item | Reference to the menu item |
| name and price snapshot | **Copied at order time**, so later price or name changes never rewrite past orders |
| quantity | 1 to 99 |
| note | Optional free text, up to 80 characters, for example "no onions" |

An edit doesn't change the lines: it saves all of them again with the next version. What an order had before each edit is therefore kept.

### Reservation
*(Added 2026-12-28 in `reservations`.)* A visit that a customer books by phone. It isn't an order, and an order doesn't say which reservation it came from.

| Field | Notes |
|---|---|
| idempotency key | Made when the form opens; UNIQUE, so a double click or a lost answer never makes two |
| day and time | A business day from today to 365 days later, and a time within its hours. 00:30 belongs to the night before |
| shift | **Lunch** or **dinner**, decided by the time and the hours of that day. It is kept if the hours change later |
| customer name | Required, up to 40 characters |
| phone | Required, at least 7 digits. Kept as it was typed; the search ignores spaces and signs |
| people | Optional, 1 to 200. Without it, one table is suggested |
| tables | 1 to 20. A table has one reservation for lunch and one for dinner of each business day, and the database itself refuses another one |
| note | Optional, up to 200 characters |
| status | **Booked**, **arrived**, **didn't come** or **cancelled** |
| version | Goes up with each change. A change from an older version is refused |

- **Booked** can go to any of the other three. *Arrived* and *didn't come* wait until the business day has started, and someone marked as *didn't come* can still arrive that same day if the tables are free.
- *Didn't come* and *cancelled* leave the tables free. Neither asks for a reason or a confirmation: a change of status can be undone for 5 seconds on screen and 30 in the backend, unless the tables were taken since.
- Only a booked one can be changed. Every change is kept with who did it, when, and what the reservation said after it.

### Status change (audit trail)
Order, what happened, from status, to status, version, employee, timestamp. Every change is recorded, including creation, edits, moves, cancellation, and undoing a registration or a move. Saving the ticket as a PDF is recorded in the same way, with the status it already had. It doesn't count as something that happened to the order: the last move can still be undone, and a finished order keeps the time it was finished *(decided 2026-12-27)*.

### Print record *(follow-up, with physical printing)*
Order (daily number + date), kind (original / copy / modified / void notice), employee, timestamp, result (printed / failed + error). Every print attempt is recorded, so the manager can see what was printed, when, and by whom. This is the "management" part of talonarios.

### Employee
Name, role (receptionist / manager), PIN (4 digits, stored hashed with a slow hash such as Argon2), active. Managers always have a PIN. Receptionists need one only when "Require PIN to use the app" is on.

*(Builder call)* **Forgotten PINs.**
- Any manager can reset another employee's PIN.
- If every manager is locked out, first-time setup has generated a one-time **recovery code**, shown once with a prompt to write it down. That code resets a manager PIN and is then replaced with a new one. *(Changed 2026-12-25: it said "print or write it down", but the app can't print yet.)*
- A manager can generate a new recovery code in Settings, which makes the old one stop working, in case the paper is lost *(decided 2026-12-25)*.
- Without this, the restaurant could be locked out of Manage permanently. If the code is lost too, someone with access to the laptop's files has to repair it: see [`lost-pin.md`](lost-pin.md). The app deliberately offers no other way in.

### Settings
Backup folder, number of backups to keep, duplicate-check window (default 15 minutes), restaurant name (up to 60 characters; asked for in the first-time setup, changed in Settings, and restored with the data), **business day start** (default 04:00), **require PIN to use the app** (default off), **lock after N minutes idle** (default off; only when PIN is required), **PIN-free mode** (default off) and the minutes until it hides the screen (default 5, see §3.1), **ticket header and footer text** (each up to 5 lines and 200 characters, empty by default) and **paper width** (80 or 58 mm, default 80), used by the preview and the PDF now, and the **usual hours of the reservations** (lunch and dinner, each on or off with a start and an end; both on by default, from 11:00 to 16:00 and from 18:00 to 23:00). *(Follow-up)* **printer** settings: connection, copies per order, auto-print on register.

**Hours of the reservations (decided 2026-12-28).** A shift ends after it starts and by 04:00 at the latest, the end of the business day, so a dinner can go on after midnight. While both are on, lunch ends before dinner starts, or at the same time. One that is off keeps its times for when it is turned on again. One specific day can have its own hours, which don't follow later changes of the usual ones. New hours never cancel a reservation: the app says how many are left out, asks, and marks them *Fuera de horario* so that someone calls those customers.

*(Builder call)* **The business day.** "Today" means the business day, not the calendar day: it starts at the configured time (default 04:00), so a late shift past midnight keeps its numbering. Daily order numbers restart, sold-out flags reset, and "today" in search and in Recent orders are all based on this one boundary.

**Changing the business day start (decided).** A change to the start time takes effect from the **next** business day, never in the middle of the current one. Otherwise numbering could restart mid-day and repeat numbers already used. Settings shows the pending change, for example *"Nueva hora de inicio 02:00, se aplica a partir de mañana"*.

### Order status state machine

```
           ┌──────────► Cancelled ◄──────────┐
           │                │                │
  New ──► Preparing ──► Ready ──► Delivered
```

- Allowed moves: New → Preparing → Ready → Delivered. Any state except Delivered → Cancelled.
- No going backwards, except an "undo last status change" for a short time, for mis-taps. The view offers it for 5 seconds and the backend accepts it for 30, as for undoing a registration *(decided 2026-12-27)*. Only the last change can be undone, and only while nothing else has happened to the order. A cancellation can't be undone.
- The backend enforces the rules. The UI only offers valid buttons. A request says which status the order should have, not "one step more", so one that arrives twice or from two windows never moves it further than someone asked.
- An order of a previous business day follows the same rules: it can still be moved on or cancelled.
- **Edit** is allowed only while the order is **New**. After that, cancel it and register a new one.

## 5. Flows

### 5.1 First-time setup
*(Decided and built 2026-12-25.)* The app opens a guided setup instead of the order screen while there is no active manager. There is no separate "setup finished" flag: each step is saved as it is completed, and a setup that was interrupted continues at the first step whose data is missing.
1. **Start fresh or restore a copy.** This is only offered before any data is entered: once there is a category or an employee the database no longer counts as empty, and restoring over it would offer that nearly blank data as "la copia más reciente". A name or a backup folder doesn't count as data. Restoring asks for the folder with the backups and suggests the newest one that isn't empty.
2. **Restaurant name.**
3. **Backup folder.** It can be left for later; the header warns once setup ends while there isn't one. If the folder already holds backups with data, setup says so and offers to restore them.
4. **First manager** (name + PIN), and the recovery code.

Setup then opens the normal Manage screens to add categories and items, instead of a separate wizard for a 70+ item menu.

Two things changed from the draft:
- **Only a missing manager opens the setup, not a missing name.** Otherwise, data with a manager and no name, such as a backup from before this change, would stop the receptionist until a manager came with their PIN. Setup creates the manager last, so it always leaves a name. Older data gets its name in Settings.
- **A first backup is taken when setup ends,** if there is a folder. Otherwise the header would warn about missing backups right after the folder was chosen.

**(open)** Optionally import items from a spreadsheet (CSV), which would save a lot of typing.

### 5.2 Register an order (main flow)

Validated with a clickable prototype: [`docs/prototype/order-entry.html`](prototype/order-entry.html). It shows layout and behavior only; the look is a placeholder, and its English labels and $ prices are placeholders too (the real UI is in Spanish with Bolivianos, see §7). The sketch below shows a wide window with an order in progress, with English labels for readability.

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ ☾  Ana ⌄                             O R D E R S                Reservations   Manage   │
├────────────────────────────────────────┬──────────────────────┬────────────────────────┤
│ [★ Popular] [Burgers] [Tacos] … [find] │        ORDER         │ TODAY'S ORDERS         │
│ ┌──────────┐ ┌──────────┐ ┌──────────┐ │ [Carla             ] │ [search name or #    ] │
│ │ Classic 2│ │ Cheese   │ │ Chicken  │ │ (For here) (To go)   │ #43 Carla   ● new      │
│ └──────────┘ └──────────┘ └──────────┘ │ 3 items        Empty │ 2× Classic, Cola       │
│ ┌──────────┐ ┌──────────┐ ┌──────────┐ │ Classic    − 2 + ✎   │ [Start preparing]      │
│ │ Cola    1│ │ Lemonade │ │ Fries    │ │ Cola       − 1 + ✎   │ #42 Luis  ● preparing  │
│ └──────────┘ └──────────┘ └──────────┘ │                      │ [Mark ready]           │
│            adaptive tiles              │ [Register · Bs 18,50]│ …                      │
└────────────────────────────────────────┴──────────────────────┴────────────────────────┘
```

1. **The screen always opens here.** "New order" is the home screen, and the recent orders column is always visible on the right. The user never has to navigate away to check whether an order already exists.
2. **Pick items.**
   - Category pills across the top. **★ Popular** is first and selected by default.
   - **Adaptive tiles:** tiles grow when a category has few items and shrink into more columns when it has many. Scrolling is a last resort. This handles a large menu while keeping tiles as big as possible.
   - Each tile shows a category color edge, name, price and a quantity badge once added.
   - **Type to find:** typing any letter, without clicking a search box first, filters the whole menu. Esc clears it. *(Builder call)* All search and name matching ignores case and accents ("jose" finds "José"), including the same-customer-name duplicate check.
   - Tap a tile to add one, tap again for +1.
   - Sold-out items appear greyed out and can't be added.
   - A search with no results offers to use what was typed as the customer's name.
3. **Review in the order bar.**
   - Highlighted (raised) so it reads as "this is what will be saved".
   - **It is only in view while there is an order** *(decided 2026-12-28)*: with the first dish or a customer's name, while an order is being edited, or while one is set aside. Otherwise the menu uses its space, and a line under the categories says how to begin. From 1280px wide it is a ticket between the dishes and today's orders, and in a narrower window a strip below the dishes.
   - *(Builder call)* The tiles move once, when it appears, and glide to their new place with the categories and the search *(changed 2026-12-29)*. They can be tapped meanwhile. For a second, another tap in the same place still counts for the same dish. When it goes away, that tap does nothing.
   - Shows each line with −/+, a way to add a note to a line, the item count and the total.
   - **For here** or **to take away**, next to Register. *For here* is preselected, because asking every time would add a tap to each order *(decided 2026-12-26)*.
   - A line whose item sells out or is hidden meanwhile says so, and the order can't be registered until it is removed.
   - **Empty** (*Vaciar*) clears the bar without asking, and can be undone for 8 seconds.
   - **Nothing half made is lost.** What is in the bar survives a lock, a hidden screen, Manage, Reservations and a change of user; whoever registers it is recorded. Undoing or editing another order, or starting one from a reservation, sets it aside, and it comes back afterwards. It isn't kept after the app closes.
4. **Customer name.** Required. Register can't proceed without it, and the field is highlighted if missing. Enter in the name field registers.
   - **An order can start from a reservation** (§5.7). *Start order* on someone who arrived opens a new one here with their name, for here and without dishes. Nothing is registered until the user does it, and the order doesn't say which reservation it came from.
5. **Register.** The total is shown on the button.
   - **Duplicate check:** if an order registered within the last 15 minutes (configurable) has **exactly the same items**, or **the same customer name**, a dialog shows that order, when it was registered and by whom, with **Show existing order** (default) and **Register anyway**.
     Showing it highlights its card in the queue. If it already left the queue, it is searched by its number and highlighted there.
     Registering anyway only skips the order that was shown and older ones: if another one like it arrives meanwhile, it asks again.
   - Otherwise the order is saved, appears in its place in the queue (after the other new orders, see §5.3), scrolled into view and with a brief highlight, and the form clears for the next customer. So does the search of the orders, if there was one.
   - An **Undo** bar appears for 8 seconds. Undo puts the order back into the form for correction. *(Builder call)* In the database the order is **not deleted**: it is moved to Cancelled and marked as undone, recorded in the audit trail, and its daily number is **not reused**, so no number is ever called out twice. Registering the corrected draft creates a new order with a new number and a new idempotency key. The backend accepts it for 30 seconds, for a slow click; without a limit it would be a way to cancel without a reason.
   - **No confirmation dialog on every order.** It gets clicked through by habit within days and stops protecting anything. The rare duplicate warning and the Undo bar replace it.

### 5.3 Move an order through statuses
- Each card in Recent orders has **one large "next step" button**: *Start preparing* → *Mark ready* → *Delivered*. One tap, no menus. A double click moves the order one step only.
- **Undo a mis-tap:** each move shows a message with *Undo* for 5 seconds. A newer move takes its place. It goes away if the order changes again.
- **Cancel** is behind a small "⋯" button, with a confirmation and a required reason: one of four suggestions, which can be completed, or free text of up to 80 characters. This is the one place a confirmation is worth it: it's rare and destructive. It can't be undone, and it needs a current user but no PIN.
- **An order being edited waits** *(decided 2026-12-27)*: it can't be moved on or cancelled from the same window until its changes are saved or discarded. Otherwise one tap would throw away what was typed.
- Recent orders lists active orders first, grouped by status and oldest first within each status so the **next order is obvious**, followed by the ones that have just finished. The group order is a setting (**Queue order**): *Ready first* (Ready → New → Preparing, the default, so orders waiting for pickup are always visible) or *New first* (New → Preparing → Ready). The "Next" marker always points to the oldest New order (or, if there is none, the oldest Preparing, then Ready). Delivered, cancelled and undone orders drop off 10 minutes after they finished *(decided 2026-12-27; it was only the delivered ones)* but stay findable with search.
- **Search** (by name or number, for today and previous days) is a field above the queue. While it has text, the column shows what it finds instead of the queue: today's orders first, and the date on the others. A button in the field or Esc brings the queue back. An order found there can be moved on, edited or cancelled as usual.
- **An order nobody finished leaves the queue when the next business day starts,** and is still found by search. Keeping it would put every order nobody marked *Delivered* on top of the next morning's queue.

### 5.4 Edit a registered order
- Only while **New**: an **Edit** button on the card loads it into the order bar in "editing #43" mode (clearly labelled, with Save changes / Discard). *(Decided 2026-12-26: it was tapping the card, but `order-queue` puts the large next-step button there, and a near miss would open the edit.)*
- The order keeps its number, its day, and when and by whom it was registered. Items it already had keep their price, and one that sold out since can stay or go down, but not up. Added items have today's price. There is no duplicate check.
- If it moves on, or another window changes it, while it is being edited, the bar says so and only offers Discard.
- After New, editing isn't allowed, since the kitchen may already be working on it: cancel and re-register.

### 5.5 Manage area (items, categories, tables, employees, sales, backups, settings)
- **Entry point:** a ⚙ **Manage** button in the header, asking for a manager PIN. It locks after 5 minutes without use (see §3, and §3.1 for the PIN-free mode). It opens a separate area with its own navigation: **Items · Categories · Tables · Employees · Sales · Talonarios · Backups · Settings**, plus a clear "Back to orders" button. It's never part of the order-entry screen, because it's mostly used once at setup and rarely afterwards.
- **Items:** list filterable by category; create, edit, hide/unhide, reorder within a category, mark Popular, mark sold out. Hidden items stay in the list with an *Oculto* tag, and a filter shows or leaves them out.
- **Categories:** create, rename, recolor, reorder, hide. A category with visible items can't be hidden until its items are moved or hidden.
- **Tables:** create, rename, change the seats, reorder, hide and show. Reservations need at least one, so *Reservas* offers to open this section while there is none.
- **Reordering** categories, items and tables is done by dragging a handle, and also works with the keyboard. It saves on drop.
- **Employees:** add, rename, set role, set/reset PINs, deactivate.
- **Sales** (*Ventas*): what was sold in a day or in any range of dates, and the cancelled orders with their reasons. It opens on today, keeps itself current, and nothing in it can be changed. Closing the area takes it back to today. In the PIN-free mode it is the only section that asks for a PIN (§3.1). What it shows and how it is added up are in [§10.4](#104-sales-metrics-decided). *Exportar a Excel* makes a file with the days in view ([§10.7](#107-export-to-excel-decided)). Its button says *Generando archivo…* until the file is complete, and below it stays how the last one ended.
- **Backups:** see [§6](#6-data-safety).
- **Settings:**
  - Restaurant name and business day start.
  - Duplicate-check window.
  - Queue order: Ready first (default) or New first, each with its order of statuses. See §5.3. Like every setting, it is saved with the button of its own section.
  - **Require PIN to use the app**, and the idle lock.
  - **PIN-free mode**, and the minutes until it hides the screen (see §3.1).
  - **Usual hours of the reservations:** lunch and dinner, each with a switch, a start and an end, saved together. The hours of one day are changed in *Reservas*, without a PIN.
  - **Generate a new recovery code** (see §4).
  - Number of backups to keep.
  - **Ticket:** header and footer text (up to 5 lines and 200 characters each, empty until changed) and paper width (80 mm until changed, or 58), saved together. *(Follow-up)* Printer connection, copies, auto-print, and a test-ticket button.
- **Exception:** "sold out today" is also reachable from the order screen (right-click / long-press on a tile, then confirm), without a PIN, because it changes during service. Sold-out marks end by themselves at the start of the next business day (see the catalog rules in §4).

### 5.6 Talonarios and ticket printing

The restaurant's "talonarios" are **pre-numbered tickets produced by a printer**. The app replaces the paper pad: each registered order gets a numbered ticket, and every number is accounted for.

**The restaurant doesn't have the printer yet, so this comes in two phases:**

| Phase | What's included |
|---|---|
| **Now** | Talonario numbering, the Talonarios control screen, the on-screen ticket preview, "Generar PDF" on demand, and "Imprimir" as a simulation |
| **Follow-up** (once the printer is available) | Automatic printing, reprint (COPIA), MODIFICADO/ANULADO tickets, the print queue and printer errors, printer settings, ESC/POS |

**The ticket document.** The backend builds each ticket **once**, as a printer-neutral document: header, numbers, customer, lines, total, employee, footer. Every output uses that same document: the screen preview and PDF now, and the receipt printer later. Nothing built now is thrown away when the printer arrives.

#### Now

**Talonario numbering (decided).** The talonario uses the **daily order number** (see "Daily order numbers" in §4). It has no numbering of its own; the talonario is just the ticket that results from each order.
- The number restarts at 1 every business day. A ticket is identified by date + number, for example *20/12 · N° 12*. The ticket always prints both.
- **The ticket shows the business date**, not the calendar date. An order registered at 00:30 on the 21st, with the business day starting at 04:00, prints `20/12 00:30`: the date of the business day it belongs to, plus the actual time. That way the date on the paper always matches where the Talonarios screen and search file it.
- It's assigned when the order is registered, inside the same database transaction, so it's never reused or skipped within the day.
- Cancelled and undone orders keep their number and show as *anulado*.

**Ticket preview ("Ver ticket").**
- Available from each order card's "⋯" menu, and from the Talonarios screen.
- Shows the ticket exactly as the receipt printer will print it, at the configured paper width.
- This lets the restaurant approve the ticket design before buying the printer.

**"Imprimir", as a simulation** *(decided 2026-12-29)*
- A button in the ticket preview. The ticket comes out of a drawn printer, as in the demo, so the restaurant can see what printing will be like.
- It says that it is a simulation twice: on the printer, and at the end, that no paper came out because there is no printer connected. Nobody should wait for a ticket.
- Nothing is sent or recorded, so it is never a **COPIA**. `ticket-printing` replaces it with the real one.

**"Generar PDF".**
- A button in the ticket preview. It creates a PDF of that ticket **only when clicked**, and asks where to save it. PDFs are never generated automatically.
- *(Builder call)* The PDF is generated by the backend from the same ticket document, at receipt size, so it looks like the future printed ticket. One library makes it on every system, and the browser has no part in it.
- *(Decided 2026-12-29)* The button is always there. In the desktop app it asks where to save the file. Anywhere else, the same file is downloaded, because only the desktop window can open the system's save dialog.
- The suggested name has the business date and the number, *talonario-2026-12-20-N12.pdf*, so the files of a folder sort by date. A name typed without `.pdf` gets it, unless that would replace a file nobody was asked about.
- Generating a PDF is recorded in the order's history (who and when). It changes neither the ticket's status nor the order: it doesn't count as its last change (see "Status change" in §4).

**Talonarios control screen** (Manage → Talonarios)
- One business day at a time (today by default, with a date picker), listed by daily number, with time, customer, status (*emitido* / *anulado*) and total, and a check that flags any gap in that day's sequence. An *anulado* says why. It has no sums of money: those are in Manage → *Ventas*, which only a manager can read ([§10.4](#104-sales-metrics-decided)). Both have the same number of *anulados* for a day.
- This replaces counting stubs by hand.
- *(Decided 2026-12-27)* **What the check can see:** a number between 1 and the last one that has no order. In normal use there is none, because the number is given in the transaction that saves the order, so a gap means that the data was changed or damaged outside the app. It can't see that the last numbers of a day are missing: nothing says that they existed.

**What a ticket shows** *(to confirm, see §10.1)*

On 58 mm paper, a cancelled order to take away:
```
       PENSIÓN DOÑA ROSA
      Av. 6 de Agosto 1234
--------------------------------
        *** ANULADO ***
Motivo: El cliente se fue
--------------------------------
Talonario N° 12      20/12 00:30
Cliente: Carla
Para llevar
--------------------------------
 2  Hamburguesa clásica Bs 48,00
    con queso
 1  Coca-Cola            Bs 8,00
    sin hielo
--------------------------------
TOTAL                   Bs 56,00
Atendido por: Ana
--------------------------------
            Gracias
```
- The header and footer text are set in Settings. What is empty leaves no gap and no line.
- *(Decided 2026-12-27)* **Para llevar** is only on an order to take away. **ANULADO** and the reason are only on a cancelled one, above the number, as printed lines and not as a stamp. For an order undone at registration the reason is *Deshecho al registrar*.
- **Width:** 48 characters on 80 mm paper and 32 on 58 mm. A text that doesn't fit goes on below, between words, and nothing is cut. Amounts are always whole.
- **Bold** is the only emphasis: the restaurant's name, *ANULADO*, the number with its date, and the total.
- **Characters:** what a receipt printer for western languages has (Windows-1252), which covers Spanish. Other accents are dropped, and anything else, such as emoji, is a `?`. The preview shows the same.
- **It isn't stored.** It is built from the order as it is now, with the names and prices the order kept, and from the restaurant's current name, texts and paper width.

#### Follow-up: physical printing (designed, not built yet)

**When printing happens**
- **Automatically on Register.** It doesn't wait for the 8-second Undo window to end, so the customer isn't kept waiting.
- **Copies:** 1 by default, configurable. For example, one for the customer and one for the kitchen until the kitchen screen exists.
- **Reprint** from the order card. A reprint is marked **COPIA**, so a second original never exists.
- **Undo or cancel after printing** *(Builder call)*: the order is cancelled as usual, and the app shows a reminder to throw away the printed ticket. Optionally, it prints a short **ANULADO #12** slip (setting, off by default).
- **Edit while New after printing** *(Builder call)*: saving the changes prints an updated ticket marked **MODIFICADO**.
- The Talonarios screen gains the statuses *impreso*, *reimpreso* and *falló la impresión*.

**When the printer fails** (out of paper, off, unplugged)
- **The order is always saved first.** A printer problem never blocks or loses an order.
- A clear banner appears: *"No se pudo imprimir el pedido #12 · Reintentar"*. Failed tickets wait in a print queue and can be retried one by one or all at once.
- The header shows the printer status (connected / problem) so issues are noticed before the rush.

**How printing works technically** *(Builder call)*
- The Rust backend prints directly to a thermal receipt printer using **ESC/POS**, over USB or the network (port 9100), depending on the printer. The OS printer queue is the fallback.
- The browser print dialog (`window.print`) is not used: it's slow, shows a dialog every time, and its formatting on receipt paper is unreliable.
- Settings: connection, paper width (58/80 mm), copies, auto-print on/off, and a "Print test ticket" button.

### 5.7 Reservations
*(Added 2026-12-28 in `reservations`.)* A customer calls, and whoever answers writes the reservation down. What a reservation is, and what each status allows, is in §4.

- **Entry point:** a **Reservations** button in the header, without a PIN. It says how many of today's haven't arrived yet. The screen takes the place of the order view, and *Back to orders* returns to it with the bar as it was.
- **One day at a time,** today when it opens. Buttons go to the day before, the day after and today, and a calendar goes up to 365 days ahead. The heading adds up the reservations and the people, and says how many don't have a number of people.
- **Lunch and dinner are two groups,** each with its hours and its totals. Cancelled ones and those who didn't come stay in their place, muted, and don't count.
- **Taking one** follows the phone call: name, phone, day and time, people, tables, note.
  - The day is chosen in a calendar. The time is typed, or chosen from a list *(added 2026-12-31 in `reservation-time-picker`)*: every half hour when that day takes reservations, for lunch and for dinner. The system's own time field was rejected: it has no list on Linux, it asks for a. m. and p. m., and it doesn't know the hours of the day.
  - The day of the week, the date, the time and the shift are written in full, to read them back to the customer.
  - Only tables without a reservation for that lunch or dinner are offered, once there is a valid time. One is suggested: the smallest where everyone fits. Larger groups take several, and the form says how many seats are missing without stopping anything.
  - If another window takes a table meanwhile, it is no longer chosen and the form says which one it was.
- **When they come:** *Arrived* is one tap. *Didn't come*, *Change* and *Cancel* are behind a "⋯". None asks for a confirmation, because each change of status can be undone for 5 seconds.
- **Starting the order:** *Start order* takes the place of *Arrived* and opens the order view with the customer's name (§5.2).
- **The hours of one day** can be changed here without a PIN, for example to close for dinner. This never cancels a reservation: the app says how many are left out before it saves, and marks them as *outside the hours* so that someone calls them. The usual hours are in Settings (§5.5).
- **Search** by part of the name or of the phone number, on any day. The next ones come first and then the past ones, up to 50.
- **Without tables** the screen offers to create them in Manage, because every reservation needs one.

## 6. Data safety

"Nothing is lost" covers several risks, and each one is handled:

| Risk | Protection |
|---|---|
| App crash or power cut mid-order | SQLite in WAL mode. Each order is saved in a single transaction, either fully or not at all |
| Double-click or double submit | Idempotency key with a UNIQUE constraint |
| Accidental uninstall | The database lives in the OS app-data folder, not the install folder. **Must be verified** for the installer we ship (the uninstaller must not delete app data by default). |
| Laptop disk dies or laptop is stolen | **Automatic backups** to a folder the manager chooses: a USB stick, a second drive, or a cloud-synced folder (Google Drive, OneDrive, Dropbox) |
| Bad edit or corruption | Restore from any kept backup |

**Backups**
- Taken automatically when the app closes and once a day while running, using SQLite's online backup (safe while the app is in use).
- File names include the date and time. The last 30 are kept (configurable).
- The Backups screen shows the last successful backup time, a "Back up now" button, and **Restore** (choose a backup, confirm, the app restarts on it; the current database is itself backed up first).
- If no backup folder is set, or the last backup is more than 2 days old, the header shows a visible warning to **everyone** *(changed 2026-12-25, it was only for managers)*: the receptionist is the person most likely to be at the laptop when backups stop, and can tell the manager. Clicking it asks for a manager PIN.

## 7. Architecture

```
┌──────────────── Laptop: one Tauri app ────────────────┐
│  Reception window (React UI)                          │
│        │  HTTP + WebSocket (localhost)                │
│        ▼                                              │
│  Rust backend: embedded web server (axum)             │          Later: kitchen device
│   • all business rules (statuses, duplicates)        ◄┼── LAN ── (any browser, no install)
│   • the only thing that touches the database          │
│        ▼                                              │
│  SQLite file (WAL) in app-data folder ── backups ──►  USB / cloud folder
│        └── ticket document ──► preview / PDF now, ESC/POS printer later
└───────────────────────────────────────────────────────┘
```

- **Tauri 2** desktop app for **Linux and Windows**. It uses the operating system's built-in web engine (WebKitGTK on Linux, WebView2 on Windows), so the install is small and memory use is low. It feels like a real app: its own window and icon, can start at boot, no browser tab to close by accident, and it can keep the laptop awake.
- **One API from day one.** The Rust backend runs a small HTTP + WebSocket server (axum). The reception window talks to it the same way the future kitchen screen will, so adding the kitchen screen means adding a page, not rebuilding the backend. On day one it listens on localhost only; LAN access is turned on with the kitchen screen.
- **The database belongs to the backend.** The UI never runs SQL. Business rules (status transitions, duplicate check, edit-only-when-New, price snapshots) live in Rust and are unit-tested there.
- **Live updates.** The backend pushes change events (order created, updated, status changed, menu, tables or reservations changed) over WebSocket. The UI subscribes instead of polling.
- **Tickets:** the Rust backend builds the ticket document and renders it: on-screen preview and on-demand PDF now, ESC/POS printing later. Never the UI, so the future kitchen device can use the same API.
- **Frontend:** React + TypeScript + Tailwind CSS + shadcn/ui.
- **Database:** SQLite with versioned migrations. Money stored as integer centavos.
- **Language and currency (decided):** the UI is **Spanish only**, and all prices are in **Bolivianos (BOB)**. Amounts are formatted for Bolivia (`es-BO`): the "Bs" symbol, a comma as the decimal separator and a dot for thousands, for example *Bs 1.234,50*. *(Decided in `app-foundation`)* Amounts are formatted by the app's own code from integer centavos, not by `Intl.NumberFormat`, because the Linux and Windows webviews ship different locale data and would format differently. No translation framework is needed, but all UI text should still live in one place (a single strings file) so wording is easy to review and change. Dates and times use Spanish formatting (for example *hace 3 min*, *20 dic*).

**Rejected alternatives**
| Option | Why not |
|---|---|
| Kotlin Multiplatform / Compose Desktop | Runs on the JVM (much higher memory use), and fewer ready-made pieces for a modern UI |
| Electron | Ships a full copy of Chromium in the app: large install, high memory |
| Plain web app + separate server | Someone has to start and keep the server running; the browser tab can be closed or navigated away; less access to the machine (backups, keep-awake) |
| Tauri IPC now, HTTP later | Two ways to talk to the backend; the kitchen screen would force a second API anyway |

## 8. UX principles and decisions

**Principles**
1. **Order entry is home.** Everything else is out of the way.
2. **Big targets, few taps.** Tiles as large as the menu allows.
3. **Always show the truth.** The order bar shows exactly what will be saved, and is out of view only while there is nothing to save. Recent orders show what's already in.
4. **Warn only when something looks wrong.** Undo is better than "Are you sure?".
5. **Motion helps, never blocks.** Animations are short, never make the user wait, and turn off when the system's "reduce motion" setting is on.
6. **Modern and polished.** It should look like a current product, not a legacy POS.

**Decisions made with the prototype**
- **Layout A:** order entry on the left, recent orders always visible on the right.
- **Adaptive tile sizing** per category, with ★ Popular as the default tab.
- **Animations:**
  - Category change: the new tiles replace the old ones at once (the grid is never blank) and rise and fade in with a short stagger.
  - Search: a light fade while typing.
  - Adding an item: a "pop" on the tapped tile's badge only.
  - First item of an order *(added 2026-12-29)*: the tiles, the categories and the search glide to their new place while the order area slides in. The same when it goes away.
  - Dialogs: every one grows out of the button that opened it and goes back into it, as in the demo *(in the app since 2026-12-29)*.
- **Highlighted order bar** with −/+ and the total on the Register button. *(Changed 2026-12-28)* It appears with the order, at the side of the dishes in a wide window (§5.2). The option that was always in view left the menu with less space all the time.
- **Duplicate warning + Undo** instead of a confirmation on every order.

**Reservations have their own screen (decided 2026-12-28).** They open from a button in the header, because the phone rings in the middle of an order and there is no time for a PIN. The number on it is what's still to come today, so nobody has to open the screen to know. It doesn't share the page with the order view: a tab next to the recent orders would hide them (Layout C, below).

**Rejected**
- Layout C (separate "New order" / "Orders" tabs): it hides recent orders while registering.
- Layout A2 (recent orders under the category pills): too few orders visible, and it splits the pills from the tiles they control.
- A confirmation dialog on every order.

**Visual style (decided 2026-12-28): *Elegante*.** Cream and gold, in light and dark, with Cormorant Garamond for headings and Jost for the rest (§10.6). Its tokens are in [`DESIGN.md`](../DESIGN.md). It takes the place of Nítido, which was decided on 2026-12-25:

*(Before)* **Nítido.** It was chosen over Cálido; both can still be seen in the clickable demo (`docs/demo/`). `visual-theme` brought it into the app. It also had a dark variant, chosen with a button in the header; light is the default. It reuses the dark surfaces of the demo's Nocturno option with Nítido's teal. The prototype's look was a placeholder. A logo is still to do.

## 9. Future: kitchen display

- A page served by the same backend, opened from a browser on a kitchen device (tablet, TV, mini PC). No install.
- Shows the queue (New and Preparing, oldest first) live, with the same "next step" buttons.
- Needs at that point:
  - Enable LAN access on the server.
  - A fixed IP or local hostname for the laptop.
  - A firewall rule.
  - A PIN or pairing for the kitchen device.
  - Keep the laptop from sleeping.
  - PDFs of tickets and the export of the sales: another device downloads them. The two routes that take a path write on the laptop's own disk, so they must stay for the desktop app only.
  - Handle two devices changing the same order. The backend already rejects invalid status moves, so the second one simply gets "already moved" and refreshes.

## 10. Open questions

### 10.1 Talonarios: details to confirm

**Confirmed:**
- Talonarios are numbered tickets that work with a printer (§5.6).
- Their number is the daily order number.
- Printing is a follow-up until the printer is available.

**Until the restaurant says otherwise (decided 2026-12-27),** the ticket uses the layout in §5.6. An address or a phone number can go in the header text, and a logo is left for later. The questions below don't block `talonarios`.

Still to confirm with the restaurant:
1. **What's printed:** the layout in §5.6 is a proposal. Do they need an address, a logo, or a phone number?
2. **Copies:** customer only, or customer + kitchen?
3. **The printer (follow-up):** which model will they buy? Connection (USB, network, Bluetooth) and paper width (58/80 mm). Recommend an ESC/POS-compatible thermal printer. We'll need it physically for testing.

### 10.2 Other questions

To confirm with the restaurant:
1. **Modifiers/extras** ("extra cheese +Bs 5", "no onions" as a choice rather than free text) and **allergens** on menu items.
2. ~~**Dine-in vs takeaway** flag on orders.~~ Decided 2026-12-26: every order says it, and *for here* is preselected (§4, §5.2).
3. **CSV/spreadsheet import** of the menu at setup.
4. Whether the laptop has a **touchscreen**. This affects tile sizing and long-press vs right-click. *(Decided 2026-12-20: the app supports both **Linux and Windows**, so the restaurant's operating system no longer limits the choice of laptop. Both are built and tested in CI.)*
5. **Tax display:** prices shown as-is, with no tax breakdown (no accounting in scope).

### 10.3 Reservations: confirmed

*(Asked for by the client, added 2026-12-27.)* The client wants to manage in the app the reservations that customers make by phone.

**Starting point** *(a proposal)*
- A reservation has the customer's name and phone number, the date and time, the number of people and an optional note.
- Its statuses are booked, arrived, didn't come and cancelled.
- The receptionist manages them without a manager PIN, because they answer the phone.

**Answered by the restaurant on 2026-12-28:**
1. **Tables:** they reserve specific tables, each once for lunch and once for dinner. The app gets tables, only for this (§4).
2. **Limit:** there is no maximum of people or reservations. The tables are the limit.
3. **Dishes and deposits:** no dishes in advance and no deposits.

The rules that came out of this are in §4, **Reservation**. Hours by day of the week, such as no dinner on Sundays, are left for later: each date is changed by itself.

### 10.4 Sales metrics: decided

*(Asked for by the client, added 2026-12-27. Decided 2026-12-31 in `sales-metrics`.)* The client wanted the sales report and other useful metrics, for today or for any other range of dates. They didn't ask for a specific metric.

**What it shows,** in Manage → *Ventas*: total sold, number of orders and average per order; sales by day or by month, and by hour; by category; for here and to take away; the best-selling dishes; and the cancelled orders with their reasons.

**Periods:** today, yesterday, this week, this month, last month, or a first and a last day. Always business days, a week starts on Monday, and a day after today can't be chosen. More than 62 days are shown by month. The days before the first order of the app aren't shown.

**Rules**
1. **What counts as a sale:** every order that isn't cancelled or undone, also one that isn't delivered yet, as it is now and in the day it was registered. Counting only the delivered ones would leave out the orders that nobody marked *Delivered*.
2. **Amounts are order totals, not money received,** because the app doesn't record payments. The screen says so next to the total.
3. **Category and name:** a dish counts in the category that it has now, with the name that it has now, also for its past sales. Moving it to another category moves its past sales too. The totals never change with that, and the price is always the one that each order kept.
4. **Cancelled orders** have their number and their reasons, and no amount. Two reasons that only differ in case, accents or spaces are one. Anyone can type a reason, so only the 10 most common are listed, and the rest are added up as *Otros motivos*. *Ver pedidos* lists the orders themselves, 50 at a time: the day, the number, the customer, why and who cancelled it.
5. **Nothing is stored.** The sales are added up from the orders each time, so an edit or a cancellation, also of a past day, is in them at once.
6. **Every part adds up to the total,** because all of them come from the same reading of the orders.

**Who sees it.** The question for the restaurant was whether everyone could see the sales in the PIN-free mode. *(Decided 2026-12-31 by the owner of the product)* No: they always need a manager's PIN ([§3.1](#31-pin-free-mode)).

**Left for later:** the reservations, the sales by employee, and comparing a period with the one before. The orders and the reservations already record what those need, so they would also cover the old ones.

**Exporting to Excel** is a change of its own ([§10.7](#107-export-to-excel-decided)).

### 10.5 Floor plan: planned

*(Idea added 2026-12-28. The whole plan is in `openspec/changes/floor-plan/`. Nothing is built yet, and there is no hurry.)* While taking a reservation, the form can switch from the list of tables to a plan of the restaurant. The plan shows where each table is and whether it is already reserved. It is only another way to choose: the list stays, and nobody has to use the plan.

**Decided on 2026-12-28**
- **It looks like a blueprint of the real place:** the walls, the entrance, the kitchen and the like, with each table as a rectangle. Tables alone on an empty grid don't help anyone to find their way.
- **Nobody has to bring a picture of the plan,** because it would be hard to get.
- **The manager puts it together from blocks,** in Manage → Tables. The edges of the rooms are the walls, the doors and windows go on them, and the tables are dragged to their place. Slanted and curved walls aren't possible. Drawing each wall by hand was rejected because it is hard to use, and drawing it once inside the app because moving a table would need a new version.

**Proposed in the change**
- *(Builder call)* The switch says *Lista* and *Plano*. The form opens with the list until someone changes it, and the laptop remembers the last one.
- *(Builder call)* A reserved table is on the plan with its time, and says who has it when someone points at it or touches it. The rest are *sin reserva*, never free: the app doesn't know about the customers who didn't reserve.
- *(Builder call)* A table without a place is still offered, below the plan. While no table has one, the form is as it is today.
- *(Builder call)* There is one plan. A second floor or a terrace is drawn beside the rest.
- *(Builder call)* The plan is only in the form. Showing it in *Reservas* too, for a whole lunch or dinner, can come later.

To ask the restaurant before building it:
1. **Whether they would use it,** because someone has to draw it once and keep it as the furniture is.
2. **Whether the tables are in one room or in several,** such as a second floor or a terrace.

### 10.6 Redesign

*(Idea added 2026-12-28, and built the same day. The whole plan is in `openspec/changes/archive/2026-12-28-ui-redesign/`.)* The whole app has a more elegant look, called *Elegante*, in place of Nítido. The order screen also works a little differently. The drawings are in the design project (§11, item 10), *Pedidos screens*, where every screen has the new look in light and dark.

**What the drawings show**
- **The look:** cream and gold instead of white and teal, with a dark version. Headings in Cormorant Garamond and the rest in Jost, rounder shapes, and dialogs that look like glass.
- **The header:** the title in the middle, the theme and the current user at the left, *Reservas* and *Administrar* at the right.
- **The order area appears with the first dish:** as a ticket at the side in a wide window, and as a strip at the bottom in one under 1280px.

**Decided on 2026-12-28**
- **Cormorant Garamond is only for headings.** Names of dishes and order numbers are in Jost, which is read faster. The drawings show Jost everywhere because of a mistake in their styles.
- **The order area is hidden while the order is empty,** as drawn. It also appears with only a customer's name, from a search or from a reservation. The option that is always in view was rejected: the menu would always have less space.
- **There is no photo of the restaurant for now.** *¿Quién está atendiendo?* and the first-time setup have a background of colour. A photo needs someone to provide it and a place that backups copy.
- **The text has the sizes and weights of the drawings:** 13px for *Reservas*, *Administrar* and the notes of an order, 14px for the description of a dialog, and thin headings. Everything else stays at 16px or more.

**Proposed in the change**
- *(Builder call)* The tiles move once, when the order area appears. Since 2026-12-29 they are seen getting there (`ticket-and-motion-fixes`). A second quick tap in the same place still counts for the same dish.
- *(Builder call)* A line under the categories says how to begin and how to mark a dish sold out, which the empty bar said.
- *(Builder call)* Some colours are darker than drawn and the glass is less see-through, so that everything can be read. The measures are in the design of the change.
- *(Builder call)* The fonts are inside the app, because it works without internet.

The rules in the backend are as they were.

Still to ask the restaurant:
1. **Whether they like it.** *(Decided 2026-12-28)* The owner of the product had it built before showing it, because it is the first design that the restaurant will see: Nítido was chosen on 2026-12-25 without them. If they don't like it, the order area that appears can stay with other colours.

### 10.7 Export to Excel: decided

*(Added 2026-12-31. The owner of the product decided to leave it out of `sales-metrics` and to do it as a change of its own, `sales-export`, which was decided the same day.)* The client may want the sales in a file, to keep them or to work with them outside the app. *Ventas* has a button, *Exportar a Excel*, that makes one with the days in view. It uses the periods of *Ventas* and the same rule for what counts as a sale ([§10.4](#104-sales-metrics-decided)), and it also covers the orders from before it.

**What goes in the file**
- **Two sheets.** *Resumen* has everything that *Ventas* shows, with every dish. *Pedidos* has one row for each order: the day, the number, the time, the service, the status, the total and who registered it.
- **Cancelled orders** are in *Pedidos* too, with their reason and without a total, so that its totals add up to the one of *Resumen*.
- **No customer names and no dishes of each order.** A file has no PIN: once it is saved, whoever opens it sees what it has. The day and the number are enough to find an order in *Talonarios*. The dishes would triple the rows, and the summary has their totals. A reason to cancel is written as someone typed it, so it could have a name.
- **Real numbers and dates,** so that Excel can add them up, sort them and filter them. The separators of the amounts are those of the computer that opens the file.
- **What the amounts are,** as on the screen: order totals of what wasn't cancelled, and not money received.

**Who can make it:** whoever can read the sales at that moment, without another PIN. The same sales are already in view, and they lock after 5 minutes without use ([§3.1](#31-pin-free-mode)).

**Where it goes:** the system's dialog asks each time, as with the PDF of a ticket. In a browser it is downloaded.

**Whether it is recorded:** each file leaves a line in the app's log, with the manager whose PIN opened the sales, the time and the days. Not in the database, so it is gone after the two weeks that the log is kept. The owner of the product knows.

**The counter doesn't wait.** The plan was to read the orders in parts. They are read at once instead: an order edited between two parts would make the sheets disagree, and a year takes about 0.2 seconds, little more than *Ventas* itself. The file is made and written afterwards, without the database, so a slow USB stick keeps no order waiting. Meanwhile the button says *Generando archivo…*.

**There is no PDF.** The plan had one of the summary. The owner of the product left it for later, as a change of its own if the client asks for it.

## 11. Mapping to OpenSpec

**Project context** (shared by every proposal): §2 Scope, §3 Users and roles, §7 Architecture, §8 UX principles.

**Proposals, in order:**
0. `app-foundation`: the skeleton with no features. Tauri 2 app with the embedded axum server, React + Tailwind + shadcn/ui, the WebSocket event channel, the database file in the app-data folder with the migrations setup, the Spanish strings file, and the test setup.
1. `persistence-and-backups`: automatic backups, restore, the backup warnings, and checking that the uninstaller keeps the app data. (The database location and migrations moved to `app-foundation`, since migrations need the file.)
2. `visual-theme`: the Nítido look in the app, light and dark, and the desktop behaviour (no browser menu or browser shortcuts).
3. `menu-catalog`: categories and items, and the Manage area for them.
4. `employees-and-access`: employees, current user, manager PIN and its 5-minute lock, optional PIN login and idle lock, PIN recovery code and generating a new one.
5. `first-time-setup`: start fresh or restore a copy, restaurant name (also in Settings), backup folder, first manager, and safer backups on a laptop without data. It follows `employees-and-access` because it creates the first manager and their PIN.
6. `pin-free-mode`: everyone can use the whole app without a PIN, except for what §3.1 lists. It follows `first-time-setup` because both change the same access rules, so that one is archived first.
7. `order-registration`: the main flow, duplicate check, Undo, edit-while-New. It also assigns the daily number, which is the talonario number.
8. `order-queue`: statuses, recent orders list, cancel, search.
9. `talonarios`: the ticket document, "Ver ticket", "Generar PDF", the ticket texts and paper width in Settings, and the Talonarios control screen.
10. **Design project in Claude** *(not an OpenSpec change: it touches no app code)*: a design system with the colours, fonts and spacing of `DESIGN.md`, and every screen in light and dark, with invented data, to try other styles without changing the code. It follows `talonarios` so that it includes the ticket, and comes before the next four so that their screens are drawn there first. What is changed there doesn't reach the app by itself: what is kept comes back through a normal change, which updates `DESIGN.md` first.
11. `reservations`: the reservations made by phone (§5.7), the restaurant's tables, and the hours of lunch and dinner. The restaurant answered its questions on 2026-12-28 (§10.3).
12. `ui-redesign`: a more elegant look for the whole app, and an order area that appears with the first dish (§10.6). Built on 2026-12-28, and not shown to the restaurant yet. It went before the next two so that their screens are built once, in the new look.
13. `floor-plan`: a plan of the restaurant to choose the tables of a reservation, as an option next to the list (§10.5). Planned on 2026-12-28 and not started. It needs the tables of `reservations`. There is no hurry: `sales-metrics` didn't depend on it and went first.
14. `sales-metrics`: the sales report and other metrics, by range of dates (§10.4). Built on 2026-12-31. It covers the orders from before it too. Counting the reservations is left for a later change.
15. `sales-export`: the sales and the orders in an Excel file (§10.7). Built on 2026-12-31, with the periods and the rules of `sales-metrics`. A PDF of the summary is left for later.
16. *(follow-up, once the printer is available)* `ticket-printing`: automatic printing, COPIA/MODIFICADO/ANULADO, the print queue, printer settings, ESC/POS. It can move up as soon as the printer arrives, any time after `talonarios`.
17. *(later)* `kitchen-display`.

*(Changed 2026-12-25)* `visual-theme` and `first-time-setup` were split out of `menu-catalog`. `employees-and-access` adds the 5-minute lock of Manage and the new recovery code, and shows the backup warning to everyone.

*(Changed 2026-12-27)* `talonarios` and `ticket-printing` had a separate block and are now in the list. The design project, `reservations` and `sales-metrics` are new.

*(Changed 2026-12-28)* `floor-plan` is new, after `reservations`. `ui-redesign` is new too, between the two.

*(Added 2026-12-31)* `sales-export` is new, after `sales-metrics`.

*(Added 2026-12-29)* `ticket-and-motion-fixes` isn't in the list: it brought back what the demo had and the app didn't (§5.6 and §8).

*(Added 2026-12-31)* `reservation-time-picker` isn't in it either: a list to choose the time of a reservation, asked for after using the form (§5.7).
