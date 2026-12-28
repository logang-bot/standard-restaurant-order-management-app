# Proposal

> **Planned, not started.** Written on 2026-12-28 to keep the idea. Nothing is built until someone asks for it.

## Why

The form of a reservation offers the tables as a list of names. Someone who doesn't know the room by heart can't tell which one is by the window, which ones are next to each other for a large group, or what is around the ones already taken. A drawing of the restaurant answers that at a glance.

This change implements docs/design.md:
- §2 Scope, **Floor plan**.
- §10.5 Floor plan, with what was decided on 2026-12-28.
- §11 proposal 13, `floor-plan`.

## What Changes

- **A *Lista | Plano* switch in the form of a reservation,** above its tables. *Plano* shows the restaurant drawn like a blueprint: walls, entrance, kitchen and each table as a rectangle. The list stays as it is and is what the app shows until someone switches. The laptop remembers the last choice.
- **The plan says which tables are taken** for the lunch or dinner of the reservation, by whom and at what time. The list leaves those out.
- **Choosing a table is the same in both:** the suggestion, several tables for a group, the seats that are missing, and a table that someone else takes meanwhile.
- **The manager draws the plan once,** in *Administrar → Mesas*, which gets the same *Lista | Plano* switch. They put it together from blocks: rooms with a name, whose edges are the walls; fixed objects such as the bar; entrances, doors, windows and open passages on the walls; and the tables. Everything snaps to a grid.
- **Nobody has to use it.** While no table is on the plan, the form has no switch and is as it is today. A table that isn't on the plan is still offered, below it.

### Departures from docs/design.md

None. §10.5 was written for this change.

### Unchanged on purpose

- **The rules of a reservation.** The plan is another way to choose tables. What can be reserved is still decided by the backend, in the same place.
- **The suggestion doesn't join tables.** The plan lets a person see which ones are together. The app still doesn't guess it.

### Out of scope

- The plan in the *Reservas* screen, to look at a whole lunch or dinner without taking a reservation. It can reuse this drawing later.
- Which tables are occupied by customers who didn't reserve, and tables on orders or tickets. The app doesn't know them, so the plan says *sin reserva* and never *libre*.
- Slanted or curved walls, round tables, exact measures, and importing a picture or a file.
- Several plans, or one per floor. A second floor or a terrace is drawn beside the rest, as one more room.
- Zoom, printing the plan, and going back to an older plan from the screen.

## Capabilities

### New Capabilities

- `floor-plan`: the drawing of the restaurant, what it can have, how a manager draws and saves it, and choosing the tables of a reservation on it.

### Modified Capabilities

- `reservations`: the form can also show the tables that are taken, on the plan, without offering them.
- `access-control`: changing the plan needs manager access.

## Impact

- **Order of the changes:** it builds on `reservations`, archived on 2026-12-28.
- **Database:** one migration with one new table. Nothing that exists changes.
- **API:** `GET` and `PUT /api/floor-plan`, one new event and one new error code.
- **Backend:** one new module, `floor_plan`. Reservations and tables don't change.
- **Frontend:** the drawing, its editor in *Mesas*, and the form of a reservation, which gets wider while it shows the plan. No new dependencies.
- **Backups:** nothing to change. A restore brings back the plan of the backup.
- **Docs:** docs/design.md, DESIGN.md and docs/pending-checks.md.
- **Design project:** the plan and its editor are drawn there first, as docs/design.md §11 asks.
