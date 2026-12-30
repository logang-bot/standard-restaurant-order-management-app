# Proposal

## Why

Testing the redesigned app on Windows showed three things that the demo (`docs/demo/`) had and the app doesn't. *Ver ticket* has no *Imprimir* and, outside the desktop window, no *Generar PDF*. The dishes and the categories jump when the order bar appears. And dialogs don't grow out of the button that opened them nor go back into it.

This change implements docs/design.md:
- §5.6 Talonarios and ticket printing, **Ticket preview** and **"Generar PDF"**.
- §8 UX principles and decisions, 5: "Motion helps, never blocks", and **Animations**.
- §10.6 Redesign, on how the tiles move when the order area appears.

## What Changes

- **Every dialog grows out of the button that opened it and goes back into it,** as in the demo. It is how any dialog of the app behaves, also the later ones, and not something that each screen asks for.
- **The dishes, the categories and the search glide to their new place** when the order bar appears or goes away. Until now only the bar slid, and the rest jumped.
- ***Generar PDF* is always in *Ver ticket*.** In the desktop app it asks where to save the file, as today. Anywhere else, the same file is downloaded.
- ***Imprimir* is back, as a simulation.** The ticket comes out of a drawn printer, and the dialog says that it was a simulation because no printer is connected.

### Departures from docs/design.md

- §5.6 leaves everything about printing for when there is a printer. *Imprimir* comes before, as a simulation, because the restaurant will see the app without one. The user decided it on 2026-12-29. It doesn't change what `ticket-printing` has to do.
- §10.6 says that the tiles move once, at once. They still take their place at once; now they are seen getting there.

### Unchanged on purpose

- **How the PDF is made.** One library in the backend makes it, on every system. Only how the file reaches the person is new.
- **When things can be used.** Nothing waits for an animation: the order can be typed, and a dish tapped, while they move.
- **Popovers** (the calendar, **⋯**, the note of a dish and the list of users) fade in, as in the demo.

### Out of scope

- Real printing, *COPIA*, and any record of what was printed: `ticket-printing`.
- Serving the app to other computers. The download is what they would use.
- The drawings of the design project.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `tickets`: the dialog of a ticket offers a simulated print, and the PDF can also be downloaded.
- `app-shell`: how every dialog opens and closes.
- `order-entry`: how the menu makes room for the order bar.

## Impact

- **Backend:** one more route, for the PDF as a download. No migration, no new dependency.
- **UI:** `ui/dialog.tsx`, the order view, and the ticket dialog. Colours for the printer in the theme.
- **Documents:** `DESIGN.md`, `docs/design.md` §5.6, §8, §9 and §10.6, and `docs/pending-checks.md`.
