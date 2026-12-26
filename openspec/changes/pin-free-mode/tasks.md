# Tasks

## 1. The mode in the backend (`pin-free-mode`, `access-control`)

- [ ] 1.1 Add `access.pin_free` and `access.hide_after_minutes` to `backend/src/settings.rs`, and `pinFree` and `hideAfterMinutes` to `AccessData` (design decision 1); verify with Rust tests: off and 5 by default, minutes of 0, 61 and a text read as 5, `pinFree` false with the setting on and no active manager, and both values back after restoring a backup that had them
- [ ] 1.2 Read `X-Manager-Pin` in `api/auth.rs`, allow it in CORS, and take the check of a manager's PIN out of `open_manage` into a shared function with `Access::approve` (decision 3); verify with Rust tests: a preflight that allows the header, 3 digits and a letter refused with `bad_request`, a receptionist's and an inactive manager's PIN refused, five wrong ones across `approve` and `open_manage` locking both for the wait, and the header absent from the log at trace level in `log_secrets.rs`
- [ ] 1.3 Add `PUT /api/access/pin-free` (decision 5), and add it to the `MANAGEMENT` list of `access_http.rs`; verify with Rust tests: on and off refused with `pin_required` without the PIN and with `pin_wrong` with a wrong one, PIN login turned off with it and still off afterwards, the current user unchanged, minutes alone changed without a PIN, 0, 61 and 1.5 refused, `first_manager_needed` without a manager, `requirePin: true` refused while it is on, and exactly one `access.changed` for each saved change and none for a refusal
- [ ] 1.4 Open the gate while the mode is in effect, and make the kinds of access an enum (decision 2); verify with Rust tests: every `MANAGEMENT` route without `X-Manage` never answers `manage_locked` with the mode on and always does once it is off, Administrar opened without a PIN, that access refused after turning the mode off, the new token accepted, and the access from before the first manager still outliving their creation

## 2. Actions that need the PIN (`pin-free-mode`, `backups`)

- [ ] 2.1 Protect the recovery code, the backup settings and the restore with `approve` (decision 4); verify with Rust tests, with the mode on: each refused without the PIN and nothing done (old code still valid, days and folder unchanged, no test file in the new folder, no *Antes de restaurar* copy, no restart), each done with it, a second one refused without a new PIN, and all three without the header as today with the mode off
- [ ] 2.2 Protect the changes to employees by comparing them before and after inside the transaction (decision 4); verify with Rust tests, with the mode on: every scenario of *PINs and managers stay protected*, `employee_name_taken`, `last_manager` and `manager_needs_pin` answered before `pin_required`, nothing saved after a refusal, and the first manager created without a PIN when the mode was saved as on
- [ ] 2.3 Split the routes of `MANAGEMENT` in `access_http.rs` into those that need the PIN in this mode and those that don't, each with a body that would be accepted; verify that the test fails if a management route is in neither group
- [ ] 2.4 Let anyone dismiss the restored-data notice in this mode, recording the current user (decision 9); verify with Rust tests: a receptionist recorded, nobody recorded without a current user, and `manage_locked` for a receptionist again once the mode is off
- [ ] 2.5 Update `docs/design.md` §3.1 as built, with its date and the three departures of the proposal, and §4 **Settings** and §5.5 where they mention the mode; verify that its list of what still needs a PIN matches the table in the proposal

## 3. Managing without a PIN, and the pad for an action (`pin-free-mode`, `access-control`, `app-shell`)

- [ ] 3.1 Teach `FakeBackend` the mode, the header and the two new values, without changing any screen; verify that the whole frontend suite passes
- [ ] 3.2 Open Administrar without the pad and without the 5-minute lock while `pinFree` (decision 6); verify with React Testing Library tests: from the header, from the question, from the backup warning and from the restored-data notice, no pad after 5 minutes, signing in without a PIN, and the pad when another window has turned the mode off
- [ ] 3.3 Implement `approve` in `src/lib/access.ts` and its pad in `Shell`, and use it when saving employees (decision 6); verify with React Testing Library tests: no pad for a rename, the pad over the form for a new PIN, saved and confirmed after the right one with exactly one accepted request, a wrong PIN and the 30-second wait shown in the pad, a taken name shown before any pad, and *Cancelar* and Esc leaving the form as typed, without an error and with its button usable
- [ ] 3.4 Use it for the recovery code and the backup settings; verify with React Testing Library tests: the new code shown only after the PIN and not covered by the pad, fewer days asking for the confirmation and then the PIN, `backup_folder_invalid` after the PIN shown at the folder, and cancelling keeping the fields editable
- [ ] 3.5 Use it for restoring, with *Restaurando…* only once the backend accepts it, and add the PIN settings to the text of `RestoreDialog`; verify with React Testing Library tests: pad, then *Restaurando…* without the pad, the pad not back after a reconnect, `backup_invalid` shown on the screen, cancelling restoring nothing, and no change in the setup or with the mode off
- [ ] 3.6 Offer *Olvidé mi PIN* in this pad, waiting while the new code is on screen (decision 6); verify with React Testing Library tests: code used, new code shown on top, the PIN asked for again and the action done with the new one
- [ ] 3.7 Update `docs/lost-pin.md`: where *Olvidé mi PIN* is while the mode is on, and that the repair leaves the mode as it was; verify by following the case of a lost PIN with the mode on in the development build

## 4. The section in Ajustes (`pin-free-mode`, `access-control`)

- [ ] 4.1 Add *Modo sin PIN* with both dialogs to `SettingsScreen`, with the texts in `es.ts` (decision 8); verify with React Testing Library tests: each dialog with every statement of its requirement, the one about PIN login only when it is on, cancelling the dialog and the pad, the confirmation message, and Administrar still open after turning it on and after turning it off
- [ ] 4.2 Add the minutes with their own *Guardar*; verify with React Testing Library tests: saved without a pad, 0, 61, 1.5, a text and empty refused at the field, shown only while the mode is on, and what was typed kept after a failed save
- [ ] 4.3 Disable the PIN settings while the mode is on and drop what was unsaved there; verify with React Testing Library tests: both switches and *Guardar* disabled with their explanation, unsaved PIN login gone after turning the mode on, and usable again after turning it off

## 5. Hidden screen (`pin-free-mode`)

- [ ] 5.1 Implement `HiddenScreen` and run `watchIdle` for it (decision 7); verify with React Testing Library tests: hidden after the minutes and not before, not with the mode off or during the setup, over an open dialog and over the pad, mouse movement ignored, the same current user afterwards, shown again when another window turns the mode off, and hidden before the first click after sleep counts
- [ ] 5.2 Make the event that shows it do nothing else; verify with React Testing Library tests, with a full pointer sequence (down, up, click): a button under the pointer not pressed, an open confirmation and the list of names still open after a click, Enter and Esc, a digit reaching neither a field nor the pad, and the focus still in the same field
- [ ] 5.3 Check it by hand in the development build on Linux, with screenshots in light and dark at 1366×768 and 800×600; verify that nothing of the content can be seen, that the click that shows it presses nothing in WebKitGTK, and that no raw colour was added

## 6. Integration check

- [ ] 6.1 Run the desktop app on Linux and go through the whole mode by hand: turn it on with PIN login on, change a price as a receptionist, try each protected action with a wrong and a right PIN, restore a backup, close and reopen, and turn it off; verify that each step matches the specs
- [ ] 6.2 Add to `docs/pending-checks.md` what couldn't be checked: on Windows, the click and the key that show the hidden screen, sleep with the mode on, and the pad over an open form; verify that each step matches the texts on screen
- [ ] 6.3 Run `npm test`, `npm run lint` and `openspec validate pin-free-mode --strict`; verify that all pass

## Workflow follow-up

- `order-registration`: the hidden screen has to keep a half-made order, and typing to find an item must not catch the key that shows the screen.
- Each later setting in *Ajustes* is free in this mode unless its change says otherwise.
