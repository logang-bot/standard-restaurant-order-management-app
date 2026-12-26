# Design

## Context

See proposal.md for the motivation and specs/ for the requirements. Current state that shapes the approach:

- **One gate for management.** Every route in `management_routes()` (`backend/src/api/mod.rs`) passes `auth::require_manager`, which checks the `X-Manage` token before the body is read. The gate doesn't know what the request does.
- **Access without a PIN already exists.** `Access::open_manage` gives a token without a PIN while there is no active manager. That token has `employee: None` and stays valid after the first manager is created.
- **PIN checks are counted per door.** `Access::attempt` runs one check at a time and locks after 5 wrong ones. Administrar uses `Door::Manage`.
- **Changes are judged by their result.** `employees::write` runs a change in a transaction, and an early return undoes it. PINs are hashed before it starts.
- **The pad already covers open forms.** When Administrar locks, `ManagerPad` appears over whatever is open, and the form is still there afterwards.
- **`watchIdle`** (`src/lib/idle.ts`) handles sleep, ignores mouse movement, and swallows the event that found the time was over.
- **Radix dialogs** listen for clicks and Esc on the document, and set `pointer-events: none` on the body while open.

## Goals / Non-Goals

**Goals:**
- The rules about what needs a PIN live only in Rust. The UI finds out from the answer.
- Nothing remembers that a PIN was entered, so there is nothing to expire or to leave open.
- With the mode off, every request behaves as today.

**Non-Goals:**
- A permission system. There is one list of protected actions, in code.
- Hiding the content from someone who inspects the page. The hidden screen is a cover.

## Decisions

### 1. Two settings, one value for the UI
`settings.rs` gets `access.pin_free` (off when absent) and `access.hide_after_minutes` (5 when absent or out of range, limits shared with the idle lock).

`AccessData` gains `pinFree` and `hideAfterMinutes`. `pinFree` is true only when the setting is on **and** there is an active manager. The backend uses the same function for its own checks, so the setup and the repair in `docs/lost-pin.md` work without any special case, in Rust or in the UI.

Neither key has the `backup.` prefix, so a restore brings back the ones in the backup.

### 2. The gate opens, the token stays
- `require_manager` accepts any request while the mode is in effect.
- `open_manage` without a PIN gives a token in that case too, so the UI has one way to open Administrar. With a PIN, it checks it as today.
- `Manager.employee: Option<i64>` becomes an enum: opened with a manager's PIN, before there was a manager, or in the PIN-free mode. The last kind is worth nothing once the mode is off. Clearing the token at that moment instead would leave a gap for a request that was opening Administrar right then.
- *Alternative:* no token at all in this mode. Administrar would then have to be opened again when the mode is turned off in another window, with its own rules.

### 3. The PIN travels with the action
A new request header, `X-Manager-Pin`, read by one function in `api/auth.rs` into the existing `Pin` type. A malformed one is `bad_request`, with a message that doesn't quote it. It is added to the allowed CORS headers.

`Access::approve(pin)` serves the actions that always need it:

| Mode | PIN | Result |
|---|---|---|
| not in effect | any | allowed, the PIN isn't looked at |
| in effect | none | `pin_required` |
| in effect | given | checked against the active managers with `Door::Manage` |

`open_manage` and `approve` share that check.

- *Why a header:* restoring and generating a code have no body, and the bodies of the others deny unknown fields. Requests are logged by method and path only.
- *Alternative:* a token for one use, given by a separate request. It needs an expiry, and a rule for an action that fails after the PIN.
- *Alternative:* unlocking for some minutes. Whoever comes next would find it open, which is what the protected list is there to prevent.

### 4. What needs it

| Request | Needs the PIN |
|---|---|
| `POST /api/access/recovery-code`, `PUT /api/backups/settings`, `POST /api/backups/{name}/restore` | always |
| `POST /api/employees` | with a PIN, or for a manager |
| `PATCH /api/employees/{id}` | if `pin` is present, or if the role or the active state changes for someone who is a manager before or after |
| `PUT /api/access/pin-free` | if `on` changes, with the mode on or off |

- The first row calls `approve` before anything else. Checking a backup folder writes a test file in it, and that must not happen without the PIN.
- For the others, a PIN that was sent is checked first, outside the transaction because it is slow. Then the change runs in the transaction, and the rule compares the employee before and after it. If the PIN was needed and missing, `pin_required` undoes everything. Refusals such as `employee_name_taken` therefore come before `pin_required`, and nobody types a PIN for a save that would fail.
- Whether the mode is in effect is read inside the transaction, before the change. Creating the first manager is then never protected.

### 5. Turning the mode on and off
`PUT /api/access/pin-free` with `{on, hideAfterMinutes}` answers `{access, token?}`.

- **On:** saves `require_pin = false` in the same transaction. Without an active manager it is refused with `first_manager_needed`.
- **Off:** starts a new access for the manager whose PIN was entered, and returns its token. Administrar stays open with it, the 5-minute lock starts, and the previous token stops working, as with any new access.
- **Minutes only:** the same request with `on` unchanged. A window that hasn't seen the mode being turned off gets `pin_required`, never a silent change.
- `PUT /api/access/settings` refuses `requirePin: true` while the setting is on, also without a manager.
- `access.changed` is published after a saved change, as for the other PIN settings.

### 6. Asking for the PIN in the UI
`useLiveAccess` gets `approve(run)`, where `run(pin?)` sends the request:

1. It runs without a PIN. Any answer except `pin_required` goes back to the caller, so nothing changes with the mode off.
2. On `pin_required`, the pad opens. Each PIN runs it again. `pin_wrong` and `pin_locked` stay in the pad.
3. Success, or any other error, closes the pad and goes back to the caller. The error appears where it does today.
4. *Cancelar* rejects with a `Cancelled` error. `useForm` and the three callers with their own error handling (`BackupSettings`, `useRestore`, `RecoveryCode`) treat it as "nothing happened".

`Shell` renders the pad, a version of `ManagerPad` with its own text. Being opened last, it is above any dialog.

- **Restoring.** With the mode on, *Restaurando…* isn't shown when the request is sent, but when the backend accepts it: `backups.restoring` is published before the answer. That also closes the pad for good, so it can't come back when a browser window outlives the restart.
- ***Olvidé mi PIN*** reuses `RecoverForm`, with *Cambiar PIN* as its button. While the new recovery code is on screen the pad waits, so it doesn't cover it. Then it asks for the PIN again, saying that it was changed and that the new one finishes the action.
- **A new code** is shown after `approve` returns, for the same reason.
- `Shell.openManage` goes straight in when `pinFree`. If the backend says `pin_required`, because another window turned the mode off, it shows the usual pad.
- *Alternative:* the UI works out by itself which changes need the PIN. The rule would exist twice and could disagree.

### 7. The hidden screen
`useLiveAccess` runs `watchIdle` with `hideAfterMinutes` while `pinFree` and the screen is visible. The 5-minute lock doesn't run in this mode, and the idle lock can't, because PIN login is off.

`HiddenScreen` is a plain cover on `document.body`, above the dialogs, with `pointer-events: auto`. It has the app background, one title and one line of text. No animation, so nothing changes with reduced motion.

- It listens on the window in the capture phase and stops every key, pointer, wheel and click event there. Otherwise a click to wake it would count as a click outside a dialog and close it, and a digit would reach the PIN pad.
- A key or the wheel shows the screen at once. A pointer shows it only after its click has been delivered. If the cover left on `pointerdown`, the rest of that click would land on the button below.
- The focus never moves, so the cursor is still in its field.
- After sleep, `watchIdle` hides the screen before the first event is used, and swallows that event.
- *Alternative:* a native modal `<dialog>`. It moves the focus, and jsdom can't test it.
- *Alternative:* not rendering the content. Half-typed forms would be lost.

### 8. Ajustes
A new section, *Modo sin PIN*, between the PIN settings and the recovery code. It has a button, not a switch: a switch next to *Guardar* would look as if it waits for it, but this takes effect after the dialog and the PIN.

- **Off:** one line of explanation and *Usar sin PIN*.
- **On:** the tag *Activado*, a text saying that the app is used without a PIN and that some changes still need one, and *Volver a pedir PIN*. Below them, *Minutos para ocultar la pantalla* with its own *Guardar*: the button that turns the mode off comes first, next to the text it answers.
- **PIN settings while it is on:** the switches and *Guardar* are disabled, with *Para usar estos ajustes, primero vuelva a pedir PIN en «Modo sin PIN».* Turning the mode on drops what was unsaved there.

Text of the dialogs, from the draft in §3.1 with the backup settings added, and as lists because one sentence with seven items was hard to read. The minutes are the ones saved:

> **¿Usar la aplicación sin PIN?**
>
> **Cualquier persona frente a esta laptop podrá:**
> - Cambiar el menú, los precios y el nombre del restaurante
> - Agregar, desactivar o reactivar empleados de recepción, y cambiar nombres
>
> **Seguirán necesitando el PIN de un encargado:**
> - Poner, cambiar o quitar un PIN
> - Agregar o quitar encargados
> - Generar un código de recuperación nuevo
> - Restaurar una copia de seguridad
> - Cambiar la carpeta o los días de las copias
> - Desactivar este modo
>
> Después de 5 minutos sin uso, la pantalla se ocultará, pero cualquier tecla la mostrará de nuevo. Esto no protege la aplicación.
>
> *(only with PIN login on)* También se apagará «Pedir PIN para usar la aplicación».

> **¿Volver a pedir PIN?**
> Administrar pedirá el PIN de un encargado cada vez que se abra, y se bloqueará después de 5 minutos sin uso. La pantalla ya no se ocultará.
> Para elegir quién está atendiendo seguirá sin hacer falta un PIN. Si también lo quiere ahí, active después «Pedir PIN para usar la aplicación».

The restore confirmation says *los PIN, los ajustes de PIN y el código de recuperación*.

### 9. Restored-data notice
`require_notice_reader` returns the current user, whatever their role, while the mode is in effect, and nobody if there is none. The UI doesn't change: it shows the notice to a manager or with Administrar open, which anyone can now do.

## Risks / Trade-offs

- [Managers forget a PIN they rarely type] → *Olvidé mi PIN* is in the pad of every protected action. `docs/lost-pin.md` says where to find it in this mode, and already recommends two managers and keeping the code on paper.
- [The hidden screen is taken for a lock] → The dialog says that it doesn't protect the app, and the screen itself says that any key shows it.
- [A new management route is free in this mode by default] → That is the meaning of the mode. The test that goes through every management route with the mode on lists which ones need the PIN, so a new route has to be placed in one of the two groups.
- [A restore brings the mode back on without anyone turning it on] → The confirmation names the PIN settings, and *Ajustes* shows the mode. It needs a manager's PIN to turn off, which the backup also has.
- [The confirmation for restoring without data says that Administrar will need a PIN, which isn't so if the backup had the mode on] → Accepted. That PIN is still needed for every protected action.
- [A manager's PIN is sent with the action instead of to one endpoint] → It is the same local connection as today. The log test covers the header at the most detailed level.
- [One more database read for each management request] → Two small lookups in SQLite. Nobody will notice.

## Migration Plan

- No schema change. Without the new keys the mode is off.
- Rollback: an older app ignores both keys and asks for the PIN as before. PIN login stays off if the mode had turned it off.
