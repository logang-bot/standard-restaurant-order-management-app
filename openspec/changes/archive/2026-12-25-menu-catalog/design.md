# Design

## Context

See proposal.md for the motivation and specs/ for the requirements. Current state that shapes the approach:

- **Database.** All access goes through `Db::call`, one `rusqlite::Connection` behind a mutex, on a blocking thread. Its closure returns `rusqlite::Result<T>`. Migrations are numbered SQL files; the latest is `0002_settings.sql`. Foreign keys are on.
- **Empty databases.** `holds_no_restaurant_data` (`backend/src/backup/copy.rs`) treats a database as empty while every table except `settings` has no rows.
- **API.** Handlers in `backend/src/api/` return `ApiError`. Codes are listed in `ERROR_CODES`, `shared/error-codes.json` and `src/strings/es.ts`, kept in step by tests on both sides.
- **Events.** `EventBus::publish(kind, data)`. The UI's `EventClient` has `onEvent`, and `reloadCount` rises after a resync or a reconnect.
- **Test seams.** `Config` carries replaceable behaviour (`Restart`, `CopyFile`) and intervals, so integration tests can control them.
- **Frontend.** `Shell` in `src/App.tsx` holds the view state, and `openManage` is the only way into Manage. `ManageArea` shows only `BackupsScreen`. `src/lib/backups.ts` is the pattern for live data. The settings being edited in `BackupSettings` live in component state, so unmounting it loses them.
- **Colours.** Components can't contain raw colours (`src/rawColors.test.ts`). Every colour is a name in `src/index.css` with a light and a dark value.

## Goals / Non-Goals

**Goals:**
- Every catalog rule holds whatever the UI sends, checked in one place inside the transaction that writes.
- "Today" has a single definition, testable at any set time, that order numbers can use later.
- `GET /api/menu` is enough for the order screen, so `order-registration` needs no other menu endpoint.

**Non-Goals:**
- Handling two people editing the same item. The last save wins; one person uses the app at a time.
- A configurable business day start, or the "applies from the next day" rule for changing it.
- Paging or virtualised lists. A menu is around 100 items.

## Decisions

### 1. Tables
`0003_menu.sql` creates:

| `categories` | `menu_items` |
|---|---|
| `id INTEGER PRIMARY KEY` | `id INTEGER PRIMARY KEY` |
| `name`, `name_key` TEXT NOT NULL | `category_id` NOT NULL, references `categories(id)` |
| `color` TEXT NOT NULL | `name`, `name_key` TEXT NOT NULL |
| `sort_order` INTEGER NOT NULL | `price_centavos` INTEGER NOT NULL, CHECK > 0 |
| `active` INTEGER NOT NULL DEFAULT 1 | `description`, `short_name` TEXT NOT NULL DEFAULT '' |
| | `sort_order` INTEGER NOT NULL |
| | `popular` INTEGER NOT NULL DEFAULT 0 |
| | `sold_out_on` TEXT, a business date `YYYY-MM-DD` or NULL |
| | `active` INTEGER NOT NULL DEFAULT 1 |

Unique partial indexes: `categories(name_key) WHERE active = 1` and `menu_items(category_id, name_key) WHERE active = 1`.

- The migration inserts nothing. A seeded row would make a new database count as holding data, and a restore on a new laptop would then offer it as the newest copy.
- *Why the indexes as well as the Rust checks:* the Rust check gives the right error code; the index means a bug can't break the rule.

### 2. Comparing names
`name_key(name)` in `backend/src/text.rs`: decompose (NFD), drop combining marks, lowercase, and collapse runs of whitespace. It uses the `unicode-normalization` crate. SQLite's `lower` and `NOCASE` only handle ASCII.
- The key is stored because an index needs it.
- *Consequence:* ñ and n count as the same letter, so *Piña* and *Pina* clash. The demo's search works the same way, and §5.2 wants matching to ignore accents.
- Kept separate from the menu because customer names and searches need it later.

### 3. Business day
`backend/src/business_day.rs`:
- `business_day(local: NaiveDateTime, start: NaiveTime) -> NaiveDate`, pure: the date of `local`, minus one day when its time is before `start`. `DEFAULT_START` is 04:00.
- `Clock`, a cloneable wrapper around `Fn() -> NaiveDateTime` in `Config`, defaulting to `chrono::Local`. Tests set the time through it.
- A task started by `backend::start` compares the business day with the last one it saw, every 60 s (`Config::business_day_check_interval`), and publishes `business_day.changed` with `{"businessDay": "2026-12-21"}` when they differ.

*Alternative:* sleep until the next 04:00. Tokio's timers may not advance while the laptop is asleep, and the clock can be changed, so a short periodic comparison is more reliable and costs nothing noticeable.

### 4. Sold out
Marking stores today's business day in `sold_out_on`; clearing stores NULL. The API returns `soldOut: bool`, true when the stored day equals today's. Old marks are left as they are: they no longer match, so nothing has to run at 04:00 to clear them.

### 5. Rules in one module
`backend/src/menu.rs` has the types and functions `load`, `create_category`, `update_category`, `move_category`, `create_item`, `update_item` and `move_item`. Each takes a connection and, where needed, today's date.
- An update reads the row, applies the given changes, and checks the **result** as a whole. Moving, renaming and showing an item in one save is therefore judged by where it ends up.
- `MenuError` covers the five codes, invalid input and database errors. As `Db::call` only returns SQLite errors, its closure returns `Ok(Result<T, MenuError>)`. The transaction rolls back when dropped, so an early return changes nothing.

### 6. API

| Request | Body | Success |
|---|---|---|
| `GET /api/menu` | | 200, the menu |
| `POST /api/menu/categories` | `name`, `color` | 201, `{id, menu}` |
| `PATCH /api/menu/categories/{id}` | any of `name`, `color`, `active` | 200, `{id, menu}` |
| `POST /api/menu/categories/{id}/move` | `beforeId`: an ID, or `null` for last | 200, `{id, menu}` |
| `POST /api/menu/items` | `name`, `categoryId`, `priceCentavos`; optional `description`, `shortName`, `popular`, `soldOut` | 201, `{id, menu}` |
| `PATCH /api/menu/items/{id}` | any of the above, plus `active` | 200, `{id, menu}` |
| `POST /api/menu/items/{id}/move` | `beforeId`, an item of the same category, or `null` | 200, `{id, menu}` |

The menu is `{businessDay, categories: [{id, name, color, active}], items: [{id, categoryId, name, priceCentavos, description, shortName, popular, soldOut, active}]}`, in display order and including hidden entries.

- *Why PATCH:* the star and the availability switch send one field, and a form sends only what was edited. A form left open past 04:00 then can't mark an item sold out again by accident.
- *Why return the whole menu:* it is a few kilobytes, and the caller shows the result without a second request.
- *Why "move before" instead of a full list of IDs:* the UI may be leaving hidden items out, and a full list from it would be incomplete.
- `beforeId` must be present, so forgetting it isn't read as "last".
- Unknown fields are refused, so a misspelt one isn't silently ignored.
- After a commit, the handler publishes `menu.changed` with `{}`. Windows reload the menu.

| Code | Status |
|---|---|
| `category_name_taken`, `item_name_taken`, `category_has_visible_items`, `category_hidden` | 409 |
| `menu_entry_not_found` (path ID, or a `categoryId` that doesn't exist) | 404 |
| `bad_request` (length, price or colour out of range, wrong `beforeId`) | 400 |

A move rewrites `sort_order` as 0, 1, 2… for the affected list, in the same transaction.

### 7. Colours by name
The backend stores and checks `orange`, `red`, `mustard`, `brown`, `blue`, `purple`, `green` and `pink`. `src/index.css` gives each a `--category-<name>` value in light and dark, starting from `DESIGN.md`.
- The UI maps names to classes with a fixed table, because Tailwind only generates classes it finds written out.
- Colour is never the only sign: the category's name is always next to it, and each swatch in the form has a Spanish name.
- *Alternative:* storing hex, as the demo does. It ties the data to the light theme and lets a colour outside the palette in.

### 8. Live menu in the UI
`src/lib/menu.ts` and `MenuProvider` follow `src/lib/backups.ts`: load once, reload on `menu.changed`, `business_day.changed` and `reloadCount`, and drop answers older than the newest known menu. Unlike backups, a failed first load is kept as a state, so the screen can offer *Reintentar* rather than look empty.

### 9. Sections stay mounted
`ManageArea` renders a section the first time it is opened and afterwards only hides it with the `hidden` attribute, which also removes it from the tab order and from screen readers. Leaving Manage unmounts everything, as today.
- *Alternative:* lifting each draft into `ManageArea`. That is more code for every section with a form.
- `openManage` takes a target: nothing (stay, or *Productos* when closed), or *Copias de seguridad* with an optional backup to restore. `Header` therefore needs separate callbacks for *Administrar* and the backup warning, which share one today.

### 10. Forms
- Dialogs use the existing `Dialog`, with closing on an outside click turned off. Initial focus goes to the name.
- `parseMoney(text): number | null` in `src/lib/money.ts` builds centavos from the digits, with no floating point. The backend checks the range again.
- The save button is disabled and `aria-busy` while saving. A ref also blocks a second submit in the same frame.
- Error codes map to a field: names to the name field, `category_hidden` to the category or the visibility switch, and the rest to the form.
- Only visible categories are offered, plus the item's current one if it is hidden.

### 11. Reordering
`@dnd-kit/core` with `@dnd-kit/sortable`: pointer and keyboard sensors, and announcements whose text comes from `es.ts`. The list shows the new order at once and goes back if the request fails.
- *Alternative:* the browser's own drag and drop. It has no keyboard support, and works differently in WebKitGTK and WebView2.
- *Alternative:* up and down buttons. Simple, but §5.5 asks for dragging, and moving an item twenty places would take twenty clicks.
- *Alternative:* `@dnd-kit/react`, the rewrite of the same library. It is still below version 1.

### 12. Messages
A small toast (`src/components/ui/toast.tsx`, one at a time, `role="status"`, about 3 s) confirms saves, as in the demo. A failure outside a form, such as a switch or a move, uses the same place with `role="alert"` and stays until closed. *Deshacer* isn't included; `order-registration` adds it. The saved row is highlighted briefly and scrolled into view.

## Risks / Trade-offs

- [Anyone can edit the menu until the PIN exists] → Stated in the proposal. `openManage` is still the only way in, so `employees-and-access` adds the PIN in one place.
- [`@dnd-kit/core` is stable but rarely updated] → It is used only by one sortable-list component, so replacing it touches one file.
- [Dragging can behave differently in the two webviews, and jsdom can't show it] → Tests cover the keyboard path and the request sent; dragging is checked by hand on Linux and added to `docs/pending-checks.md` for Windows.
- [A wrong laptop clock gives the wrong business day] → Accepted: the app is offline and has no other source of time.
- [Hidden sections keep listening to events] → Three light screens; nothing polls.

## Migration Plan

- Schema 2 becomes 3 at first start, in one transaction, adding two empty tables.
- Rollback: an older app refuses the database (`database_too_new`). Reinstall the newer version, or restore a backup taken before the upgrade.
- Archive `persistence-and-backups` before this change: the *Manage area* requirement modified here only reaches the main specs then.
