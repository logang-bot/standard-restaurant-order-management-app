# Tasks

## 1. Backups of an empty database (`backups`)

- [ ] 1.1 Skip the deletion of old backups after writing a copy with `source_empty`, in `take_backup` and in `restore::prepare` (design decision 6), and give data to the existing tests that expect deletions on an empty database; verify with Rust tests: backups of 90 days all still there after a restore onto an empty database, after a backup on demand and after the one at close, and old ones still deleted once there is data
- [ ] 1.2 Leave empty copies out of the latest backup of each day in `retention.rs`; verify with Rust unit tests: a copy with data at 12:10 kept next to an empty one at 22:05 five days ago, the empty one deleted, and empty copies from the last 48 hours kept
- [ ] 1.3 Make `keepDays` optional in `PUT /api/backups/settings` and keep the restored days when this laptop never set them (decision 5); verify with Rust tests: absent leaves 30 and later 60 unchanged, `null` still refused, a restore gives 90 with the days never set and 60 with 60 set, and a backup without the setting gives 30
- [ ] 1.4 Update the *Backups* section of `README.md` with what happens to old copies on a new laptop; verify that it agrees with the tests above

## 2. Restaurant name in the backend (`restaurant-settings`)

- [ ] 2.1 Add the name functions and limits to `backend/src/settings.rs`; verify with Rust tests: 0, 1, 60 and 61 characters with accents, only spaces, trimmed ends, the previous name kept after a refusal, and a database with only a name still recorded as empty
- [ ] 2.2 Add `GET` and `PUT /api/restaurant` with `restaurant.changed` (decision 2), and the write to the `MANAGEMENT` list of `backend/tests/access_http.rs`; verify with Rust HTTP tests: no name at first, `hasData` false with a name and a folder and true with a category or an employee, `bad_request` for a wrong name or an unknown field, `manage_locked` without access, one event after a saved change and none after a refusal, and the name of the backup back after a restore

## 3. Test helpers with a manager

- [ ] 3.1 Make `FakeBackend` start with one manager and answer `/api/restaurant`, and make `renderApp` and `openManage` sign in and type the PIN (decision 10), without changing any screen; verify that the whole frontend suite passes

## 4. Shared pieces (`backups`, `restaurant-settings`)

- [ ] 4.1 Move `FolderField` and `BackupRow` to their own files without changing them; verify that the existing backup tests pass
- [ ] 4.2 Add the version of `RestoreDialog` for no data, with its texts in `es.ts`; verify with React Testing Library tests that each version has the statements of its requirement and not those of the other
- [ ] 4.3 Implement `useRestaurant()`; verify with Vitest tests: reload on `restaurant.changed` and on reconnecting, an old answer dropped, and a failed first load reported and retried

## 5. Setup screens (`first-time-setup`)

- [ ] 5.1 Implement `SetupScreen` with its step logic and show it from `Shell` while there is no manager, with the reduced header (decision 1); verify with React Testing Library tests: each combination of data, name and folder starts at the right step, *Atrás* from each step, not shown with a manager and no name, shown instead of the question with an active receptionist, no *Administrar*, backup warning or restored-data notice, the connection warning visible, and a failed load with *Reintentar*
- [ ] 5.2 Implement the first choice and the name step (decision 3); verify with React Testing Library tests: *Empezar de cero*, empty name at its field, name saved with manager access, one request on double click, a failed save keeping what was typed, and the focus on the first field of each new step
- [ ] 5.3 Implement restoring (decision 4); verify with React Testing Library tests: folder saved without `keepDays`, newest copy with data suggested past an empty and an unreadable one, *Elegir otra copia*, nothing to restore, `backup_folder_invalid`, `backup_invalid` and `backup_too_new` shown with another choice possible, cancelling, and *Restaurando…* after confirming
- [ ] 5.4 Implement the folder step; verify with React Testing Library tests: chosen, left for later, refused, the picker cancelled, and the notice for a folder with older data with both ways to continue
- [ ] 5.5 Implement the manager step and the end of the setup (decisions 3 and 7); verify with React Testing Library tests: missing name, PIN and differing PINs at their fields, one request on double click, the code shown and Administrar behind it on *Productos* without a PIN, one backup requested with a folder and none without, a failed backup not stopping anything, *Volver a pedidos* asking who is working, and the text for data without an active manager
- [ ] 5.6 Remove the unprotected notice, the first-manager branch of `EmployeeForm` and their texts; replace their tests with those of 5.5 and the one for the restored-data notice without a manager; verify with a search that no text in `es.ts` is left unused by this, and that lint and tests pass

## 6. Name in Ajustes (`restaurant-settings`)

- [ ] 6.1 Add the name with its own *Guardar* to `SettingsScreen`; verify with React Testing Library tests: change saved and confirmed, empty at first with older data, empty name refused at its field, unsaved PIN settings untouched, a change from another window shown, and not over something half-typed

## 7. Documents

- [ ] 7.1 Update `docs/design.md`: §5.1 as built, with its date and both departures of the proposal, §4 **Settings** and §11; verify that nothing there still says setup depends on the name
- [ ] 7.2 Update steps 4 to 6 of `docs/lost-pin.md` for the setup; verify by following the whole repair with test data on Linux, which also closes that check in `docs/pending-checks.md`
- [ ] 7.3 Update `docs/pending-checks.md`: the setup in "Before you start", the `first-time-setup` entry removed from "For later changes", the restaurant name removed from the rest of *Ajustes*, and new checks for Windows: a clean start, and restoring from a USB stick on a PC without data; verify that each step matches the texts on screen

## 8. Integration check

- [ ] 8.1 Run the app on Linux in an empty data folder and verify by hand, with screenshots in light and dark at 1366×768 and 800×600: the four steps, closing and reopening after each one, and *Atrás*
- [ ] 8.2 Restore on Linux into an empty data folder from a folder with 90 days of backups made with 90 days to keep; verify that no file is deleted, that the days are still 90 and the name is the restored one, and that a backup from before employees continues in the setup and shows the notice at the end
- [ ] 8.3 Run `npm test`, `npm run lint` and `openspec validate first-time-setup --strict`; verify that all pass

## Workflow follow-up

- `talonarios`: print the restaurant's name on the ticket. Data from before this change can have none, so the ticket has to allow for it.
- Importing the menu from a spreadsheet, if the restaurant wants it, would start from the end of the setup.
