# Proposal

## Why

In the form of a reservation the day is picked from a calendar, but the time can only be typed. Typos are easy while someone is on the phone, and two fields side by side that work in different ways feel wrong. The user asked for it on 2026-12-31, after using the form.

This change implements docs/design.md:
- §5.7 Reservations, **Taking one**.
- §8 UX principles and decisions, 2: "Big targets, few taps".

## What Changes

- **A clock button in the *Hora* field opens a list of times,** beside the form, as the calendar does. One click chooses a time and closes the list.
- **It only has times when that day takes reservations,** every half hour, under *Almuerzo* and *Cena*. A day with its own hours has its own list.
- **Typing works as today,** also for a time that isn't in the list, such as 20:15.

### Unchanged on purpose

- **What a time does in the form:** the date and the shift that are read back, the suggested table and the errors are the same, typed or chosen.
- **The backend.** It still decides whether a time is within the hours.

### Out of scope

- *Desde* and *Hasta*, in the hours of a day and in Ajustes. They are what the list is made from, so any time of the day is valid there, and they are changed rarely.
- How many reservations there are at each time. The list doesn't say it.
- The drawings of the design project.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `reservations`: the form offers the times of the chosen day in a list.

## Impact

- **UI:** a new `TimePicker` in the form of a reservation, and a function in `lib/reservationHours.ts` that says which times a shift has. No new dependency.
- **Demo video:** `scripts/demo/walkthrough.mjs` has to ask for the field by its exact name, because the new button is also called by its *hora*.
- **Documents:** `DESIGN.md`, `docs/design.md` §5.7 and §11, and `docs/pending-checks.md`.
- **`floor-plan`,** which isn't started, changes other requirements of the same form. This one only adds, so they don't collide.
