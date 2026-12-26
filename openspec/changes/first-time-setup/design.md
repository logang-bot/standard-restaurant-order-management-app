# Design

## Context

See proposal.md for the motivation and specs/ for the requirements. Current state that shapes the approach:

- **Manager access without a manager.** `POST /api/manage` already gives a token without a PIN while there is no active manager (`Access::open_manage`), and that token stays valid after the first one is created. `POST /api/employees` then returns the recovery code, and `RecoveryCodeDialog` shows it from any screen.
- **Screen choice.** `Shell` in `src/App.tsx` picks between the orders, Administrar, the question and the pads from `useAccess()`. `data.hasManager` changes in the same render as the answer to creating the manager.
- **Empty databases.** `holds_no_restaurant_data` (`backend/src/backup/copy.rs`) ignores `settings`. Each backup records the result as `source_empty`, and the list returns it as `sourceEmpty`.
- **Deleting old backups.** Both `take_backup` (`backup/mod.rs`) and `prepare` (`backup/restore.rs`) call `delete_older_than` with the days of the *live* database, 30 by default. `retention.rs` keeps the latest `Regular` backup of each day, empty or not.
- **Settings across a restore.** `replace_backup_settings` deletes every `backup.*` key of the restored database and writes the carried-over ones.
- **Restoring needs a saved folder.** `prepare` only accepts names listed in the configured folder.
- **Frontend tests** start with nobody in `FakeBackend`, which is how they enter Administrar without a PIN.

## Goals / Non-Goals

**Goals:**
- Reuse the existing endpoints and forms, so setup has no rules of its own.
- No record of "setup finished" that could disagree with the data.

**Non-Goals:**
- A general wizard component.
- Fixing how retention treats a clock that jumps forward (open in `docs/pending-checks.md`).

## Decisions

### 1. The step comes from the data
`Shell` returns the setup when `data.hasManager === false`, before working out the question or the pads, so none of them can appear over it. `RecoveryCodeDialog` and `RestoringScreen` are rendered in both cases.

`SetupScreen` starts at the first step that applies:

| Step | Applies when |
|---|---|
| start | `!hasData` and there is no name |
| name | there is no name |
| folder | there is no backup folder |
| manager | always |

After that, a local state follows *Continuar*, *Elegir más tarde* and *Atrás*. The starting step is worked out once, when the data has loaded. Otherwise, saving a step or an event from another window would move the person while they type.
- *Atrás* goes through every step before the current one, except `start` when there is data.
- *Paso N de 3* counts name, folder and manager. It is left out when only the manager is missing.
- When the step changes, the focus goes to its first field, or to its heading if it has none.
- The backup status now also tells `failed` and offers `retry`, as `src/lib/menu.ts` does. Setup needs the folder to choose its step, and a failed first load was silent.
- **Administrar before the employees have loaded.** The backend then opens it without a PIN if there is no manager. `openManage` in `Shell` doesn't enter; it loads the employees again, which leads to the setup.
- *Alternative:* a `setup.finished` setting, rejected in §5.1. It would have to be corrected after each restore and after the repair in `docs/lost-pin.md`.

### 2. Name and "has data" in one small endpoint
`backend/src/api/restaurant.rs`:

| Request | Body | Success |
|---|---|---|
| `GET /api/restaurant` (open) | | `{name: string \| null, hasData: boolean}` |
| `PUT /api/restaurant` (manager access) | `name` | the same |

- The name is stored under `restaurant.name` in `settings`. It has no `backup.` prefix, so it comes back with a restore, and `settings` isn't counted as data.
- `hasData` calls `holds_no_restaurant_data`, made visible to the crate. The screen and the backups then can't disagree about what "empty" means.
- `restaurant.changed` is published with `{}` after a saved change. Windows load the data again, as with `access.changed`.
- The limits live in `backend/src/settings.rs`, next to the others. They count characters, not bytes.
- *Alternative:* adding both to `GET /api/access`. That one is about who can use the app, and is loaded again at every employee change.

### 3. Manager access during setup
Before each save, setup calls `openManage()` if `manage` isn't `open`. It does so from the click, not when the screen appears: React runs effects twice in development, and the second token would replace the first.
- With `hasManager` false there is no 5-minute lock. The idle lock of PIN login can still run after the lost-PIN repair. It only ends the access, and the next save opens it again.
- When the manager is created, `manage` is already `open`, so `Shell` shows Administrar on *Productos* in the same render. Nothing has to navigate there.

### 4. Restoring from setup
Choosing the folder saves it with `PUT /api/backups/settings`, and the answer already lists its backups. The restore itself is the existing endpoint.
- Setup hides backups with `sourceEmpty`. The suggestion is the first remaining one with a `kind`, since the list comes newest first and `kind` is `null` when a file can't be read. Unreadable ones stay in the full list, marked and without a restore button.
- If the person goes back and starts fresh, the folder stays saved. The folder step then shows it, together with the notice that it holds older data.
- *Alternative:* an endpoint that lists and restores from any folder without saving it. It would need its own checks and its own safety copy, for the same result.

### 5. `keepDays` is optional
`PUT /api/backups/settings` without `keepDays` leaves the days as they are, and setup never sends it. The key stays absent until a manager chooses a value in *Copias de seguridad*, which sends both as today.
- An explicit `null` is still `bad_request`, as an existing test requires. The field uses the same "present or absent" reading as `pin` in `api/employees.rs`.
- `replace_backup_settings` keeps the restored `backup.keep_days` when the carried-over values have none. No new file format: the absence is the signal.

### 6. Empty copies
- `take_backup` and `prepare` skip the deletion when the copy just written has `source_empty`. Each already has that copy's `BackupInfo`.
- `select_to_delete` leaves empty copies out when it looks for the latest of a day. They are then deleted after 48 hours by the next backup with data.
- *Alternative:* not writing empty copies at all. The safety copy before a restore is a promise of the `backups` spec, and one exception fewer is easier to trust.

### 7. First backup
When creating the manager succeeds and a folder is set, setup sends `POST /api/backups` without waiting for it. A failure is recorded by the backend as usual and appears in the header warning.
- *Alternative:* the backend does it when the first manager is created. That ties employees to backups for one moment of one screen.

### 8. Shared pieces
- `FolderField` comes out of `BackupSettings.tsx`: the native picker in the desktop app and a text field in a browser.
- `BackupRow` comes out of `BackupsScreen.tsx` to its own file.
- `RestoreDialog` gets a `noData` property that changes its text.
- `useRestaurant()` in `src/lib/restaurant.ts` loads and reloads like `src/lib/access.ts`. It is a hook, not a provider: setup and *Ajustes* are its only users and are never on screen together.
- The manager step uses `useForm`, `TextField`, `PinFields` and `saveEmployee` directly. `EmployeeForm` loses its first-manager branch, and `ManageArea` its `Unprotected` notice.

### 9. Look
One centred column on the app background with the step in a card, using the existing tokens of `DESIGN.md`. The two choices of the first step are large buttons with a line of explanation each. No new colours, icons or animations.

### 10. Tests start with a manager
`FakeBackend` starts with *Marcelo* as the only active employee. `renderApp` chooses him and `openManage` types his PIN with reduced motion, so most tests don't change. Tests about the start, the question and the pad keep calling the parts themselves.

## Risks / Trade-offs

- [Someone starts fresh on a replacement laptop without noticing the restore option] → Both choices have the same size, and the folder step warns when the folder holds older data. After that, restoring from *Copias de seguridad* still works and saves the new data first.
- [They continue anyway, with the old laptop's folder] → Once there is data, old backups in it follow the days to keep, 30 by default. The notice suggests another folder for starting fresh.
- [A restored backup asks for a PIN nobody remembers] → The confirmation says so beforehand. `docs/lost-pin.md` covers the rest.
- [The repair for a lost PIN now blocks the orders until a manager is created] → That guide already asks to do both steps in one go, and it leaves Administrar unprotected for less time.
- [Changing the default of `FakeBackend` touches many tests] → It is done in its own task before any screen changes, with the whole suite passing.

## Migration Plan

- No schema change. A database with a manager opens as before; one without opens in setup and keeps its data.
- Rollback: an older app ignores `restaurant.name` and reads an absent `backup.keep_days` as 30.
