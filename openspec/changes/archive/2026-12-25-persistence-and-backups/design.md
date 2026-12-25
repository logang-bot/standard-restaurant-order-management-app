# Design

## Context

See proposal.md for the motivation and specs/ for the requirements. Current state that shapes the approach:

- **Database access.** `backend/src/db/mod.rs`: `open_and_migrate(data_dir, MIGRATIONS)` opens `<data_dir>/pedidos.db` in WAL mode with `synchronous=FULL`. All access goes through `Db`, one `rusqlite::Connection` behind a `std::sync::Mutex`, used through `Db::call` on a blocking thread.
- **Startup.** `backend::start(Config)` opens the database, then serves axum on loopback. The `backend` crate has no Tauri dependency, and `backend/src/bin/dev-server.rs` runs it headless for browser development.
- **Host.** `src-tauri/src/main.rs` uses `tauri::Builder::run`, with no exit hook. Capabilities are `core:default` only.
- **Events.** `EventBus::publish(kind, data)` broadcasts to every client. The UI's `EventClient` exposes `onEvent`.
- **Error codes.** API error codes are listed in `backend/src/api/error.rs` (`ERROR_CODES`) and in `shared/error-codes.json`. A Rust test and `src/strings/es.test.ts` keep both lists and the Spanish texts in step.
- **Frontend.** A header and an empty `<main>`, with no router. All text lives in `src/strings/es.ts`, enforced by `react/jsx-no-literals`.
- **Migrations.** There is no settings storage yet. The only migration is `0001_baseline.sql`.

## Goals / Non-Goals

**Goals:**
- A backup is always a whole, valid database file, and no failure in the backup folder (unplugged, full, syncing) ever affects order-taking.
- A restore can't lose the current data and can't leave the app on a mix of the old and restored files, even if it stops halfway.
- After a restore, it is always clear which data is in use, and how to go back.
- The `backend` crate stays Tauri-free and fully testable with `cargo test`. The host only supplies an exit hook and a restart callback.

**Non-Goals:**
- Incremental or deduplicated backups. The database is small: kilobytes now, a few MB after years of orders.
- Merging two databases. A restore always replaces everything (see the spec).
- Checking backups in the background after they are written. Each backup is checked at the moment it is written.
- Any settings UI beyond what the Backups screen needs.

## Decisions

### 1. Settings storage: a key-value `settings` table
Migration `0002_settings.sql` creates `settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`. A small typed accessor in `backend/src/settings.rs` reads and writes known keys with defaults. Timestamps are stored as RFC 3339 in UTC.

| Key | Meaning |
|---|---|
| `backup.folder` | the chosen backup folder |
| `backup.keep_days` | days of backups to keep (default 30, from 2 to 365) |
| `backup.last_success_at`, `backup.last_error_at`, `backup.last_error_code` | backup status |
| `backup_copy.taken_at`, `backup_copy.kind`, `backup_copy.restoring_taken_at`, `backup_copy.source_empty` | the details of one backup, written only into the copy (decision 3) |
| `restore.notice` | the pending restored-data notice, as JSON (decision 9) |

- *Why a key-value table:* §4 lists more than ten settings arriving over several changes (restaurant name, business day start, duplicate window…). Each change adds keys without a migration per setting, and backups carry the settings along.
- *Alternative:* a one-row table with a column per setting. That needs a migration for every new setting, and its rows are harder to carry over during a restore.
- *Alternative:* a JSON file outside the database. It wouldn't be in backups, and §4 says settings live in the database.

### 2. Taking a backup: online backup to a local temporary file, then copy and rename
1. Under the database mutex, `rusqlite::backup::Backup` (rusqlite's `backup` feature) copies the live database into `<data_dir>/backup-tmp/<name>`, with all pages in one step. The lock is held for milliseconds at today's sizes.
2. Outside the lock, in the temporary copy only, write the `backup_copy.*` keys (decision 3), then switch the copy to `PRAGMA journal_mode = DELETE` and check it with `PRAGMA quick_check`. (A copy of a WAL database stays in WAL mode, and even reading one creates `-wal`/`-shm` files next to it, which would litter the backup folder and fail on a read-only one. Startup turns WAL back on after a restore.)
3. Copy it to `<folder>/<name>.partial`, fsync the file, rename it to `<name>`, and fsync the folder where the OS supports it.
4. Delete the temporary file. Any `*.partial` or temporary file left by an earlier crash is removed at the start of the next backup.

- *Why:* writing pages straight onto a USB stick or a sync folder would hold the database lock for as long as the slow drive takes, and would leave a half-written `.db` behind if interrupted. The `.partial` name means sync clients and retention never see an incomplete backup.
- *Alternative:* `VACUUM INTO`. It's simpler, but it rewrites the whole file and §6 names the online backup API. Both would meet the spec.

### 3. Details recorded inside each backup
The temporary copy gets four keys before it is moved to the folder:
- `backup_copy.taken_at`: the moment of the copy;
- `backup_copy.kind`: `regular` or `before_restore`;
- `backup_copy.restoring_taken_at`: for `before_restore` copies, the time of the backup being restored;
- `backup_copy.source_empty`: `true` when the copied database held no restaurant data, meaning no rows in any table except `settings` and the migration bookkeeping.

Listing a backup reads these keys from the file, opened read-only. If the file can't be read, the listing falls back to the time in the name and marks the details as unknown.

These keys also end up in the live database after a restore, because they are part of the restored copy. That's harmless: the next backup writes its own values into its own copy, and startup reads them once to build the notice (decision 9).

- *Why inside the file:* a file name can change (renamed by hand, or by a sync tool), but the file's content can't.
- *Why `source_empty`:* on a new laptop, the *Antes de restaurar* copy taken before the first restore is of an empty database. It mustn't be offered as "the most recent backup" (decision 10).
- *Note:* until `menu-catalog` adds domain tables, every database counts as empty. This is expected, and the rule needs no change later.

### 4. One operation at a time
A `tokio::sync::Mutex<()>` in a new `Backups` service guards backup and restore. Requests use `try_lock`. If the guard is taken, the request fails with `backup_in_progress`, and the scheduler simply skips that check.
- *Why:* the spec says a second request is refused, not queued, so a double click can't make two files.

### 5. File names, listing and retention by days
**Names and listing:**
- Names are built from the local time with `chrono::Local`: `pedidos-%Y-%m-%d_%H%M%S.db`, with a `-N` suffix when the name already exists.
- A file counts as a backup only if its name matches exactly `^pedidos-\d{4}-\d{2}-\d{2}_\d{6}(-\d+)?\.db$`.
- **Development builds** use the prefix `pedidos-dev-` and the matching pattern `^pedidos-dev-\d{4}-…$`. The prefix comes from `Config` (`backup_prefix`), set from `cfg!(debug_assertions)` in the host and in `dev-server`, like the data folder choice.
  - The release pattern can't match a `pedidos-dev-` name, because the release pattern needs a digit right after `pedidos-`. So each build lists, restores and deletes only its own backups, even in a shared folder.
  - Everything else this change writes next to the database (`backup-tmp/`, `pedidos.restore-pending.db`, `pedidos.before-restore.db`, `restore-carryover.json`) is under the data folder. In development that's `.dev-data/` in the project, which git ignores.
- The list is sorted by `backup_copy.taken_at` (or the time in the name when the details can't be read), newest first.

**Retention** is a pure function: `select_to_delete(backups, keep_days, now, just_written) -> Vec<name>`.
1. Keep `just_written`, always.
2. Keep everything taken in the last 48 hours.
3. Keep every `before_restore` copy taken within `keep_days`.
4. For the other copies within `keep_days`, keep the latest copy of each local calendar day.
5. Keep every copy within `keep_days` whose details can't be read, and never let one count as the latest of its day, so a damaged file can't push out a good one.
6. Delete the rest: older copies on the same day, and anything older than `keep_days`.

It runs only after a successful backup. Unit tests cover it with fixed times.

- *Why by days:* with a backup at every close, a fixed count would shrink the history whenever the app is restarted more often (see proposal departure 7). One copy per day plus the last 48 hours is a small "one per day" scheme that a manager can understand as "the last 30 days".
- *Why `keep_days` starts at 2:* the last 48 hours are always kept, so a value of 1 would have no effect.
- *New dependency:* `chrono` with the `clock` feature, which reads the system time zone correctly on Linux and Windows. It will also serve the business-day logic later.

### 6. Scheduler
- `backend::start` spawns a Tokio task. It sleeps 60 s, then checks every hour.
- The check is a pure function, `is_due(last_success, now) -> bool` (true when there's no success yet, or 24 h or more have passed). It is unit-tested with set times, while the task's intervals are set through `Config` for integration tests.
- The same check also works out the warning (decision 8). If the warning value changed since the last check, it publishes `backups.status_changed`, so a backup going stale shows up within the hour without a reload.

### 7. Close backup
- The host switches from `Builder::run` to `Builder::build(...)?.run(|app, event| ...)`.
- On `RunEvent::ExitRequested` it calls `Running::backup_on_exit(Duration::from_secs(15))`, which blocks on the Tauri async runtime with `tokio::time::timeout`.
- If the time runs out, the backup task is dropped. The `.partial` file left behind is cleaned up next time, and the error `backup_failed` is recorded before the time limit ends.
- `dev-server` does the same on Ctrl-C, so both entry points behave alike.
- The close backup is skipped when no folder is set, and once a restore is staged (decision 10), because the database is closed by then.

### 8. Status, warning and notice are worked out in the backend
`GET /api/backups` and the `backups.status_changed` event carry the same object:
```json
{
  "folder": "D:\\Copias",
  "keepDays": 30,
  "lastSuccessAt": "2026-12-25T18:30:05Z",
  "lastError": { "at": "...", "code": "backup_folder_unavailable" },
  "warning": "none",
  "folderReachable": true,
  "restoreNotice": {
    "restoredTakenAt": "2026-12-18T18:30:00Z",
    "newest": { "name": "pedidos-2026-12-25_143000.db", "takenAt": "...", "kind": "before_restore" }
  },
  "backups": [
    { "name": "pedidos-2026-12-25_143005.db", "takenAt": "...", "sizeBytes": 40960, "kind": "regular", "restoringTakenAt": null, "sourceEmpty": false }
  ]
}
```
- `warning` is `no_folder`, `stale` or `none`.
- `lastError` is `null` unless it is newer than the last success.
- `restoreNotice` is `null` unless a notice is pending. Its `newest` is `null` when no backup holds newer data.
- The event leaves out `backups`; the screen reloads the list when it receives the event.
- `warning` uses the backend's clock and the 48-hour rule, so the header and the screen can never disagree.
- *Why in Rust:* the project puts business rules in Rust, and the future kitchen screen and any later roles logic get the same answer.

### 9. Restored-data notice
- **Created at startup.** When startup applies a pending restore (decision 10), after migrations and the carry-over it writes `restore.notice` = `{ "restoredTakenAt": <backup_copy.taken_at of the restored data>, "restoredAt": <now> }`. A later restore replaces it.
- **Stored in the live database, not in a carry-over file.** That way it survives restarts until it is dismissed, as the spec asks.
- **Newest backup computed when read.** Each `GET /api/backups` works out `newest`: the listed backup with the latest `takenAt` that is later than `restoredTakenAt` and not `sourceEmpty`. It isn't stored, because the folder can change after the restore.
- **Dismissed with `POST /api/backups/restore-notice/dismiss`.** This deletes the key, records `restore.notice_dismissed_at` (`employees-and-access` will also record who), and publishes `backups.status_changed`.

### 10. Restore: a staged copy, a restart, and the swap at startup
`POST /api/backups/{name}/restore` takes these steps, holding the operation guard:
1. **Check the name** against the backup pattern, and check that the file is in the current folder (`backup_not_found`).
2. **Check the backup.** Open it read-only and run `PRAGMA integrity_check` (`backup_invalid`). Read `user_version` and compare it with the latest migration (`backup_too_new`).
3. **Freeze.** Take the database mutex and hold it through the next three steps, so no write can land between the safety backup and the restart. Run `PRAGMA wal_checkpoint(TRUNCATE)`, so the live WAL file is empty. If anything fails before the staged database is in place, release the mutex; nothing has changed.
4. **Safety backup.** Take a `before_restore` backup of the current database (decisions 2 and 3), with `restoring_taken_at` set to the chosen backup's time. If it fails, return `restore_failed`.
5. **Stage.** Write `<data_dir>/restore-carryover.json.staged` with the current `backup.*` settings, including the status after the safety backup. Then copy the chosen file to `<data_dir>/pedidos.restore-pending.db.partial`, fsync it, and rename it to `pedidos.restore-pending.db`. That rename is the point of no return: before it, nothing is restored; after it, the next startup restores.
6. **Close.** Close the live connection and mark `Db` as frozen, so later calls fail at once instead of hanging. Closing matters on Windows, where the new process starts before the old one has exited and can't rename a file that is still open.
7. **Restart.** Publish `backups.restoring`, respond `202`, then call the `restart` callback the host passed in `Config`.
   - Tauri host: `AppHandle::request_restart()`.
   - dev server: start a new copy of itself with the same arguments, then exit.
   - tests: a closure that records the call.

At startup, `open_and_migrate` first runs `apply_pending_restore(data_dir)`. If `pedidos.restore-pending.db` doesn't exist, it only deletes a leftover `restore-carryover.json.staged` (a restore that never reached its point of no return). If it does exist (renames are retried for up to 5 s, in case the old process is still closing):
1. Rename `restore-carryover.json.staged`, if present, to `restore-carryover.json`.
2. Delete `pedidos.db-wal` and `pedidos.db-shm`, which are empty after step 3. If the WAL isn't empty, it is checkpointed into `pedidos.db` first.
3. If `pedidos.db` exists, delete any old `pedidos.before-restore.db`, then rename `pedidos.db` to `pedidos.before-restore.db`.
4. Rename `pedidos.restore-pending.db` to `pedidos.db`.

The usual checks and migrations then run. After that:
- `restore-carryover.json`, if present, replaces every `backup.*` key in `settings`, together with `restore.notice` (decision 9), in one transaction;
- the JSON file is then deleted.

Every step can be repeated: a crash between any two steps leaves files from which the next startup finishes the same swap, which is what the spec's crash scenario requires.

- *Why restart instead of swapping in place:* swapping in place would mean closing and reopening the shared connection while handlers and the scheduler hold copies of `Db`. A restart also reloads the UI, the WebSocket and every cache in one go. The spec asks for a restart anyway (§6 "the app restarts on it").
- *Why a JSON side file for the carried-over settings:* a backup from before this change (schema version 1) has no `settings` table until migration 2 runs. Applying the carried-over settings after migrations works for any schema version.
- *Alternative considered:* the UI asks the user to close and reopen the app. That's one more step for a non-technical user, at a stressful moment.

### 11. API endpoints and error codes
| Method and path | Body | Success | Errors |
|---|---|---|---|
| `GET /api/backups` | none | 200, status object (decision 8) | none |
| `PUT /api/backups/settings` | `{ "folder": string, "keepDays": number }` | 200, status | `backup_folder_invalid`, `bad_request` |
| `POST /api/backups` | none | 201, `{ "backup": {...}, "status": {...} }` | `backup_folder_unavailable`, `backup_in_progress`, `backup_failed` |
| `POST /api/backups/{name}/restore` | none | 202 | `backup_not_found`, `backup_invalid`, `backup_too_new`, `backup_in_progress`, `restore_failed` |
| `POST /api/backups/restore-notice/dismiss` | none | 200, status | none (dismissing when no notice is pending also returns 200) |

- The new codes are added to `ERROR_CODES`, to `shared/error-codes.json` and to `es.errors`.
- `PUT` requires both fields; the screen always sends both.
- A folder is accepted only after creating and deleting a `.pedidos-write-test` file in it.
- All error details (paths, OS errors) go to the log, never into the response.

### 12. Folder picker
- Add `tauri-plugin-dialog` (Rust) and `@tauri-apps/plugin-dialog` (frontend), with the `dialog:allow-open` permission in `capabilities/default.json`.
- The Backups screen calls `open({ directory: true })` and sends the chosen path to `PUT /api/backups/settings`. The backend still checks the folder.
- When the app runs in a normal browser (`window.__TAURI_INTERNALS__` absent, which is how `npm run dev` with `dev:backend` runs), the screen shows a text field for the path instead.
- *Why:* a native picker is the only realistic way for a non-technical user to find a USB stick. The UI still only sends a string to the API, so "the UI never touches the database" holds.

### 13. Frontend structure
**Navigation.**
- `App.tsx`'s `Shell` holds a `view` state, `{ name: 'orders' } | { name: 'manage', section: 'backups', selectBackup?: string }`, with no router library.
- Opening Manage always goes through one `openManage(...)` function. `employees-and-access` adds the PIN step in that one place, so the notice's shortcut can't skip it.
- React Router can come in when the order screens need deep links.

**Components:**
- `components/manage/ManageArea.tsx`: the side navigation with one entry, and *Volver a pedidos*.
- `components/backups/BackupsScreen.tsx`, with three parts:
  - The settings block, with read and edit modes. *Cambiar* turns on editing. *Guardar* sends one `PUT`, and if the days went down, a confirmation dialog comes first. *Cancelar* restores the shown values with no request. A *Cambios guardados* message appears after a successful save. The hint about keeping backups off the laptop sits under the folder.
  - Status, plus *Hacer copia ahora*.
  - The list of backups, with the *Antes de restaurar* label and the "when to restore" note above it.
- `components/backups/RestoreDialog.tsx`: the confirmation, built from the selected backup's details (date, replacement, safety copy, restart). It is opened from the list or, with `selectBackup`, already open on arrival. After confirming, a full-screen *Restaurando…* is shown until the restart.
- `components/backups/BackupWarning.tsx` (in the header) and `components/backups/RestoreNotice.tsx` (a banner below the header, on every view).

**Shared code.**
- `lib/backups.ts` holds the API types and a `useBackupStatus` hook. The hook loads `GET /api/backups`, updates on `backups.status_changed`, and reloads on `reloadCount`. One instance is shared through context, so the header, the notice and the screen agree.
- Missing shadcn components (Dialog, Input, Label, Alert) are added with the shadcn CLI. The default styling stays until the theme is applied after the client chooses one (DESIGN.md).
- Times are shown with the existing `lib/dates.ts` helpers, sizes with a small `formatBytes`. Every string goes in `es.backups.*`.

### 14. Installers
`tauri.conf.json`:
- `bundle.targets: ["nsis", "deb", "appimage"]`. On each OS, Tauri builds only the targets for that platform.
- `bundle.windows.webviewInstallMode: { "type": "offlineInstaller" }`.
- NSIS `installMode: "currentUser"`, so installing needs no admin rights and matches the per-user app-data folder.

About the uninstallers:
- Tauri's NSIS uninstaller only deletes the app data if the user ticks "Delete the application data", which is unticked by default. This is checked by hand (tasks).
- Removing the `.deb` never touches home folders, and an AppImage has no uninstaller.

CI changes the build step from `tauri build --no-bundle` to a full `tauri build`, then uploads the installers as workflow artifacts.

*Alternatives:*
- MSI (WiX): it needs admin rights and adds a second Windows format to test. Rejected.
- A second Windows installer with `downloadBootstrapper` (smaller, but needs internet when WebView2 is missing). Rejected: one laptop, installed by the developer, and the offline installer always works.

## Risks / Trade-offs

- **[Cloud-synced folders upload late or clash.]** A provider might upload a file still being written, or keep conflict copies. → `.partial` + rename means only whole files get the final name. Conflict copies have other names and so are ignored by listing and retention.
- **[A newer backup can be lost without trace.]** If the newest backup file is deleted or its drive lost, the app can't know it existed. → The notice and the confirmation always state the date of the data in use. Keeping by days means a month of copies exists, and a cloud folder adds the provider's own history.
- **[A restore blocks other requests.]** They wait while the safety backup is written, then fail once the database is closed. → The UI shows a full-screen *Restaurando…* state from the moment the manager confirms, and the restart reloads everything.
- **[The close backup slows down closing.]** → It's capped at 15 s. With a local temporary file and a small database, it's normally under a second.
- **[`AppHandle::request_restart` behaves differently on Linux and Windows.]** → It's checked by hand on both platforms (tasks). The startup swap doesn't depend on how the restart happens.
- **[Clock changes.]** If the laptop clock is set back, a new backup can look older than existing ones. → Retention never deletes the file just written. A clock moved back is rare, and the next backups go on normally.
- **[Listing opens every backup file.]** Reading the details means opening up to about 80 small files when the screen loads. → They're opened read-only and only to read four keys, which takes milliseconds per file. If it ever becomes slow, the details can be cached by file name and size.
- **[The `before-restore` copy uses disk space.]** It's one extra database file at most. → It's replaced at each restore.

## Migration Plan

- Migration `0002_settings.sql` runs at the first startup after the update. An existing database (schema version 1, no domain data) just gains the `settings` table.
- Rollback: an older app refuses a schema-2 database (`database_too_new`, already specified). To go back, restore the `before-restore` copy, or simply install the newer version again. Since there's no real data before `menu-catalog`, this risk is small.

## Open Questions

- The exact Spanish wording of the warning, the notice, the hints and the confirmation. It's settled in `es.ts` during implementation and reviewed with the client together with the theme.
