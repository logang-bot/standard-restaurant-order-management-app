# Proposal

## Why

A new installation opens on an empty order view. Nothing asks for the first manager, the backup folder or the restaurant's name, so the restaurant could work for weeks unprotected and without backups. On a replacement laptop, nothing says that the old data can be brought back. This change adds a guided first start.

This change implements docs/design.md:
- §5.1 First-time setup, which was a draft to confirm here.
- §4 **Settings**: the restaurant name.
- §4 **Forgotten PINs**: the recovery code that setup shows once.
- §11 proposal 5, `first-time-setup`.

## What Changes

- **Guided setup** in place of the order view while there is no active manager:
  1. Start fresh, or restore a copy.
  2. The restaurant's name.
  3. The backup folder, which can be left for later.
  4. The first manager and their PIN, followed by the recovery code.
- **Restoring on a new laptop.** Choose the folder with the backups, and setup suggests the newest one that has data.
- **An interrupted setup continues** at the first unfinished step. Each step is saved as it is completed.
- **After setup**, Administrar opens to enter the menu, and a first backup is taken if a folder was chosen.
- **Restaurant name in *Ajustes*,** so it can be corrected later.
- **Copies of an empty database no longer cost older backups.** Today, restoring on a new laptop deletes the backups older than 30 days from the folder, even if the old laptop kept more days, and changes that setting to 30. An empty copy could also replace a real one from the same day.
- **Removed:** the notice *Administrar no está protegido* and its *Crear encargado* button. Setup covers every case where they appeared.

### Departures from docs/design.md

1. **Setup depends only on the manager.** §5.1 also shows it while the restaurant name is missing. Data that has a manager but no name, such as a backup made before this change, would then stop the receptionist until a manager came with their PIN. The manager is created last, so a finished setup always has a name. For older data it is entered in *Ajustes*.
2. **A first backup is taken when setup ends.** §5.1 doesn't mention it. Without it, the header would warn about missing backups right after the folder was chosen.

### Out of scope

- Importing the menu from a spreadsheet (still open, §10.2).
- The rest of *Ajustes*: business day start, duplicate window, queue order, ticket texts. Each arrives with the change that needs it.
- Showing the restaurant's name on tickets (`talonarios`) or anywhere else outside *Ajustes*.
- Merging the data of two laptops. A restore replaces everything, as today.
- Accounting, payments, invoicing, reports, physical ticket printing.

## Capabilities

### New Capabilities

- `first-time-setup`: when the app needs to be set up, the steps to do it, and how it continues after an interruption.
- `restaurant-settings`: what the restaurant tells the app about itself. For now, its name; later changes add the rest of §4 **Settings**.

### Modified Capabilities

- `access-control`: without an active manager, setup is shown instead of an unprotected Administrar.
- `employees`: the first manager's form is in setup.
- `app-shell`: the header has no **Administrar** button during setup.
- `backups`: empty copies delete and displace nothing; a restore can bring back the days to keep; a shorter restore confirmation when there is no data; the header warning and the restored-data notice wait until setup ends.

## Impact

- **Database:** no migration. The name is a key in `settings`, so a database with only a name still counts as empty.
- **API:** new `GET` and `PUT /api/restaurant` and the event `restaurant.changed`. `keepDays` becomes optional in `PUT /api/backups/settings`. No new error codes.
- **Backend:** a small restaurant module, and changes to retention and restore.
- **Frontend:** new setup screens, and a new field in *Ajustes*. No new dependencies.
- **Existing databases:** one with a manager opens as before. One without a manager opens in setup, keeping its data.
- **Tests:** the frontend tests start without a manager today, so their shared helpers need one.
- **Docs:** `docs/design.md`, `docs/lost-pin.md`, `docs/pending-checks.md` and `README.md`.
