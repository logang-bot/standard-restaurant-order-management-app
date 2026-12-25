# Proposal

## Why

Anyone at the laptop can open Administrar, change prices or restore a backup, and the app doesn't know who is using it. Orders need a name to record, and the menu needs protection before the restaurant starts using the app. This change adds the employees, the current user and the manager PIN.

This change implements docs/design.md:
- §3 Users and roles.
- §4 **Employee**, **Forgotten PINs**, and the two PIN settings of **Settings**.
- §5.5 Manage area: the manager PIN, **Employees**, and the PIN part of **Settings**.
- §6: who sees the backup warning.
- §11 proposal 4, `employees-and-access`.

## What Changes

- **Employees.** A manager can add, rename, deactivate and reactivate them, change their role, and set or reset their PIN. Nobody is deleted. There is always at least one active manager.
- **Current user.** The app asks *¿Quién está atendiendo?* every time it opens. The name is always in the header, and tapping it switches user.
- **Administrar asks for a manager PIN,** even when the current user is a manager. The backend refuses management changes without it, whatever the screen shows.
- **Administrar locks after 5 minutes without use.** The PIN pad covers it, and anything half-typed is kept.
- **PIN login,** off by default. When on, each employee enters their PIN after tapping their name. An optional idle lock returns to the names after some minutes without use.
- **Wrong PINs.** Five in a row lock that name for 30 seconds.
- **Recovery code.** Shown once when the first manager is created. It resets a manager's PIN if every manager forgot theirs.
- **New sections in Administrar:** *Empleados* and *Ajustes*. *Ajustes* only has the PIN options for now.
- **Backup messages.** Everyone keeps seeing the backup warning. The restored-data notice is now only for managers, and the app records who dismissed it. The restore confirmation says that employees and PINs also go back.

### Until the first manager exists

Administrar opens without a PIN and asks for the first manager to be created. Only a manager can be created at that point. This keeps existing data usable, and `first-time-setup` can use the same rule.

### Departures from docs/design.md

1. **The 5-minute lock of Administrar is new.** §3 says the area "can't be left open by accident", but its idle lock only exists when PIN login is on.
2. **Everyone sees the backup warning.** §6 shows it to managers only. The receptionist is the person most likely to be at the laptop when backups stop, and can tell the manager.
3. **A manager can generate a new recovery code** in *Ajustes*. In §4 the code only changes when it is used, so a lost paper couldn't be replaced.
4. **The recovery code is shown to be written down.** §4 also mentions printing it, but the app has no printing yet.

### Out of scope

- The guided first start: restaurant name, backup folder, restore or start fresh (`first-time-setup`).
- Recording the employee on orders and status changes, and marking an item sold out without a PIN (`order-registration`).
- The rest of *Ajustes*: restaurant name, business day start, duplicate window, queue order, tickets.
- A history of who changed the menu, the employees or the settings.
- Working hours, attendance or pay.
- A PIN for the kitchen device (`kitchen-display`).
- Accounting, payments, invoicing, reports, physical ticket printing.

## Capabilities

### New Capabilities

- `employees`: who works at the restaurant, their roles and PINs, and the rules that keep the list usable.
- `access-control`: who is using the app now, what needs a manager PIN, PIN login, locking, and recovering a forgotten PIN.

### Modified Capabilities

- `app-shell`: the **Manage area** requirement asks for a PIN and gains *Empleados* and *Ajustes*.
- `backups`: **Backup warning in the header** stays visible to everyone for good, **Restored-data notice** becomes visible to managers only and records who dismissed it, and **Restore confirmation explains the change** mentions employees and PINs.

## Impact

- **Database:** a new migration (schema version 4) with an empty employees table. An older app refuses the upgraded database, as already specified.
- **Backups:** they now contain employee names and PIN hashes. A database with an employee no longer counts as empty.
- **API: BREAKING** for existing menu and backup writes, which now need manager access. The only client is the app's own window. New endpoints for access and employees, ten error codes, and the event `access.changed`.
- **Backend:** new employee and access modules. New dependency: `argon2`.
- **Frontend:** the name list, the PIN pad, two new sections, and the recovery screens. No new dependencies.
- **Tests:** the shared helpers have to open Administrar before changing anything.
- **Docs:** `docs/design.md` (the departures above) and `docs/pending-checks.md`.
