# Design

## Context

See proposal.md for the motivation and the specs for the behavior. What the code has today:

- **The order view is an empty `<main>`** in `Shell` (`src/App.tsx`), shown while Administrar is closed. The menu, access, backup and toast providers are above it.
- **Rule modules own their writes.** `menu.rs` and `employees.rs` open one immediate transaction per change and roll it back on any refusal. The handlers in `api/` turn a refusal into `ApiError::Rule { status, code, message }` and publish the event.
- **Routes are in two groups.** `open_routes()` needs only the app token. `management_routes()` also needs manager access, or the PIN-free mode.
- **`Access::current_user`** gives the employee behind the `X-Session` header. Nothing but the restored-data notice uses it yet.
- **`Clock`** gives local time and the business day, and tests can set it. Stored times are RFC 3339 in UTC with milliseconds.
- **Sold out is a date** on the item (`sold_out_on`), so it ends by itself. Only `PATCH /api/menu/items/{id}` writes it, which needs manager access.
- **Live data** follows `useLiveMenu`: it reloads on its event and on reconnection, and drops answers that arrive late.
- **One toast at a time,** at the bottom of the window. A new one replaces the last.
- **The demo** (`docs/demo`) has the approved look, texts and tile sizing. It keeps orders in memory and was never tested in the app's WebViews.

## Goals / Non-Goals

**Goals:**
- Every rule about an order is in Rust and holds for any client. The UI repeats a rule only to avoid sending something that would be refused.
- `order-queue`, `talonarios` and later changes can build on the tables without rebuilding them.

**Non-Goals:**
- A general undo. Only a registration and *Vaciar* can be undone.
- Reading an order's history in the UI. It is stored now, because it can't be recovered later.
- Paging or searching orders. A day has a few hundred at most.

## Decisions

### 1. Tables

`backend/migrations/0005_orders.sql` inserts nothing, because a database with only settings has to count as empty (`backup/copy.rs`).

```sql
CREATE TABLE orders (
    id              INTEGER PRIMARY KEY,
    idempotency_key TEXT NOT NULL UNIQUE,
    business_day    TEXT NOT NULL,
    daily_number    INTEGER NOT NULL CHECK (daily_number > 0),
    customer_name   TEXT NOT NULL,
    customer_key    TEXT NOT NULL,          -- text.rs, as for employees
    service         TEXT NOT NULL CHECK (service IN ('dine_in', 'takeaway')),
    status          TEXT NOT NULL DEFAULT 'new'
        CHECK (status IN ('new', 'preparing', 'ready', 'delivered', 'cancelled')),
    total_centavos  INTEGER NOT NULL CHECK (total_centavos > 0),
    version         INTEGER NOT NULL DEFAULT 1,
    created_by      INTEGER NOT NULL REFERENCES employees (id),
    created_at      TEXT NOT NULL,
    undone          INTEGER NOT NULL DEFAULT 0,
    cancel_reason   TEXT,
    UNIQUE (business_day, daily_number),
    CHECK (undone = 0 OR status = 'cancelled'),
    CHECK (status <> 'cancelled' OR undone = 1 OR cancel_reason IS NOT NULL)
);
CREATE INDEX orders_created_at ON orders (created_at);

CREATE TABLE order_lines (
    order_id            INTEGER NOT NULL REFERENCES orders (id),
    version             INTEGER NOT NULL,
    position            INTEGER NOT NULL,
    item_id             INTEGER NOT NULL REFERENCES menu_items (id),
    item_name           TEXT NOT NULL,
    unit_price_centavos INTEGER NOT NULL,
    quantity            INTEGER NOT NULL CHECK (quantity > 0),
    note                TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (order_id, version, position)
);

CREATE TABLE order_events (
    id            INTEGER PRIMARY KEY,
    order_id      INTEGER NOT NULL REFERENCES orders (id),
    kind          TEXT NOT NULL,            -- 'registered', 'edited', 'undone'
    from_status   TEXT,
    to_status     TEXT NOT NULL,
    version       INTEGER NOT NULL,
    customer_name TEXT NOT NULL,
    service       TEXT NOT NULL,
    employee_id   INTEGER NOT NULL REFERENCES employees (id),
    at            TEXT NOT NULL
);
CREATE INDEX order_events_order ON order_events (order_id);
```

- **Lines per version.** An edit inserts all its lines again with `version + 1`. The current lines are those of `orders.version`. Nothing is deleted, and the history has what the order was before.
  - *Alternative:* replace the lines and keep a JSON copy in the event. Two formats for the same data, and one of them can't be checked by the database.
- **All five statuses now.** SQLite can't change a CHECK without rebuilding the table. This change writes only `new` and `cancelled`.
- **`kind` has no CHECK,** for the same reason: later changes add kinds. The Rust enum is the list.
- **No unique index on the dish,** so that separate lines for the same dish need no migration if the restaurant asks for them. That a dish appears once is a Rust rule.
- **`undone` instead of a reason text.** The backend doesn't store Spanish, and an English word in a column the UI shows would leak. The last CHECK already covers what `order-queue` needs: a cancelled order has a reason unless it was undone.
- **`created_by` points to the employee,** so a rename shows everywhere. Employees are never deleted.

### 2. API

| Request | Needs | Success |
|---|---|---|
| `GET /api/orders` | app token | 200 `{ businessDay, duplicateMinutes, orders }` |
| `POST /api/orders` | current user | 201 order, or 200 for a repeated key |
| `PUT /api/orders/{id}` | current user | 200 order |
| `POST /api/orders/{id}/undo` | current user | 200 order |
| `PUT /api/orders/settings` | manager access (free in the PIN-free mode) | 204 |
| `PUT /api/menu/items/{id}/sold-out` | current user | 200 `{ id, menu }`, as every menu change |

```jsonc
// POST /api/orders. PUT has the same without idempotencyKey and
// confirmedDuplicateId, and with "version".
{
  "idempotencyKey": "9f2c…",
  "customerName": "Carla",
  "service": "dine_in",
  "lines": [{ "itemId": 3, "quantity": 2, "note": "uno sin cebolla" }],
  "totalCentavos": 7000,
  "confirmedDuplicateId": 8
}

// An order
{
  "id": 9, "businessDay": "2026-12-26", "number": 9,
  "customerName": "Carla", "service": "dine_in",
  "status": "new", "undone": false, "version": 1, "totalCentavos": 7000,
  "createdAt": "2026-12-26T16:20:11.120Z",
  "createdBy": { "id": 2, "name": "Ana" },
  "lines": [{ "itemId": 3, "name": "Silpancho", "unitPriceCentavos": 3500, "quantity": 2, "note": "uno sin cebolla" }]
}
```

New error codes, in `ERROR_CODES`, `shared/error-codes.json` and `es.ts`, which the existing tests keep in step:

| Code | Status | `data` |
|---|---|---|
| `session_required` | 403 | |
| `order_duplicate` | 409 | `{ order, match: "items" \| "customer" }` |
| `order_key_used` | 409 | `{ order }` |
| `order_item_unavailable` | 409 | |
| `order_total_changed` | 409 | |
| `order_not_editable` | 409 | |
| `order_changed` | 409 | |
| `order_undo_expired` | 409 | |
| `order_not_found` | 404 | |

- `ApiError::Rule` gets `data: Option<serde_json::Value>`, left out of the body when there is none.
- A `CurrentUser` extractor reads `X-Session` and refuses with `session_required`. A handler that takes it can't forget the check. The employee it gives is the one recorded.
- `/api/orders/settings` and `/api/orders/{id}` don't clash: axum prefers the fixed path.
- *Alternative:* `PATCH` with only what changed. The bar always has the whole order, and the total has to match the whole.

### 3. Registering, in one transaction

`orders::register` runs in one immediate transaction, so two requests are always handled one after the other. The order of the checks decides which refusal the user sees:

1. Shape and limits → `bad_request`.
2. The key exists → the saved order if the content is the same, else `order_key_used`. The content is compared with version 1, so a late retry is recognised also after an edit. The total isn't compared: a price may have changed since.
3. Each dish exists, is visible and isn't sold out.
4. The total of today's prices is the one sent.
5. Duplicates.
6. Number: `max(daily_number) + 1` of the business day, or 1. Then the order, its lines and its event.

The key is checked before the dishes, prices and duplicates, because an order that was saved must be returned even if a dish has sold out since, and must not be reported as a duplicate of itself.

- The clock is read once, inside the transaction. `created_at` and the business day can't be on different sides of 04:00.
- **Number from the orders themselves,** not from a counter in the settings. It can't get out of step, and undone orders keep theirs because their rows stay.
- *Alternative:* let the unique index catch a repeated key. It would work for two identical requests, but says nothing about the content.

### 4. Duplicates

Compared with orders that aren't cancelled and were created less than the window ago, newest first. The first match is the one reported.

- **Same dishes:** the same set of `item_id` and quantity in the current version.
- **Same name:** the same `customer_key`.
- **By time, not by business day,** so an order at 03:55 still counts at 04:02.
- **An order from the future counts as recent.** It means the laptop's clock was set back, and a warning too many is better than a duplicate.
- **`confirmedDuplicateId`** leaves out orders with that ID or a lower one. The user saw the newest match, so older ones don't ask again, and a newer one does.
  - *Alternative:* a `force` flag. It would also skip a duplicate that another window registered while the dialog was open.

`GET /api/orders` includes those orders of the previous day too. Otherwise *Ver pedido existente* would have no card to go to just after 04:00.

### 5. Editing

- Allowed only while `status = 'new'`, checked in the same transaction as the write. `order-queue` changes the status in its own transaction, so one of the two always sees the other.
- **Version check** before anything else about the content: a stale one is `order_changed`.
- **Prices:** a dish in the current version keeps its name and price. Any other gets today's.
- **Availability:** only the quantity above the current one needs a dish that is visible and not sold out. The kitchen already counted on the rest.
- **No difference:** the order is returned as it is, without a new version or event.
- Number, business day, `created_at` and `created_by` never change.
- **No duplicate check.** The order was already checked, and correcting it usually makes it more like what the customer said, not less.

### 6. Undo

Undo sets `cancelled` and `undone` if the order is new, has version 1, and was created at most 30 seconds ago. The UI offers it for 8 seconds, and the rest is for a slow click or a slow laptop. An order that is already undone is returned as it is, so a lost answer can be retried.

- **The 8 seconds belong to the order,** not to the notice on screen. Discarding an edit brings the notice back with what is left.
- **After a failure that can pass** (no connection, nobody signed in, an internal error) it is offered for 8 more seconds, up to the backend's 30. Until `order-queue` there is no other way to cancel the order. The notice also stays when the list already says *Anulado*, because then only the answer was lost.
- **One request at a time:** an undo and a save share the same lock. An undo puts its order on top of the stack, so a save on its way, or its duplicate warning, would otherwise end up about another order.

### 7. Sold out without a PIN

`PUT /api/menu/items/{id}/sold-out` with `{ soldOut }` calls the same rule as the menu's `PATCH` and publishes `menu.changed`. It accepts nothing else, so an open route can't change a price.

- *Alternative:* let `PATCH` through when only `soldOut` is present. Whether a route is protected would then depend on its body, and the test that lists the protected routes couldn't tell.

### 8. Setting

`duplicate_minutes` in the settings table, 15 when it is missing or unreadable, 1 to 60 when written. It has its own section and *Guardar* in *Ajustes*, with the `MinutesField` that is there. It publishes `orders.changed`, because the list that `GET` returns depends on it.

### 9. Where the half-made order lives

`DraftProvider` sits inside the toast provider, above the switch between Administrar and the order view. It holds a stack:

```ts
type Draft = {
  key: string                       // idempotency key
  customerName: string
  service: 'dine_in' | 'takeaway'
  lines: { itemId: number; quantity: number; note: string }[]
  editing?: { order: Order }        // the order as it was when the edit began
}
```

- The top one is in the bar. Undoing or editing puts another on top, and finishing takes it off. An empty new draft isn't kept underneath.
- Lines have no name or price. They come from the live menu, or from `editing.order` for a dish it already had. A price change is then in the bar without any code for it.
- An access change doesn't touch the drafts. That alone makes them survive a lock, the hidden screen and another user, which is what docs/pending-checks.md asked for.
- **The key** is made with the draft and stays for as long as it isn't saved, so a retry has the same one. It uses `crypto.getRandomValues`. `randomUUID` needs a secure context, and that isn't certain in every WebView.
- The logic is a reducer in `src/lib/draft.ts` without React, so most of its tests need no screen.
- *Alternative:* save drafts in the database. That adds a kind of order that isn't one, for a loss that only happens when the app closes.

### 10. Refusals in the UI

| Refusal | What happens |
|---|---|
| `order_duplicate` | The dialog. *Registrar de todos modos* sends the same request with `confirmedDuplicateId` |
| `order_key_used` | The draft becomes an edit of the order in `data`, with what the user has in the bar |
| `order_total_changed`, `order_item_unavailable` | Reload the menu and say what to check. The bar then shows the new price or the line that can't be sold |
| `order_changed`, `order_not_editable` | Reload the orders. The bar then says why it can't be saved, in place of the button that saves, and leaves only *Descartar* |
| `session_required` | The access state drops the current user, so *¿Quién está atendiendo?* appears. The draft stays |
| Can't reach the backend | A text of its own, which says to click the same button again. The key stays, so another click is safe |

`onManageLocked` in `src/lib/api.ts` becomes one listener for both refusals that the access state acts on.

While a request is on its way, the bar is `inert` and doesn't react to changes in the order being edited. The `orders.changed` of one's own save can arrive before the answer, and would otherwise show *changed in another window* for a moment.

**A note that is still open is saved when something else is pressed,** not when its popover closes. Radix closes it with the click, after the button that was clicked did its work. *Vaciar* and *Editar* would then set the order aside without its note, and *Editar* could put it on another order with the same dish. So `NotePopover` listens for `pointerdown` itself, and then leaves the focus where the user clicked.

- *Alternative:* a modal popover, where the first click only closes it. That adds a click to *Registrar*, and it looks as if the button didn't work.
- *Alternative:* writing each letter to the order at once. The line would grow under the popover that hangs from it.

**What can't be saved can still be read.** When an edit is refused, the lines lose their buttons instead of being `inert`, which would also keep them from scrolling.

### 11. Tiles

`src/lib/tiles.ts` has `fitTiles(count, width, height, rootFontSize)`, taken from the demo. It tries 1 to 8 columns and takes the best tile that fits, at least 150 px wide and 108 to 210 px high. Unlike in the demo, the limit of 70% of the width never goes below that minimum, or 18 dishes that fit at 1366×768 would scroll. If none fits, it uses the smallest and the area scrolls. A `ResizeObserver` gives the size.

- **The minimums grow with the root font size,** as in the demo. Otherwise two-line names are cut on a system with larger text.
- **Why not CSS alone:** `auto-fill` picks the columns from a fixed width. It can't use the height, or make tiles larger when there are few.
- jsdom has no layout, so the function is tested with numbers, and the result by eye in the app.

### 12. Typing to search

A `keydown` listener on the window, only while the order view is mounted. It acts on a single printable character other than a space, without Ctrl, Alt or Meta, when the focus isn't in a text field and no dialog or popover is open. Any other control counts, also in the header, which has the focus after switching user, and also *Para llevar*, which is a radio button.

- It moves the focus to the search field and lets the browser insert the character. Accents typed with a dead key then work as in any field.
- **Space is left out** because it presses the tile or button with the focus.
- **After a dish is added from a search,** the search stays, to add the dish again, and the next character starts a new one.
- **After registering with Enter** the name field loses the focus. Otherwise the next dish would be typed into the next customer's name.
- `HiddenScreen` already stops every event in the capture phase, so its first key never gets here.

### 13. Messages above the bar

The Undo bar isn't a toast. `NoticeArea` puts both in one column above the order bar: Undo closest to it, toasts on top. Outside the order view, toasts stay where they are.

- There can be one *Deshacer pedido* and one *Deshacer* of *Vaciar*. A newer one replaces the older of the same kind.
- **Countdown:** a bar that shrinks for 8 seconds. With reduced motion, the seconds in the button.
- It pauses for nothing, because the backend's limit doesn't either.
- **Double clicks:** the browser says which click of a series it is, in `detail`. The buttons of the bar that finish an order ignore the second one, because the first can bring up another order. Elsewhere in the order view, a second click only counts on the button that got the first, so it never reaches the dish behind a dialog or a message that just closed. Tapping a dish twice still adds two.
  - *Alternative:* ignore every click for half a second after something closes. That would also lose taps on dishes, without a word.
- **Screen readers:** the notice is announced once. The countdown isn't.

### 14. Sold out from a tile

- **Mouse:** `contextmenu`. `desktopBehavior.ts` only prevents the WebView's own menu, so the event still arrives. The keyboard's menu key and Shift+F10 send the same event.
- **Touch:** 500 ms without moving more than 10 px. The click that follows is swallowed, so the dish isn't added. Some WebViews also send `contextmenu` for a long press. The dialog is state, not a queue, so it opens once.
- **How to find it:** the empty bar says it, with other words on a touch screen (`any-pointer: coarse`), and each tile has it as its `title`, which is still there once the bar has dishes.
- **A sold-out tile has `aria-disabled`,** not `disabled`: it needs the focus and the right-click to be made available again.

### 15. Layout and look

A grid with the menu and the bar on the left and *Pedidos de hoy* on the right, `clamp(21rem, 25vw, 24rem)` wide. The bar's fields go in one row and wrap by container query, so at 800 by 600 they are stacked. The lines in the bar always have the height of two rows, or of one where there is little space, and more of them scroll. If the bar grew with the order, the tiles would be resized and move away while someone is tapping them. The menu keeps at least one row of tiles.

At 1366 px wide only one line fits per row, so a third dish is always out of view. The row above the lines says how many are, measured after each render and while scrolling (`useOutOfView`). When one of them keeps the order from being saved, that row says which, and the line is scrolled into view.

The search takes the space that the pills leave, down to 8rem. Six categories and the search then fit in one row at 1366 px, which leaves the second one to the dishes.

- **Colours:** tile and bar tokens from `crisp.css` for light and `night.css` for dark, with teal instead of saffron. They go in `:root`, `.dark` and `@theme inline`, and their pairs in `theme.test.ts`.
- **A category's colour** is a strip on the tile, and in dark also a light tint of the tile, through `color-mix` with the existing category tokens. The name of the category is there too, so colour is never the only sign.
- **Motion:** the values already in DESIGN.md. The rule in `index.css` turns all of it off with reduced motion.
- **Times on the cards** come from one 30-second tick for the whole column. The same tick drops the previous day's orders once they are outside the window.

### 16. Files

| | New | Changed |
|---|---|---|
| Backend | `migrations/0005_orders.sql`, `src/orders.rs`, `src/api/orders.rs`, `tests/orders.rs`, `tests/orders_http.rs` | `db/migrations.rs`, `api/mod.rs`, `api/auth.rs`, `api/error.rs`, `api/menu.rs`, `menu.rs`, `settings.rs`, `business_day.rs`, `tests/access_http.rs`, `tests/crash.rs` |
| Frontend | `lib/orders.ts`, `lib/draft.ts`, `lib/tiles.ts`, `components/orders/*` | `App.tsx`, `lib/api.ts`, `lib/access.ts`, `ui/toast.tsx`, `settings/SettingsScreen.tsx`, `strings/es.ts`, `index.css`, `theme.test.ts`, `test/fakeBackend.ts` |

## Risks / Trade-offs

- [A restored backup is older than the last orders, so numbers that were already called that day are given again] → Accepted. Those orders are gone from the database too. The restore confirmation already says that what came after the backup is lost.
- [The laptop's clock is wrong] → Numbers and duplicates follow the clock. An order from the future counts as recent, so the duplicate check doesn't go silent.
- [After 8 seconds an order can't be cancelled until `order-queue`] → It can be edited. The two changes should reach the restaurant together, and docs/pending-checks.md says so.
- [Two people with the same name within 15 minutes cause a warning] → That is what §5.2 asks for. One click registers it anyway, and the window can be shortened.
- [*Para comer aquí* is preselected, so *Para llevar* can be forgotten] → The choice is next to *Registrar*, the card shows it, and it can be edited while *Nuevo*.
- [Typing to search catches a key meant for something else] → It only fills the search field, and Esc clears it.
- [A press and hold behaves differently in WebView2 and WebKitGTK] → The dialog opens from either event. The touch check on Windows goes to docs/pending-checks.md.
- [Every version of the lines is kept] → A few rows per edit. A year of orders is a few megabytes at most.

## Migration Plan

- Schema 4 becomes 5 at first start, in one transaction, adding three empty tables.
- The backend and the UI ship together, so no other client is affected.
- Rollback: an older app refuses the database (`database_too_new`). Reinstall the newer version, or restore a backup taken before the upgrade, which loses the orders made since. The app takes no backup by itself before a migration.
