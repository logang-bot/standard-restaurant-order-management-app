# Proposal

> Written on 2026-12-28 from the drawings of that day, and started the same day. The restaurant hasn't seen it yet: the owner of the product decided to build it first.

## Why

The app looks like precise business software, and the owner of the product wants a more elegant look for all of it. The look is already drawn for every screen. Doing it now, before `floor-plan` and `sales-metrics`, means that their screens are built once, in the new look.

This change implements docs/design.md:
- §2 Scope, **A redesign of the whole app**.
- §8 UX principles and decisions: "Modern and polished", and the visual style, which it replaces.
- §10.6 Redesign.
- §11 proposal 12, `ui-redesign`.

The drawings are in the design project (§11, item 10), *Pedidos screens*. On 2026-12-28 every screen has the new look, in light and dark.

## What Changes

- **A new look for every screen, called *Elegante*,** in place of Nítido: cream and gold, with a dark version. Headings in Cormorant Garamond, the rest in Jost (also the names of the dishes), rounder shapes, and dialogs that look like glass. Both fonts ship inside the app.
- **The order bar appears with the order.** While there is nothing in it, the menu uses its space. It appears with the first dish or a customer name, as a ticket at the side in a window of 1280px or more, and as a strip at the bottom in a narrower one.
- **Two quick taps on a dish are still two,** although the tiles move when the bar appears. When it goes away, a tap in the same place does nothing, so a dish isn't added by accident.
- **A line under the categories** says how to begin and how to mark a dish sold out, while there is no bar to say it.
- **A new header:** the theme and the current user at the left, the title in the middle, *Reservas* and *Administrar* at the right.
- **Administrar** has an icon for each section and a gold mark that slides to the chosen one.
- ***¿Quién está atendiendo?* and the first-time setup** have a cream and gold background, with their card on top like glass.
- **Some text is smaller and thinner,** as drawn: 13px for *Reservas*, *Administrar* and the notes in the bar, 14px for the description of a dialog, and headings at a weight of 300.

### Departures from docs/design.md

- **§8, visual style.** Nítido was chosen on 2026-12-25, and the restaurant hasn't been shown any look yet. This one is the first that they will see, once it is built.
- **§8, principle 3, "the order bar shows exactly what will be saved".** It still does, but it isn't in view while there is nothing to save.
- **§5.2, the bar below the tiles.** It can be at their side now. `DESIGN.md` also gave it a fixed height, so that the tiles never moved while someone tapped them. Now they move once, when it appears.

### Departures from the drawings

They keep something that a spec asks for, or that can't be read as drawn. Design §2 and §3 have the reasons and the measures.
- The glass is less see-through, and the main button, the star and the switch are darker.
- The header stays in view over *¿Quién está atendiendo?*.
- *Productos* keeps the colour of each category, where the drawing has one gold mark for all.
- The bar still says how many lines are out of view, and its lines scroll down and not sideways.
- The bar also appears with only a customer name. In the drawing it needs a dish, so a name from a search or from a reservation would be hidden.
- Headings are in Cormorant Garamond. The drawings ask for it but show Jost, because of a mistake in their styles.
- The title of *Pedidos de hoy* is smaller, so that its count fits next to it.

### Unchanged on purpose

- **The backend, the API and the database,** with every rule in them.
- **What each screen does,** except for the order bar. No button is added or taken out.
- **The Spanish texts.** The hint under the categories joins two that the empty bar already had.
- **The ticket,** on screen and in the PDF. It is a preview of what a printer can print.
- **The colours of the statuses keep their meaning,** and so do the eight colours that a manager can choose.

### Out of scope

- A photo of the restaurant, and photos of the dishes. A photo needs someone to provide it and a place that backups copy.
- A logo or a new icon for the app.
- Following the operating system's dark setting, or its text size.
- The demo in `docs/demo/`, which stays as a record of the options of 2026-12-25.
- The floor plan and the sales metrics, which come after.
- Accounting, payments, invoicing and physical ticket printing.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `order-entry`: when the order bar is in view and where, what a tap does while the tiles move, and where the hints of the empty bar go.
- `app-shell`: which texts can be smaller than 16px, and text over a surface that lets what is behind show through.

## Impact

- **Order of the changes:** before `floor-plan` and `sales-metrics`. It changes no requirement that `floor-plan` changes, so either can be archived first.
- **Frontend:** the styles, the shared controls in `src/components/ui/` and every screen. The order view, its bar and the shared form are split into smaller files first, because they are over the limit of 250 lines.
- **Dependencies:** `@fontsource-variable/jost` and `@fontsource-variable/cormorant-garamond` (both OFL-1.1) replace `@fontsource-variable/inter`.
- **Backend, API and database:** nothing.
- **Tests:** those of the empty bar change. The rest should pass as they are, because they look for texts and roles and not for styles.
- **Docs:** `DESIGN.md` before any code, docs/design.md, `README.md` if it mentions the look, and docs/pending-checks.md.
