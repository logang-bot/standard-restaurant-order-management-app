# Proposal

## Why

The app has backups and its final look, but nothing about the restaurant itself: no categories and no items. Orders can't be registered until there is a menu to pick from. This change adds the menu and the screens a manager uses to keep it up to date.

This change implements docs/design.md:
- §4 **Category**, **Menu item** and **Catalog rules (decided 2026-12-25)**.
- §4 **The business day**, only as far as "sold out today" needs it.
- §5.5 Manage area: the **Items**, **Categories** and **Reordering** entries.
- §7: business rules in Rust, and a live event when the menu changes.
- §11 proposal 3, `menu-catalog`.

## What Changes

- **Categories.** A manager can create, rename, recolour, reorder, hide and show them. The colour is one of eight.
- **Items.** A manager can create, edit, move to another category, reorder, hide and show them. Each has a name, category and price, and optionally a description and a short name.
- **One-tap switches in the item list** for *Popular* and for *Disponible* / *Agotado*.
- **Sold out ends by itself** when the next business day starts, even if the laptop was off, asleep or left open overnight.
- **Rules, checked by the backend:**
  - No two visible categories share a name, and no two visible items of a category do. Case, accents and extra spaces are ignored.
  - A category with visible items can't be hidden, and an item can't be visible in a hidden category.
  - Nothing can be deleted, only hidden.
- **Reordering** by dragging a handle or with the keyboard, saved on drop.
- **The Manage area** gains *Productos* and *Categorías*, and *Administrar* now opens on *Productos*. The backup warning and the restored-data notice still open *Copias de seguridad*.
- **Live updates.** Every open window shows a menu change without reloading.
- **The business day** becomes something the backend knows: it starts at 04:00.

### Departures from docs/design.md

1. **A category's colour is stored by name** (for example `orange`), not as a colour value. Light and dark can then each use a suitable shade, and the list in `DESIGN.md` stays the only one.
2. **Categories have no icon yet.** §4 lists it as optional, and the approved look doesn't use one. It can be added later without affecting existing data.
3. **Manage still opens without a PIN.** `persistence-and-backups` accepted this because no real data existed. From this change on, anyone at the laptop can edit the menu until `employees-and-access` adds the PIN, so that change should land before the restaurant starts using the app.

### Out of scope

- The order screen, its tiles and pills, type-to-find, and marking an item sold out from its tile (`order-registration`).
- The manager PIN (`employees-and-access`).
- Changing when the business day starts. The Settings screen that does it comes later; until then it is 04:00.
- Photos (deferred in §4).
- Modifiers, allergens and importing the menu from a spreadsheet (still open, §10.2).
- Accounting, payments, invoicing, reports, physical ticket printing.

## Capabilities

### New Capabilities

- `menu-catalog`: the restaurant's categories and items, the rules that keep them consistent, and the screens to manage them.
- `business-day`: which day "today" is for the restaurant, and how open windows learn that a new one started. Order numbers and order search will use it too.

### Modified Capabilities

- `app-shell`: the **Manage area** requirement gains the two new sections, a new first section, and keeps unsaved input when switching sections. That requirement is still in the unarchived change `persistence-and-backups`, which must be archived before this one.

## Impact

- **Database:** a new migration (schema version 3) with two tables and no rows. An older app refuses the upgraded database, as already specified.
- **Backups:** a database with a category or an item no longer counts as empty. The rule itself doesn't change.
- **API:** new endpoints under `/api/menu`, five error codes, and the events `menu.changed` and `business_day.changed`.
- **Backend:** new menu and business-day modules. New dependency: `unicode-normalization`.
- **Frontend:** two new screens with their forms, section navigation in Manage, price input, and switch, text area and toast components. New dependency: `@dnd-kit`.
- **Docs:** `DESIGN.md` (category and toast colours) and `docs/pending-checks.md`.
