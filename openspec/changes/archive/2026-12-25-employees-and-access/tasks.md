# Tasks

## 1. Database, PINs and codes (`employees`, `access-control`)

- [x] 1.1 Add `backend/migrations/0004_employees.sql` (design decision 1) to `MIGRATIONS`; verify with Rust tests that a version-3 database reaches version 4 keeping its menu and settings, that the table refuses a manager without a PIN hash and two active equal names, that a backup of a new database records `source_empty` true, and false once it has one employee
- [x] 1.2 Add the `argon2` dependency with its development `opt-level`, and the `Pin` and recovery-code types with hashing and checking (decisions 2 and 7); verify with Rust unit tests: *0042* accepted, 3 or 5 digits, letters and non-ASCII digits refused, the same PIN hashed twice gives different hashes, a code accepted in lower case and without dashes, no confusing characters in 1,000 generated codes, and `Debug` never prints a PIN or a code
- [x] 1.3 Add the settings functions for PIN login, the idle lock, the recovery hash and who dismissed the notice; verify with Rust tests for defaults, saving, and minutes 0, 1, 60 and 61

## 2. Employee rules (`employees`)

- [x] 2.1 Implement loading, creating and updating employees in `backend/src/employees.rs`, following `menu.rs`; verify with Rust tests: names empty, only spaces, 40 and 41 characters; name taken on create, rename and reactivate, and allowed next to an inactive one; order with active first; PIN kept when absent, changed, removed for a receptionist and refused for a manager; promotion with and without a PIN in the same save; every refusal leaves the table unchanged
- [x] 2.2 Implement *last manager* and *first manager* rules; verify with Rust tests: the only manager can't be deactivated or demoted, either one of two can, a receptionist is refused while there is no manager, and creating the first manager stores a recovery hash while the second doesn't change it

## 3. Access in the backend (`access-control`)

- [x] 3.1 Implement `Access` with the current user and the manager access (decision 3); verify with Rust tests: sign-in with PIN login off and on, with another employee's PIN, without a PIN, and as an inactive employee; `newPin` accepted once and refused with a PIN already set or PIN login off; manager access with each manager's PIN, a receptionist's, an inactive manager's, and without a PIN when there is no manager; a deactivated current user stops counting
- [x] 3.2 Implement the wrong-try counts with `Config::pin_lockout` (decision 6); verify with Rust tests using a short wait: the fifth answers `pin_locked`, the right PIN is refused during the wait and accepted after it, a right PIN resets the count, employees, pad and recovery code count separately, and ten parallel wrong tries never check more than five
- [x] 3.3 Implement recovery and generating a new code; verify with Rust tests: right code sets the PIN and gives a different code, the used one is refused, a receptionist or an inactive manager leaves the code working, and a generated code replaces the old one

## 4. HTTP API and events (`access-control`, `employees`, `backups`)

- [x] 4.1 Add the ten error codes to `ERROR_CODES`, `shared/error-codes.json` and `es.errors` with their statuses (decision 5); verify the shared-list tests pass in Rust and in `es.test.ts`
- [x] 4.2 Split the router into open and management routes, add the two headers to CORS, and make `backend/tests/common/mod.rs` open manager access; verify with a Rust HTTP test that lists every management route and gets `manage_locked` without access, with access from before closing, and with access from before a restart, and that the existing menu and backup tests pass
- [x] 4.3 Add the `/api/access`, `/api/session`, `/api/manage` and `/api/employees` endpoints; verify with Rust HTTP tests for each success, each error code and status, unknown fields, `pin` absent versus `null`, no hash in any response, and `DELETE` on an employee not being available
- [x] 4.4 Publish `access.changed` after each saved change; verify over a real WebSocket that a saved change gives one event with no names in it, and a refused one gives none
- [x] 4.5 Check who dismisses the restored-data notice and record it; verify with Rust HTTP tests: a manager as current user, a receptionist with and without manager access, no active manager, and the recorded employee
- [x] 4.6 Extend `backend/tests/log_secrets.rs`; verify that at the most detailed level no PIN, recovery code, session token or manager token is in the log, including for malformed bodies

## 5. Access in the UI (`access-control`)

- [x] 5.1 Implement the token holder in `src/lib/api.ts`, and `src/lib/access.ts` with `AccessProvider` (decision 8); extend `src/test/fakeBackend.ts` with employees; verify with Vitest tests: both headers sent, reload on `access.changed` and reconnect, an old answer dropped, a failed first load reported, and `manage_locked` locking Administrar
- [x] 5.2 Add the pad's colours to `src/index.css` in light and dark, with their pairs in `src/theme.test.ts`, and implement `PinPad` (decision 10); verify with React Testing Library tests: on-screen keys, keyboard and Backspace, sent at the fourth digit, wrong PIN clearing and accepting the next digit, `pin_locked` and a connection failure with their own texts, digits ignored while checking, no waiting with reduced motion, and the typed digits never in the page
- [x] 5.3 Implement the question *¿Quién está atendiendo?* and the header's name with its list; verify with React Testing Library tests: asked at every start, not asked without employees, asked after creating the first manager and leaving, one tap with PIN login off, PIN with it on, creating a PIN with equal and different entries, not closable with Esc, a failed load with *Reintentar*, switching, switching from Administrar closing it, a rename shown live, and a deactivated current user
- [x] 5.4 Put the pad in `openManage` and end the access on leaving (`app-shell`); make `src/test/renderApp.tsx` open Administrar for the existing tests; verify with React Testing Library tests for every scenario of *Manage area*, *Administrar needs a manager PIN* and *No PIN until there is a manager*, including the backup warning and *Restaurar la copia más reciente* reaching their target after the PIN, and *Administrar* from the question

## 6. Locking (`access-control`)

- [x] 6.1 Implement `src/lib/idle.ts` (decision 11); verify with Vitest tests with a set clock: each kind of use restarts the time, moving the mouse doesn't, and a jump of the clock locks before the first event counts
- [x] 6.2 Lock Administrar after 5 minutes; verify with React Testing Library tests: an open form with typed text is intact after the PIN and saves, *Cancelar* goes to the orders, no lock without a manager, and locked on screen also when the backend can't be reached
- [x] 6.3 Implement the idle lock of PIN login; verify with React Testing Library tests: nobody is the current user afterwards, the same person finds Administrar as it was after the manager PIN, someone else gets the order view, and nothing happens with PIN login off

## 7. Empleados and Ajustes (`employees`, `access-control`)

- [x] 7.1 Move the shared form parts from `components/menu/MenuForm.tsx` to `components/ui/form.tsx` without changing them; verify the category and item tests pass
- [x] 7.2 Implement `EmployeesScreen` and `EmployeeForm`, and the notice for the first manager in every section; verify with React Testing Library tests: list order and tags, failed load, first employee fixed as *Encargado*, PINs that differ, each refusal at its field with everything kept, only edited details sent, removing a receptionist's PIN, deactivating and reactivating, one request on double click, and the notice going away
- [x] 7.3 Implement the screen that shows a recovery code, and *Olvidé mi PIN*; verify with React Testing Library tests: shown after the first manager only, closed only with *Ya lo anoté*, wrong code at its field, new PINs that differ, and Administrar open with the new code shown after a recovery
- [x] 7.4 Implement `SettingsScreen`; verify with React Testing Library tests: nothing saved without *Guardar*, minutes 0, 61 and *abc* refused, the idle lock unavailable while PIN login is off, unsaved input kept while switching sections, and generating a code after confirming and not after cancelling

## 8. Backup messages (`backups`)

- [x] 8.1 Show the restored-data notice only to managers and add the PIN line to the restore confirmation; verify with React Testing Library tests: hidden for a receptionist, shown for a manager, with Administrar open and without any manager, the backup warning shown to a receptionist, and the confirmation's new text
- [x] 8.2 Verify with a Rust test that restoring a backup brings back its employees, PINs, PIN settings and recovery code, and keeps the backup settings

## 9. Documents

- [x] 9.1 Update `docs/design.md` §3, §4, §5.5, §6 and §11 with the four departures in the proposal; verify that each one is stated there with its date
- [x] 9.2 Update `docs/pending-checks.md`: create the first manager in "Before you start", the PIN in the steps that open Administrar, and a section for the pad, the 5-minute lock and waking from sleep on Windows; verify by following the changed steps on Linux

## 10. Integration check

- [x] 10.1 Run the app on Linux on a copy of a version-3 database with a menu, and verify by hand, with screenshots in light and dark at 1366×768 and 1920×1080: creating the first manager, the question at start, switching, PIN login, a wrong and a right PIN, both locks with a half-typed form, waking from sleep, recovery, and restoring a backup with other PINs
- [x] 10.2 Run `npm test`, `npm run lint` and `openspec validate employees-and-access --strict`; verify all pass

## Workflow follow-up

- `first-time-setup`: create the first manager with the same form and recovery-code screen.
- `order-registration`: record the current user from `X-Session` on each order, and add an endpoint that marks an item sold out without manager access, because `PATCH /api/menu/items/{id}` now needs it. The order draft has to stay mounted under the question, so an idle lock keeps it.
- *Ajustes*: the remaining settings of docs/design.md §4 arrive with the changes that need them.
