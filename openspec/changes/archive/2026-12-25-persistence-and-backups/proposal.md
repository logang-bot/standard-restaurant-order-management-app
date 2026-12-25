# Proposal

## Why

"No order data is ever lost" is one of the design's success criteria (docs/design.md §1). `app-foundation` already protects against crashes and power cuts (SQLite in WAL mode, transactional migrations, the database kept in the app-data folder). Nothing yet protects against the risks the laptop itself brings: a dead disk, a stolen laptop, a bad edit, or an uninstall. This change adds automatic backups to a folder the manager chooses, a way to restore one, a visible warning when backups aren't happening, and a checked installer that keeps the data when the app is uninstalled. It comes before `menu-catalog` so backups are already running when the restaurant enters its first real data.

This change implements docs/design.md:
- §6 Data safety: the "Accidental uninstall", "Laptop disk dies or laptop is stolen" and "Bad edit or corruption" rows, and the whole **Backups** list.
- §4 Settings: the backup folder and the number of backups to keep.
- §5.5 Manage area: the **Backups** entry (the rest of Manage comes in later changes).
- §11 proposal 1, `persistence-and-backups`.

## What Changes

- **Backup settings.**
  - A manager picks a folder (a USB stick, a second drive, or a cloud-synced folder) with the system folder picker, and sets how many days of backups to keep. The backend checks that the folder exists and is writable before saving it.
  - Both are shown read-only and changed with *Cambiar*, then *Guardar* or *Cancelar*, with a *Cambios guardados* message. Lowering the days to keep asks for confirmation first.
  - A hint next to the folder says to keep backups off the laptop.
- **Automatic backups**, taken with SQLite's online backup, so they are safe while the app is in use:
  - when the app closes;
  - once a day while it runs. The check also runs shortly after startup, so a day skipped by a power cut is caught up.
- **"Hacer copia ahora"** on the Backups screen.
- **Backup files** named with their date and time (`pedidos-2026-12-25_143005.db`). Each file is written under a temporary name and renamed only when complete, so a USB stick pulled out or a sync client never ends up with a half-written backup. Each backup also records inside the file when it was taken and what kind it is, so renaming a file can't change its date.
- **Keeping backups by days.** Every backup from the last 2 days is kept, then the latest one of each day going back 30 days (configurable). Older ones are deleted, but only files the app itself created. However often the app is closed, a month of history is always kept.
- **Restore.** A restore replaces all current data with the backup's data; it never merges them.
  1. The manager chooses one of the kept backups. A confirmation names its date and time, says the current data will be replaced, and explains that it is saved first.
  2. The backup is checked first: it must be readable, pass SQLite's integrity check, and not come from a newer app version.
  3. The current data is backed up first, as an *Antes de restaurar* backup. This is the undo: it is labelled in the list and kept for the whole retention period.
  4. The app restarts on the restored data.
  - The restore keeps the current backup settings and backup status, so restoring an old copy never sends backups to an old folder.
  - A crash mid-restore finishes the restore at the next launch.
  - A note next to the restore action says restoring is for lost data or a lost laptop, and that orders are corrected from the order screen.
- **Restored-data notice.** After a restore, every screen shows which backup the data came from, and whether the folder holds a backup with newer data. It stays until a manager clicks *Seguir con estos datos*.
  - It offers *Ver copias de seguridad*, and *Restaurar la copia más reciente* when a newer backup exists. That button opens the usual restore confirmation through the normal Manage entry.
  - It never blocks order entry.
- **Backup status and warning.**
  - The Backups screen shows the last successful backup, the last error, and the list of kept backups.
  - The header shows a visible warning when no backup folder is set, or the last successful backup is more than 2 days old.
  - Both update live through a new `backups.status_changed` event.
- **A minimal Manage area.** An **Administrar** button in the header opens a separate area with its own navigation and *Volver a pedidos*. For now it contains only **Copias de seguridad**; later changes add the other sections.
- **Installers.**
  - Windows: an NSIS installer that includes the WebView2 runtime installer, so installing doesn't need internet.
  - Linux: a `.deb` package and an AppImage.
  - CI builds them, and they are checked by hand: uninstalling with the default options keeps the app-data folder, and reinstalling opens the same data.

### Departures from docs/design.md

1. **Manage opens without a PIN, for now.** §3 and §5.5 put Manage behind a manager PIN. Employees and PINs arrive in `employees-and-access`, which will add the PIN gate to the Administrar button. Until then Administrar opens directly. This is acceptable only because no real restaurant data exists before that change.
2. **The backup warning and the restored-data notice are shown to everyone, for now.** §6 says the warning is shown "to managers". There are no roles yet, so both are shown to whoever uses the app. `employees-and-access` limits them to managers.
3. **The retention setting is on the Backups screen.** §5.5 lists "number of backups to keep" under Settings, which doesn't exist yet. The setting (in days, see departure 7) sits on the Backups screen next to the folder. A later change may move it to Ajustes.
4. **Installers are built in this change.** `app-foundation` left installers to "a later change". The §6 uninstall check can't be done without a real installer, so packaging moves here.
5. **"Once a day" means 24 hours after the last successful backup**, not a fixed time of day. A backup taken at close also counts. This way a laptop that is only switched on during service still gets one backup a day.
6. **Old backup files are deleted.** "Nothing is ever hard-deleted" applies to the restaurant's data. Deleting old backup files is how §6's "the last 30 are kept" works, and it only touches files the app created in the backup folder.
7. **Backups are kept by days, not by count.** §6 says "the last 30 are kept". Every close takes a backup, so a fixed count would cover only about six days if the app is closed five times a day. Keeping every backup from the last 2 days, then one per day up to 30 days (the configurable setting is in days), always keeps a month of history.
8. **Two additions to restore that §6 doesn't mention:**
   - the restored-data notice;
   - the details recorded inside each backup: when it was taken, its kind, and whether it holds an empty database.
   
   They make clear which data is in use after a restore, and how to go back.

### Out of scope

- First-time setup asking for the restaurant name and backup folder (`first-time-setup`).
- The manager PIN gate on Administrar, and showing the warning only to managers (`employees-and-access`).
- The Settings (Ajustes) screen.
- Restoring from a file outside the configured backup folder. To restore onto a new laptop, the manager points the backup folder at the drive with the backups, which lists them.
- Encrypted backups, cloud-provider APIs (cloud sync works through the provider's own synced folder), and backing up item photos (no photos exist yet).
- Auto-update, code signing, and the macOS build.
- Accounting, payments, invoicing, reports, physical ticket printing.

## Capabilities

### New Capabilities

- `backups`: everything about backup copies of the database: the backup folder and days to keep, automatic and on-demand backups, file naming, the details recorded inside each backup, retention by days, restore and its undo, the backup status, the backup warning in the header, and the restored-data notice.

### Modified Capabilities

- `local-database`: adds two requirements. A restore staged before a restart is applied at the next startup, before migrations run. The app data survives uninstalling and reinstalling the app.
- `app-shell`: adds the Manage area (the **Administrar** button in the header, the area's own navigation, *Volver a pedidos*).

## Impact

- **Backend (`backend/`):**
  - a new `backup` module (engine, scheduler, restore);
  - migration `0002` adding a key-value `settings` table, which later changes reuse;
  - new `/api/backups` endpoints, a new `backups.status_changed` event, and new error codes in `shared/error-codes.json`;
  - `open_and_migrate` applies a pending restore first.
- **New dependencies:**
  - Rust: rusqlite's `backup` feature, `chrono` (local time for file names), `tauri-plugin-dialog`;
  - frontend: `@tauri-apps/plugin-dialog`.
- **Tauri host (`src-tauri/`):**
  - an exit hook that takes the close backup, with a time limit;
  - a restart callback for restore;
  - the dialog permission in `capabilities/default.json`;
  - the bundle targets `nsis`, `deb` and `appimage`.
- **Frontend (`src/`):**
  - switching between the order view and the Manage area;
  - a Backups screen;
  - the header warning;
  - new strings in `src/strings/es.ts`.
- **CI:** builds the installers on both runners and uploads them as artifacts.
- **User data:** backup files are written to the folder the manager chooses. A restore keeps the replaced database next to the live one as `pedidos.before-restore.db`.
