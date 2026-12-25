# Tasks

## 1. Business day and text comparison (`business-day`, `menu-catalog`)

- [x] 1.1 Implement `business_day(local, start)` with `DEFAULT_START` 04:00 (design decision 3); verify with Rust unit tests for 03:59, 04:00, 23:59, and 02:00 on 1 January
- [x] 1.2 Add `Clock` and `business_day_check_interval` to `Config`, and the task that publishes `business_day.changed`; verify with a Rust integration test using a set clock and a short interval: crossing 04:00 gives exactly one event with the new day, a jump from 23:00 to 08:00 gives one, and staying in the same day gives none
- [x] 1.3 Add `unicode-normalization` and implement `name_key` in `backend/src/text.rs`; verify with Rust unit tests: *Salteñas* = *SALTENAS*, *Café* = *cafe*, surrounding and repeated spaces ignored, composed and decomposed accents equal, *Flan* ≠ *Flan casero*

## 2. Database (`menu-catalog`)

- [x] 2.1 Add `backend/migrations/0003_menu.sql` (design decision 1) to `MIGRATIONS`; verify with Rust tests that a version-2 database reaches version 3 keeping its settings, that the indexes refuse two active equal names but allow an active and a hidden one, and that a price of 0 is refused
- [x] 2.2 Verify with Rust tests that a backup of a new, fully migrated database records `source_empty` true, and false once it has one category

## 3. Menu rules (`menu-catalog`)

- [x] 3.1 Implement `load`, `create_category` and `update_category` in `backend/src/menu.rs`; verify with Rust tests: created last and visible; empty, spaces-only and 41-character names and an unknown colour refused; name taken on create, rename and show; same name as a hidden category allowed; changing only case or accents allowed; hiding refused with a visible item and allowed with none or only hidden ones
- [x] 3.2 Implement `create_item` and `update_item`; verify with Rust tests: text limits and trimming; prices 0, -1 and 10000000 refused, 1 and 9999999 accepted; unknown category; name taken on create, rename, move and show; same name in another category allowed; a hidden category refuses creating, moving in or showing a visible item but accepts a hidden one; moving goes last and the old category keeps its order; hiding and showing keeps Popular and the place; every refusal leaves the tables unchanged
- [x] 3.3 Implement sold out by business day (design decision 4); verify with Rust tests using set times: marked at 23:00 and still out at 03:59; marked at 01:00 and available at 04:00; marked, database closed and reopened the next day, available; cleared the same day; editing another field on a later day doesn't bring the mark back
- [x] 3.4 Implement `move_category` and `move_item`; verify with Rust tests: to first, middle and last; before itself changes nothing; `beforeId` that is unknown or from another category refused; moving D before C in A, B (hidden), C, D gives A, B, D, C; order survives reopening the database

## 4. HTTP API and events (`menu-catalog`)

- [x] 4.1 Add the five error codes to `ERROR_CODES`, `shared/error-codes.json` and `es.errors`, with their statuses (design decision 6); verify the shared-list tests pass in Rust and in `es.test.ts`
- [x] 4.2 Add the `/api/menu` endpoints; verify with Rust HTTP tests for each endpoint's success, each error code and status, an unknown field, a missing `beforeId`, a request without a token (401), and `DELETE` on an item not being available
- [x] 4.3 Publish `menu.changed` after each committed write; verify with a Rust test over a real WebSocket that one write gives one event and a refused write gives none

## 5. Shared UI pieces (`menu-catalog`)

- [x] 5.1 Add the category, star, switch and toast colours to `src/index.css` in light and dark, extend `src/theme.test.ts` with their text/background pairs and check all eight categories exist in both themes, and move them out of "Still to bring from the demo" in `DESIGN.md`; verify `theme.test.ts` and `rawColors.test.ts` pass
- [x] 5.2 Implement `parseMoney` in `src/lib/money.ts`; verify with Vitest tests for every accepted and refused price in the spec, and that formatting then parsing returns the same centavos
- [x] 5.3 Add `ui/switch.tsx`, `ui/textarea.tsx` and `ui/toast.tsx` (design decision 12); verify with React Testing Library tests: the switch works with Space and reports its state, a confirmation is a `status` that goes away, a failure is an `alert` that stays until closed, and a new message replaces the old one
- [x] 5.4 Implement `src/lib/menu.ts` and `MenuProvider`; verify with Vitest tests: it reloads on `menu.changed`, `business_day.changed` and a reconnect, drops an older answer that arrives late, and reports a failed first load; extend `src/test/fakeBackend.ts` with a menu

## 6. Manage navigation (`app-shell`)

- [x] 6.1 Add the *Productos* and *Categorías* sections to `ManageArea` and `Shell`, keeping visited sections mounted, with separate callbacks for *Administrar* and the backup warning (design decision 9); update the tests in `backups.test.tsx` that expect *Administrar* to open the backups; verify with React Testing Library tests for every scenario of the *Manage area* requirement, including unsaved backup settings surviving a visit to *Productos*, and a hidden section not being reachable by role

## 7. Categorías screen (`menu-catalog`)

- [x] 7.1 Implement `CategoriesScreen` (colour, name, number of items, *Oculta* tag, empty state, load failure with *Reintentar*); verify with React Testing Library tests for each
- [x] 7.2 Implement `CategoryForm` (name, the eight named swatches with an unused one suggested, preview, visibility when editing); verify with React Testing Library tests: create, edit sending only what changed, empty name, `category_name_taken` at the name field with the text kept, `category_has_visible_items` explained, outside click ignored, Esc and *Cancelar* sending nothing, and a double click sending one request

## 8. Productos screen (`menu-catalog`)

- [x] 8.1 Implement `ItemsScreen` (columns, category filter with counts, hidden-items control, *Oculto* tag, the three empty and failed states); verify with React Testing Library tests for each, including counts matching when hidden items are left out
- [x] 8.2 Implement the *Popular* star and the *Disponible* / *Agotado* switch in the list; verify with React Testing Library tests that each click sends one request with only that field, that a failure shows an alert and keeps the old state, and that *Agotado* becomes *Disponible* after `business_day.changed`
- [x] 8.3 Implement `ItemForm` for creating and editing; verify with React Testing Library tests: the filtered category preselected, both errors shown with focus on the first, the price reformatted on leaving the field, only edited details sent, each refusal at its field with everything kept, a `menu.changed` while editing not touching the typed text, one request on double click, and the new item in view when the filter was another category

## 9. Reordering (`menu-catalog`)

- [x] 9.1 Add `@dnd-kit/core` and `@dnd-kit/sortable` and implement one sortable-list component with a named handle and Spanish announcements; verify with React Testing Library tests that Space, arrows and Space report the move once, and Esc reports nothing
- [x] 9.2 Use it for categories and for the items of one category, with the hint in *Todos*; verify with React Testing Library tests: the right `beforeId` for first, middle and last and with hidden items left out, no handles in *Todos*, and a failed request restoring the order with an alert

## 10. Integration check

- [x] 10.1 Run the app on Linux on a new database and enter the demo's six categories and some items; verify by hand, with screenshots in light and dark at 1366×768 and 1920×1080: creating, editing, hiding and showing, dragging with the mouse and moving with the keyboard, sold out, long names not breaking the table, and everything still there after a restart
- [x] 10.2 Update `docs/pending-checks.md`: replace the "add some fake data" step (and its mention in the restore checks) with creating a category, and add the Windows checks for dragging and for the new screens; verify by following the replaced step on Linux
- [x] 10.3 Run `npm test` and `openspec validate menu-catalog --strict`; verify both pass

## Workflow follow-up

- Archive `persistence-and-backups` first, then this change: the *Manage area* requirement modified here comes from it.
- `employees-and-access`: add the manager PIN to `openManage`, before the restaurant uses the app.
- `order-registration`: use `GET /api/menu`, `name_key` and the business day; add marking sold out from a tile, the tile colours and *Deshacer* in the toast.
- Settings: make the business day start configurable, applying from the next business day.
