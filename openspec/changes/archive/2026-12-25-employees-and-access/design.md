# Design

## Context

See proposal.md for the motivation and specs/ for the requirements. Current state that shapes the approach:

- **API access.** Every request carries the per-launch app token, checked by `require_origin_and_token` (`backend/src/api/auth.rs`). Nothing distinguishes users. All routes are in one `Router` in `backend/src/api/mod.rs`. CORS allows only the `Authorization` and `Content-Type` headers.
- **Rules.** `backend/src/menu.rs` is the pattern: plain functions on a connection, a `write` wrapper with one transaction, one error type mapped in `backend/src/api/error.rs`. `Db::call` runs them on a blocking thread behind one mutex.
- **Names.** `name_key` (`backend/src/text.rs`) already compares names without case, accents or extra spaces.
- **Empty databases.** `holds_no_restaurant_data` (`backend/src/backup/copy.rs`) ignores only the `settings` table.
- **Restore.** Only `backup.*` settings survive a restore. Everything else comes from the backup.
- **UI.** `openManage` in `src/App.tsx` is the only way into Manage. `ManageArea` keeps visited sections mounted. Forms are Radix dialogs rendered outside the page tree, so hiding `ManageArea` doesn't hide an open form.
- **Forms.** `FormDialog`, `useMenuForm` and `TextField` are in `src/components/menu/MenuForm.tsx`, with nothing in them specific to the menu except the name.

## Goals / Non-Goals

**Goals:**
- A management endpoint added later is protected by where it is registered, not by remembering a check.
- `order-registration` can ask one question, "who is the current user of this request?", and trust the answer.
- Locking never loses typed input.

**Non-Goals:**
- Stopping someone who has the laptop's files. They can read the database or a backup directly.
- Several people signed in at once. A new sign-in or a new manager access replaces the previous one.
- Remembering who is signed in across restarts.

## Decisions

### 1. Data
`0004_employees.sql` creates `employees`: `id INTEGER PRIMARY KEY`, `name`, `name_key` TEXT NOT NULL, `role` TEXT NOT NULL CHECK in (`receptionist`, `manager`), `pin_hash` TEXT or NULL, `active` INTEGER NOT NULL DEFAULT 1, plus:
- a unique partial index on `name_key` WHERE `active = 1`;
- `CHECK (role <> 'manager' OR pin_hash IS NOT NULL)`.

The migration inserts nothing, so a new database still counts as empty. As in the menu, Rust gives the error code and the constraint is the safety net.

New `settings` keys: `access.require_pin`, `access.idle_lock_minutes` (absent means off), `access.recovery_code_hash`, and `restore.notice_dismissed_by`. A recovery code never exists without a manager, so keeping its hash in `settings` can't make a database with data look empty.

### 2. Hashing
Argon2id with the `argon2` crate's defaults, stored as a PHC string with its own salt.
- Hashing and checking run on a blocking thread **outside** `Db::call`, so the database isn't locked meanwhile. A handler reads the hash, checks it, then acts.
- The Administrar pad doesn't ask who the manager is, so it checks the PIN against each active manager. With a handful of managers that is still quick.
- `[profile.dev.package.argon2]` and `blake2` get `opt-level = 3`; without it, every PIN is noticeably slow in development and in tests.
- A `Pin` type wraps the 4 digits. It refuses anything else when it is parsed, and its `Debug` prints `***`. The recovery code gets the same treatment.

*Alternative:* asking which manager before the PIN. One more tap every time, and the approved demo doesn't do it.

### 3. Access lives in memory
`backend/src/access.rs` has `Access`, a cloneable handle in `AppState` holding:
- the current user: a random token and an employee ID;
- the manager access: a random token and the ID of the manager whose PIN matched (none when there was no manager);
- the counts of wrong tries.

Tokens come from `generate_token`. A restart clears everything, which gives "ask at every start" and "access from before a restart is refused" for free.
- The role and the active flag are read from the database on each use, never cached, so deactivating or demoting someone takes effect at once.
- *Alternative:* one token with a "manager" flag. Administrar and the current user start and end at different moments, so they would have to be separated anyway.
- *Alternative:* the UI just says who the user is in each request. Then PIN login would only be a screen.

### 4. Protected by route group
Requests send the tokens as `X-Session` and `X-Manage`, both added to the CORS layer. The router is built from two groups: open routes, and management routes with a `require_manage` layer that answers `manage_locked`. The layer runs before the body is read.

| Open | Needs manager access |
|---|---|
| all `GET`s, `/api/events` | every write under `/api/menu` |
| `POST`/`DELETE /api/session` | `POST /api/backups`, `PUT /api/backups/settings`, `POST /api/backups/{name}/restore` |
| `POST`/`DELETE /api/manage`, `POST /api/manage/recover` | `POST /api/employees`, `PATCH /api/employees/{id}` |
| `POST /api/backups/restore-notice/dismiss` (own check) | `PUT /api/access/settings`, `POST /api/access/recovery-code` |

`/api/backups` has an open `GET` and a protected `POST`; axum merges both methods of one path and keeps the layer on its own method.

### 5. API

| Request | Body | Success |
|---|---|---|
| `GET /api/access` | | `{employees: [{id, name, role, active, hasPin}], hasManager, requirePin, idleLockMinutes}` |
| `POST /api/session` | `employeeId`, optional `pin` or `newPin` | `{token, employeeId}` |
| `DELETE /api/session` | | 204, also when there is none |
| `POST /api/manage` | optional `pin` | `{token}` |
| `DELETE /api/manage` | | 204, also when there is none |
| `POST /api/manage/recover` | `code`, `employeeId`, `newPin` | `{token, recoveryCode}` |
| `POST /api/employees` | `name`, `role`, optional `pin` | 201, `{id, access, recoveryCode?}` |
| `PATCH /api/employees/{id}` | any of `name`, `role`, `active`, `pin` (`null` removes it) | `{id, access}` |
| `PUT /api/access/settings` | `requirePin`, `idleLockMinutes` | the access data |
| `POST /api/access/recovery-code` | | `{recoveryCode}` |

- `DELETE` only ends the access whose token the request carries.
- `PATCH` judges the result as a whole, like the menu. An absent `pin` and a `null` one are different.
- `newPin` in `POST /api/session` works only while PIN login is on and the employee has no PIN; otherwise `bad_request`.
- With no active manager, `POST /api/manage` needs no PIN. The token it gives stays valid after the first manager is created, so the work continues.
- Creating a manager while none is active generates the recovery code in the same transaction.
- `access.changed` is published with `{}` after a saved change to the employees, a PIN or the PIN settings.
- An inactive employee in `POST /api/session` gives `employee_not_found`. So does a receptionist or an inactive manager in `recover`.

| Code | Status |
|---|---|
| `manage_locked`, `pin_required`, `pin_wrong`, `recovery_code_wrong` | 403 |
| `pin_locked` | 429 |
| `employee_not_found` | 404 |
| `employee_name_taken`, `last_manager`, `first_manager_needed`, `manager_needs_pin` | 409 |

`pin_required` covers a missing PIN, both for an employee and for Administrar. The UI knows from `hasPin` whether to ask for one or to create one.

### 6. Wrong tries
A map from what is being opened (an employee ID, the Administrar pad, the recovery code) to a count and the moment it unlocks. The fifth wrong try already answers `pin_locked`. The wait uses a monotonic clock, so changing the laptop's time doesn't shorten it. `Config::pin_lockout` holds the 30 seconds, so tests can shorten it.
- One async lock is held during a whole check. Without it, parallel requests could try more than five PINs before the first is counted.
- It isn't stored. Restarting the app clears it, but a restart takes about as long as the wait.

### 7. Recovery code
12 random characters in groups of four, for example `K7QF-9XHM-2RTW`, from an alphabet without 0, O, 1, I, L, U and V. That is close to 60 bits. Input is compared in upper case and without dashes or spaces.
- In `recover`, the code is checked first and the employee second, and both the PIN and the new code are written in one transaction. A refused employee leaves the code as it was.

### 8. Access state in the UI
`src/lib/access.ts` and `AccessProvider` follow `src/lib/menu.ts` for the data: load, reload on `access.changed` and `reloadCount`, drop old answers, and keep a failed first load as a state. The provider also owns:
- `userId`: the current user, or none. Name and role are looked up in the data, so a rename shows at once. If that employee is no longer active, there is no current user.
- `manage`: `closed`, `open` or `locked`.

`createApi` gets a small mutable holder with both tokens, and reads it on each request. The `api` object stays the same when a token changes, so no provider reloads. A `manage_locked` answer to any request sets `manage` to `locked`, and the caller still sees the error and keeps its form.

What is shown:

| Current user | `manage` | Screen |
|---|---|---|
| none, with active employees | `closed`, or `locked` by the idle lock of PIN login | the question *¿Quién está atendiendo?* |
| any | `open` | Administrar |
| someone, or none after the 5-minute lock | `locked` | Administrar under the PIN pad |
| someone, or no active employees | `closed` | orders |

`openManage(target)` stays the only way in. It keeps the target, shows the pad when needed, and goes to the target after the PIN.

After an idle lock, the UI remembers who was signed in. Someone else signing in sets `manage` to `closed`.

### 9. The question and the pad are dialogs
Both are modal `Dialog`s over the page. An open form is a dialog too, so anything drawn inside the page would end up under it. A dialog opened later is above it, takes the focus and makes everything behind it unusable, without unmounting it.
- The header stays visible behind, so the connection and backup warnings can be read. As its buttons can't be used then, the question has its own *Administrar* button.
- The question can't be closed with Esc or an outside click. Neither can the pad when it covers a locked Administrar; *Cancelar* leaves Administrar there.
- Checked by test: a form under the pad doesn't close when the focus moves out of it.

*Alternative:* hiding the page and every dialog behind a lock screen. More private, but each form would need to know about it, and the data behind isn't secret.

### 10. PIN pad
`src/components/access/PinPad.tsx` is one component with a title, a text and `onPin(pin) => Promise`. The promise gives the function that opens what was locked, and the pad calls it once it has shown *PIN correcto*. It is used to sign in, to create a PIN (twice) and for Administrar.
- It follows the demo and the *Motion* entry in `DESIGN.md`. The shake uses the Web Animations API, because a CSS animation on the card would replay its opening one (found in the demo, see `docs/superpowers/specs/2026-12-21-pin-feedback-design.md`).
- Digits are ignored while a PIN is being checked.
- The dots are hidden from screen readers. A status line says how many digits are typed, and the result.
- The red and green tints are new names in `src/index.css`, with their pairs in `src/theme.test.ts`.

### 11. Measuring idle time
`src/lib/idle.ts` records the wall-clock time of the last pointer, key, wheel or touch event, and compares every few seconds. The comparison also runs **before** an event counts as use. After the laptop wakes up, the first click therefore locks instead of extending the time. A plain timer may not advance while the laptop sleeps.
- Locking happens in the UI first, then `DELETE` is sent. If the backend can't be reached, the screen is locked anyway.
- Moving the mouse alone doesn't count: a bumped table would keep Administrar open.

### 12. Screens
- `src/components/access/` has the question, the header's name button with its list, the pad, and the recovery screens.
- `src/components/employees/` has `EmployeesScreen` and `EmployeeForm`.
- `src/components/settings/SettingsScreen.tsx` has the PIN options and *Generar un código nuevo*.
- `FormDialog`, `TextField`, `SwitchField` and `useMenuForm` (as `useForm`) move from `components/menu/MenuForm.tsx` to `components/ui/form.tsx`, because employees use them too.
- The employee form asks for PINs in two password fields limited to digits. The pad is for entering a PIN, not for a form. The recovery form uses the same two fields, next to the code and the manager, so a wrong code is corrected without typing the rest again.

## Risks / Trade-offs

- [Whoever has a backup or the database file can find a 4-digit PIN by trying all 10,000, however slow the hash] → Accepted: that person already has all the data. The PINs protect the app's screens. The hash protects against reading a PIN by accident.
- [After a restore, nobody remembers the older PIN or has the older recovery code] → The confirmation says so beforehand. The replaced data stays in the *Antes de restaurar* backup and in `pedidos.before-restore.db`, but restoring it needs a manager PIN too. Keeping the current employees instead would break the links from restored orders to their employees.
- [The first manager closes the app without writing the code down] → *Ajustes* can generate a new one.
- [With PIN login on, anyone can create the PIN of an employee who has none] → Accepted in docs/design.md §3. A manager can reset it, or set every PIN beforehand.
- [Existing tests change menus and backups without a PIN] → The shared helpers open Administrar first. Without a manager that needs no PIN, so most tests stay as they are.
- [Leaving Administrar discards half-typed input, also when switching user] → As today with *Volver a pedidos*.

## Migration Plan

- Schema 3 becomes 4 at first start, in one transaction, adding one empty table.
- The backend and the UI ship together, so requiring manager access breaks no other client.
- Rollback: an older app refuses the database (`database_too_new`). Reinstall the newer version, or restore a backup taken before the upgrade.
