# Proposal

## Why

Administrar asks for a manager's PIN every time it opens, and again after 5 minutes without use. For a restaurant that trusts everyone at the counter, that is a nuisance with nothing in return. This change lets a manager turn the PIN off for daily work, and keeps it for what would let anyone else take control.

This change implements docs/design.md:
- §3.1 PIN-free mode, which was a draft to confirm here.
- §4 **Settings**: PIN-free mode, off by default.
- §5.5 **Settings**: the mode and the minutes until it hides the screen.
- §11 proposal 6, `pin-free-mode`.

## What Changes

- **PIN-free mode in *Ajustes*,** off by default. A manager turns it on or off after a dialog that explains what changes, and with their PIN.
- **While it is on, anyone can use the whole app.** Administrar opens without a PIN and doesn't lock. The app still asks who is working, so actions keep a name.
- **Some actions still need a manager's PIN,** each time:

  | Action | Mode off | Mode on |
  |---|---|---|
  | Open Administrar | PIN | free |
  | Menu, prices, restaurant's name | inside Administrar | free |
  | Create a receptionist without a PIN, rename anyone, deactivate or reactivate a receptionist | inside Administrar | free |
  | *Hacer copia ahora*, minutes until the screen hides | inside Administrar | free |
  | Set, change or remove anyone's PIN | inside Administrar | **PIN** |
  | Create, promote, demote, deactivate or reactivate a manager | inside Administrar | **PIN** |
  | Generate a new recovery code | inside Administrar | **PIN** |
  | Change the backup folder or the days to keep | inside Administrar | **PIN** |
  | Restore a backup | inside Administrar | **PIN** |
  | Turn the mode on or off | **PIN**, also inside Administrar | **PIN** |

- **The screen hides when nobody uses it,** after 5 minutes unless changed. Any key or click shows it again as it was. It isn't a lock.
- **PIN login and this mode exclude each other.** Turning the mode on turns *Pedir PIN para usar la aplicación* off.

### Departures from docs/design.md

1. **Changing the backup folder or the days to keep needs a manager's PIN** (decided 2026-12-26). §3.1 left the backup settings to anyone. Someone could then lower the days and lose the older backups at the next one, or send the backups to a folder nobody looks at.
2. **Reactivating a manager needs a manager's PIN.** §3.1 doesn't list it. Their old PIN would work again, so it is the same as making someone a manager.
3. **Turning the mode on turns PIN login off,** and the dialog says so. §3.1 only says that both can't be on.

### Out of scope

- Limits by role inside Administrar. In this mode everyone has the same access.
- Protecting the hidden screen, or a different one per person.
- Marking an item sold out from the order view (`order-registration`), and the rest of *Ajustes*. Those settings will be free in this mode unless their change says otherwise.
- A record of who changed what in Administrar.
- Accounting, payments, invoicing, reports, physical ticket printing.

## Capabilities

### New Capabilities

- `pin-free-mode`: when anyone can manage without a PIN, what still needs one, how the mode is turned on and off, and how the screen hides when nobody uses it.

### Modified Capabilities

- `access-control`: opening Administrar, its 5-minute lock and the backend's checks depend on the mode; PIN login can't be on with it; the recovery code and the count of wrong PINs also serve the actions that still need one.
- `app-shell`: the ways into the Manage area ask for the PIN only while the mode is off.
- `backups`: the header warning opens without a PIN in this mode; changing the backup settings and restoring need one; the restore confirmation also names the PIN settings; who can dismiss the restored-data notice.

## Impact

- **Database:** no migration. Two new keys in `settings`. They belong to the restaurant's data, so a restore brings back the ones in the backup.
- **API:** new `PUT /api/access/pin-free` and the request header `X-Manager-Pin`. `GET /api/access` also returns `pinFree` and `hideAfterMinutes`. No new error codes: `pin_required`, `pin_wrong` and `pin_locked` are reused.
- **Backend:** access, employees, settings and the backup endpoints.
- **Frontend:** a new section in *Ajustes*, the PIN pad over the actions that need it, and the hidden screen. No new dependencies.
- **Existing databases:** nothing changes until a manager turns the mode on.
- **Docs:** `docs/design.md`, `docs/lost-pin.md` and `docs/pending-checks.md`.
