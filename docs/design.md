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

**Out of scope for now**
- Accounting, payments, cash register, invoicing
- Reports and statistics
- Ticket/receipt printing
- Phone, delivery or online orders (walk-in only)
- More than one person using the app at the same time

**Designed for, built later**
- A **kitchen screen** on a separate device on the local network. Reception and kitchen are far apart, so a second monitor on a cable isn't an option. See [§9](#9-future-kitchen-display).

## 3. Users and roles

| Role | Can do |
|---|---|
| **Receptionist** | Register orders, edit orders that are still New, move orders through statuses, mark an item sold out |
| **Manager** | Everything the receptionist can, plus the Manage area: items, categories, employees, backups, settings. Protected by a PIN. |

- One person uses the app at a time, on one laptop at the reception counter.
- **Current user (decided).** The current employee's name is always shown in the header. Every order and status change records who made it, which is what lets the duplicate warning say "registered by Manager, 3 min ago". Switching user: tap the name in the header, then tap your name in the list.
- **Optional PIN login (decided).** In Manage → Settings, a manager can turn on **"Require PIN to use the app"**:
  - **Off (default):** tap your name and you're in. This is identification, not security.
  - **On:** tap your name, then enter your 4-digit PIN. This applies when the app starts and every time the user switches.
  - *(Builder call)* When PIN login is turned on, an employee who has no PIN yet is asked to create one the first time they tap their name. A manager can reset anyone's PIN from Employees.
  - *(Builder call)* When PIN login is on, an extra setting **"Lock after N minutes idle"** (off by default) returns to the name list after inactivity, so an unattended laptop isn't left open. The order draft in progress is kept.
  - *(Builder call)* After 5 wrong PINs in a row, that name is locked for 30 seconds.
- **Manage always needs a manager PIN,** whatever the setting and even if a manager is the current user, so the area can't be left open by accident.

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
| name | Required |
| category | Required, exactly one |
| price | Required, in Bolivianos (BOB), stored as an integer number of centavos (no floating-point money) |
| description | Optional, shown in Manage, not on the tile |
| photo | Optional, stored in the app data folder (whether it's shown on the tile is decided in the visual style step) |
| short name | Optional, a shorter label for the kitchen screen/tickets later |
| display order | Order within its category |
| show in ★ Popular | Flag. Popular is the default tab on the order screen. |
| available today | "Sold out" toggle, changed during service |
| active | Hidden items disappear from ordering but are **never deleted**, because old orders refer to them |

**(open)** Modifiers/extras (for example "extra cheese +Bs 5") and allergens. To be confirmed with the restaurant.

### Order
| Field | Notes |
|---|---|
| id | Internal |
| idempotency key | UUID created when the order draft starts; UNIQUE in the DB, so a double-submit can never create two orders |
| daily number | #1, #2… restarting every business day, easy to call out. See "Daily order numbers" below |
| customer name | Required. It's how the customer is called when the order is ready |
| lines | One or more order lines |
| status | See the state machine below |
| total | Computed from the lines and stored |
| created by / created at | Employee and timestamp |
| cancel reason | Required when cancelled |

**Daily order numbers.** Every order has two identifiers:
- An **internal ID** that never repeats. Only the system uses it.
- A short **daily number** that people see and call out ("¡Número 12, Carla!"). It starts at #1 every business day (at 04:00 by default, see Settings) and goes up by one with each registered order.

Rules:
- Numbers are given out in registration order and never reused within the day. An order that is undone or cancelled keeps its number, and the next order gets the next one.
- The same number exists on different days, so anywhere outside "today" (search results, history) the number is always shown with its date, for example *#12 · 20 dic*.
- Searching "12" or "#12" finds today's #12 first. Older orders with that number appear below, labelled with their dates.
- The future kitchen screen uses the same numbers.

### Order line
| Field | Notes |
|---|---|
| item | Reference to the menu item |
| name and price snapshot | **Copied at order time**, so later price or name changes never rewrite past orders |
| quantity | ≥ 1 |
| note | Optional free text, for example "no onions" |

### Status change (audit trail)
Order, from status, to status, employee, timestamp. Every change is recorded, including creation, edits and cancellation.

### Employee
Name, role (receptionist / manager), PIN (4 digits, stored hashed with a slow hash such as Argon2), active. Managers always have a PIN. Receptionists need one only when "Require PIN to use the app" is on.

*(Builder call)* **Forgotten PINs.**
- Any manager can reset another employee's PIN.
- If every manager is locked out, first-time setup has generated a one-time **recovery code**, shown once with a prompt to print or write it down. That code resets a manager PIN and is then replaced with a new one.
- Without this, the restaurant could be locked out of Manage permanently.

### Settings
Backup folder, number of backups to keep, duplicate-check window (default 15 minutes), restaurant name, **business day start** (default 04:00), **require PIN to use the app** (default off), **lock after N minutes idle** (default off; only when PIN is required).

*(Builder call)* **The business day.** "Today" means the business day, not the calendar day: it starts at the configured time (default 04:00), so a late shift past midnight keeps its numbering. Daily order numbers restart, sold-out flags reset, and "today" in search and in Recent orders are all based on this one boundary.

### Order status state machine

```
           ┌──────────► Cancelled ◄──────────┐
           │                │                │
  New ──► Preparing ──► Ready ──► Delivered
```

- Allowed moves: New → Preparing → Ready → Delivered. Any state except Delivered → Cancelled.
- No going backwards, except an "undo last status change" for a short time, for mis-taps.
- The backend enforces the rules. The UI only offers valid buttons.
- **Edit** is allowed only while the order is **New**. After that, cancel it and register a new one.

## 5. Flows

### 5.1 First-time setup
When the app starts with no employees and no menu, it opens a guided setup instead of the order screen:
1. Restaurant name and backup folder.
2. Create the first manager (name + PIN).
3. Create categories.
4. Create items. **(open)** Optionally import items from a spreadsheet (CSV), which would save a lot of typing for a 70+ item menu.

After setup, the app opens on the order screen. The same screens remain available later from Manage.

### 5.2 Register an order (main flow)

Validated with a clickable prototype: [`docs/prototype/order-entry.html`](prototype/order-entry.html). It shows layout and behavior only; the look is a placeholder, and its English labels and $ prices are placeholders too (the real UI is in Spanish with Bolivianos, see §7). The sketch below uses English labels for readability.

```
┌──────────────────────────────────────────────────────────┬──────────────────────┐
│ New order                                 ⚙ Manage  Ana  │                      │
├──────────────────────────────────────────────────────────┤ RECENT ORDERS        │
│ [★ Popular] [Burgers 12] [Tacos 16] [Drinks 22] … [find] │ [search name or #  ] │
│ ┌──────────┐ ┌──────────┐ ┌──────────┐                   │ #43 Carla   ● new    │
│ │ Classic 2│ │ Cheese   │ │ Chicken  │   adaptive tiles  │ 2× Classic, Cola     │
│ └──────────┘ └──────────┘ └──────────┘                   │ [Start preparing]    │
│ ┌──────────┐ ┌──────────┐ ┌──────────┐                   │ #42 Luis  ● preparing│
│ │ Cola    1│ │ Lemonade │ │ Fries    │                   │ [Mark ready]         │
│ └──────────┘ └──────────┘ └──────────┘                   │ …                    │
│ ┌─ ORDER BAR (highlighted) ─────────────────────────────┐│                      │
│ │ Customer [Carla ]  −2× Classic+  −1× Cola+  [Register · Bs 18,50] ││           │
│ └───────────────────────────────────────────────────────┘│                      │
└──────────────────────────────────────────────────────────┴──────────────────────┘
```

1. **The screen always opens here.** "New order" is the home screen, and the recent orders column is always visible on the right. The user never has to navigate away to check whether an order already exists.
2. **Pick items.**
   - Category pills across the top. **★ Popular** is first and selected by default.
   - **Adaptive tiles:** tiles grow when a category has few items and shrink into more columns when it has many. Scrolling is a last resort. This handles a large menu while keeping tiles as big as possible.
   - Each tile shows a category color edge, name, price and a quantity badge once added.
   - **Type to find:** typing any letter, without clicking a search box first, filters the whole menu. Esc clears it. *(Builder call)* All search and name matching ignores case and accents ("jose" finds "José"), including the same-customer-name duplicate check.
   - Tap a tile to add one, tap again for +1.
   - Sold-out items appear greyed out and can't be added.
3. **Review in the order bar.**
   - Highlighted (dark, raised) so it reads as "this is what will be saved".
   - Shows each line with −/+, a way to add a note to a line, the item count and the total.
4. **Customer name.** Required. Register can't proceed without it, and the field is highlighted if missing. Enter in the name field registers.
5. **Register.** The total is shown on the button.
   - **Duplicate check:** if an order registered within the last 15 minutes (configurable) has **exactly the same items**, or **the same customer name**, a dialog shows that order, when it was registered and by whom, with **Show existing order** (default) and **Register anyway**.
   - Otherwise the order is saved, appears at the top of recent orders with a brief highlight, and the form clears for the next customer.
   - An **Undo** bar appears for 8 seconds. Undo puts the order back into the form for correction. *(Builder call)* In the database the order is **not deleted**: it is moved to Cancelled with the reason "Undone", recorded in the audit trail, and its daily number is **not reused**, so no number is ever called out twice. Registering the corrected draft creates a new order with a new number and a new idempotency key.
   - **No confirmation dialog on every order.** It gets clicked through by habit within days and stops protecting anything. The rare duplicate warning and the Undo bar replace it.

### 5.3 Move an order through statuses
- Each card in Recent orders has **one large "next step" button**: *Start preparing* → *Mark ready* → *Delivered*. One tap, no menus.
- **Cancel** is behind a small "⋯" button, with a confirmation and a required reason. This is the one place a confirmation is worth it: it's rare and destructive.
- Recent orders lists active orders (New, Preparing, Ready) first, oldest first within each status so the **next order is obvious**, followed by the last few Delivered/Cancelled ones. Delivered orders drop off after 10 minutes but stay findable with search (by name or number, for today and previous days).

### 5.4 Edit a registered order
- Only while **New**: tapping the card loads it into the order bar in "editing #43" mode (clearly labelled, with Save changes / Discard).
- After New, editing isn't allowed, since the kitchen may already be working on it: cancel and re-register.

### 5.5 Manage area (items, categories, employees, backups, settings)
- **Entry point:** a ⚙ **Manage** button in the header, asking for a manager PIN. It opens a separate area with its own navigation: **Items · Categories · Employees · Backups · Settings**, plus a clear "Back to orders" button. It's never part of the order-entry screen, because it's mostly used once at setup and rarely afterwards.
- **Items:** list filterable by category; create, edit, hide/unhide, reorder within a category, mark Popular, mark sold out.
- **Categories:** create, rename, recolor, reorder, hide. A category with active items can't be hidden until its items are moved or hidden.
- **Employees:** add, rename, set role, set/reset PINs, deactivate.
- **Backups:** see [§6](#6-data-safety).
- **Settings:**
  - Restaurant name and business day start.
  - Duplicate-check window.
  - **Require PIN to use the app**, and the idle lock.
  - Number of backups to keep.
- **Exception:** "sold out today" is also reachable from the order screen (right-click / long-press on a tile, then confirm), without a PIN, because it changes during service. Sold-out flags reset automatically at the start of the next day.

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
- If no backup folder is set, or the last backup is more than 2 days old, the header shows a visible warning to managers.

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
└───────────────────────────────────────────────────────┘
```

- **Tauri 2** desktop app. It uses the operating system's built-in web engine, so the install is small and memory use is low. It feels like a real app: its own window and icon, can start at boot, no browser tab to close by accident, and it can keep the laptop awake.
- **One API from day one.** The Rust backend runs a small HTTP + WebSocket server (axum). The reception window talks to it the same way the future kitchen screen will, so adding the kitchen screen means adding a page, not rebuilding the backend. On day one it listens on localhost only; LAN access is turned on with the kitchen screen.
- **The database belongs to the backend.** The UI never runs SQL. Business rules (status transitions, duplicate check, edit-only-when-New, price snapshots) live in Rust and are unit-tested there.
- **Live updates.** The backend pushes change events (order created, updated, status changed, menu changed) over WebSocket. The UI subscribes instead of polling.
- **Frontend:** React + TypeScript + Tailwind CSS + shadcn/ui.
- **Database:** SQLite with versioned migrations. Money stored as integer centavos.
- **Language and currency (decided):** the UI is **Spanish only**, and all prices are in **Bolivianos (BOB)**. Amounts are formatted for Bolivia (`es-BO`): the "Bs" symbol, a comma as the decimal separator and a dot for thousands, for example *Bs 1.234,50*. The exact output of `Intl.NumberFormat('es-BO', { currency: 'BOB' })` is to be verified in the target webview. No translation framework is needed, but all UI text should still live in one place (a single strings file) so wording is easy to review and change. Dates and times use Spanish formatting (for example *hace 3 min*, *20 dic*).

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
3. **Always show the truth.** The order bar shows exactly what will be saved, and recent orders show what's already in.
4. **Warn only when something looks wrong.** Undo is better than "Are you sure?".
5. **Motion helps, never blocks.** Animations are short, never make the user wait, and turn off when the system's "reduce motion" setting is on.
6. **Modern and polished.** It should look like a current product, not a legacy POS.

**Decisions made with the prototype**
- **Layout A:** order entry on the left, recent orders always visible on the right.
- **Adaptive tile sizing** per category, with ★ Popular as the default tab.
- **Animations:**
  - Category change: old tiles fade out in about 90 ms, new tiles rise and fade in with a short stagger.
  - Search: a light fade while typing.
  - Adding an item: a "pop" on the tapped tile's badge only.
- **Highlighted order bar** with −/+ and the total on the Register button.
- **Duplicate warning + Undo** instead of a confirmation on every order.

**Rejected**
- Layout C (separate "New order" / "Orders" tabs): it hides recent orders while registering.
- Layout A2 (recent orders under the category pills): too few orders visible, and it splits the pills from the tiles they control.
- A confirmation dialog on every order.

**Still to do:** the **visual style** (palette, typography, tile photos/icons, logo). It's its own step, done before the UI is implemented: 2–3 style options on the prototype screen, one chosen, which then becomes the design system. The prototype's look is a placeholder.

## 9. Future: kitchen display

- A page served by the same backend, opened from a browser on a kitchen device (tablet, TV, mini PC). No install.
- Shows the queue (New and Preparing, oldest first) live, with the same "next step" buttons.
- Needs at that point:
  - Enable LAN access on the server.
  - A fixed IP or local hostname for the laptop.
  - A firewall rule.
  - A PIN or pairing for the kitchen device.
  - Keep the laptop from sleeping.
  - Handle two devices changing the same order. The backend already rejects invalid status moves, so the second one simply gets "already moved" and refreshes.

## 10. Open questions

To confirm with the restaurant:
1. **Modifiers/extras** ("extra cheese +Bs 5", "no onions" as a choice rather than free text) and **allergens** on menu items.
2. **Dine-in vs takeaway** flag on orders.
3. **CSV/spreadsheet import** of the menu at setup.
4. **The laptop's operating system** (Windows or Linux) and whether it has a **touchscreen**. This affects tile sizing, long-press vs right-click, and installer testing.
5. **Ticket printing** for the customer or the kitchen (later).
6. **Tax display:** prices shown as-is, with no tax breakdown (no accounting in scope).

## 11. Mapping to OpenSpec

**Project context** (shared by every proposal): §2 Scope, §3 Users and roles, §7 Architecture, §8 UX principles.

**Proposals, in order:**
1. `persistence-and-backups`: database, migrations, app-data location, automatic backups, restore.
2. `menu-catalog`: categories and items, the Manage area for them, first-time setup.
3. `employees-and-access`: employees, current user, manager PIN, optional PIN login and idle lock, PIN recovery code.
4. `order-registration`: the main flow, duplicate check, Undo, edit-while-New.
5. `order-queue`: statuses, recent orders list, cancel, search.
6. *(later)* `kitchen-display`.

The visual style step happens before the first UI-heavy proposal (`menu-catalog`).
