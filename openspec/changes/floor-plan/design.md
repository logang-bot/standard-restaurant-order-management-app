# Design

## Context

See proposal.md for the motivation and the specs for the behavior. What the code has on 2026-12-28, with `reservations` built and archived:

- **A table has no place.** `dining_tables` has `name`, `seats`, `sort_order` and `active`.
- **`GET /api/reservations?day=`** already gives each visible table with `heldBy: { lunch, dinner }`, and the reservations of the day. The plan needs nothing else to know who has a table.
- **`tablesOf` in `lib/reservationForm.ts`** decides which tables are free, chosen, lost or suggested. `TablePicker` only draws them, as chips.
- **`FormDialog`** is one column, 36rem wide. `components/ui/form.tsx` is over the limit of 250 lines already.
- **`TablesScreen`** is the section *Mesas*. Sections stay in the page while Administrar is open, and leave it with *Volver a pedidos*. What has to outlive that is in a provider above both, as `DraftProvider` does for the orders.
- **`useAnswer`** loads a path, loads it again on some events and after a lost connection, and drops late answers.
- **`lib/theme.ts`** remembers a choice of the laptop in the webview's storage.
- **`reservation_hours`** has the pattern for something that is replaced whole: rows are only added, and the last one counts.

If something else is built before this change, check this list again first.

## Goals / Non-Goals

**Goals:**
- One drawing for the form and for the editor, so what the manager draws is what the receptionist sees.
- The plan never decides which table can be reserved. It shows what `tablesOf` and the backend already decide.
- Rules about the shape of the plan are pure functions, tested without a page.

**Non-Goals:**
- A general drawing tool: no free lines, angles, layers, colours or zoom.
- Changing `reservations/` or `dining_tables.rs` in the backend.

## Decisions

### 1. Who draws it

The manager puts it together from blocks. Decided with the user on 2026-12-28.

- *Alternative:* draw each wall line by line. It copies any shape, but it is a drawing program: the most to build and the hardest to use.
- *Alternative:* draw it once inside the app. It is the least to build, but moving a table would need a new version, and the plan would be of one restaurant only.
- *Alternative:* tables on an empty grid. The user rejected it: it doesn't help anyone to find their way.
- *Alternative:* a picture with the tables on top. The user rejected it: the picture is hard to get.

### 2. The shape of a plan

```json
{
  "version": 3,
  "blocks": [{
    "kind": "room", "name": "Salón", "area": { "x": 10, "y": 2, "width": 22, "height": 14 },
    "openings": [{ "side": "bottom", "offset": 9, "length": 3, "kind": "entrance" }]
  }],
  "tables": [{ "id": 4, "area": { "x": 12, "y": 4, "width": 3, "height": 2 } }]
}
```

| | Values in the code | On screen |
|---|---|---|
| Kind of block | `room`, `service`, `outdoor`, `fixture` | *Salón*, *Servicio*, *Aire libre*, *Objeto fijo* |
| Kind of opening | `entrance`, `door`, `window`, `passage` | *Entrada*, *Puerta*, *Ventana*, *Paso abierto* |
| Side | `top`, `right`, `bottom`, `left` | *Arriba*, *Derecha*, *Abajo*, *Izquierda* |

- **One primitive.** Rooms, the bar and the tables are all rectangles in whole squares, so moving, resizing and checking are written once.
- **Openings are inside their block,** by side and distance from its start. They move with it and need no ID.
- **A square is about half a metre.** The editor says so as a hint. 80 by 60 squares are 40 by 30 metres, enough to draw a second floor beside the first. Nothing is measured.
- **Tables only have their ID.** The name and the seats come from the tables, so a renamed one needs no change here.
- **`area` is an object of its own** in both languages: `serde` can't refuse unknown fields in a type that is flattened into another.
- *Alternative:* walls as pieces of their own. Then moving a room means moving four walls and keeping them joined.
- *Alternative:* the shape of a room as a list of points. An L would be one room, but it needs an editor of points. Two blocks with a *Paso abierto* look the same.

### 3. One row for each saved plan

A migration adds `floor_plans (id, plan, saved_at)`, with the plan as JSON. It is `0007_floor_plan.sql` if nothing else comes before. It inserts nothing, so a new database still counts as empty for the backups.

- **Rows are only added,** and the last one is the plan. Its `id` is the version; 0 is no plan. Nothing is deleted, and an older plan can be brought back by hand. One is a few kilobytes and is saved a few times a year.
- **It is read and written whole,** and nothing searches inside it. Tables for blocks, openings and places would need a version and a history of their own.
- **The ID of a table in the JSON has no foreign key.** Tables are never deleted, and a save checks that each one exists.
- **Reading leaves out the hidden tables,** and the row keeps them. That is what makes one that is shown again come back to its place, without `dining_tables.rs` knowing about the plan. A later save has only the visible ones, so its place can be used and is then forgotten.
- **A row that can't be read** counts as an empty plan, with its version, and is written to the log. Reservations go on with the list.
- *Alternative:* `x`, `y`, `width` and `height` in `dining_tables`. A plan would then be saved in two places, half of it at once.
- *Alternative:* a key in `settings`. It keeps no older plans, and that table is for small values.

### 4. API

| Request | Needs | Success |
|---|---|---|
| `GET /api/floor-plan` | app token | 200, the plan of §2 with its visible tables |
| `PUT /api/floor-plan` `{ version, blocks, tables }` | manager access | 200 `{ version }` |

- **The event is `floor_plan.changed`,** with empty data.
- **One new code,** `floor_plan_changed`, 409, in `ERROR_CODES`, `shared/error-codes.json` and `es.ts`. What the editor never sends (a block outside the grid, two tables on the same squares) is `bad_request`.
- **A save is one immediate transaction:** the limits, that the tables exist, and then the version. When the version is old but the last plan says the same, it answers with that plan's version, saves nothing and publishes nothing: that is a save whose answer was lost.
- **`PUT` is in `management_routes`,** so the PIN and the PIN-free mode need nothing new.
- **It doesn't say who saved it.** Administrar can be opened with nobody signed in, and the changes to the tables and the menu don't say it either.

### 5. One drawing, two uses

`PlanDrawing` draws the blocks, the walls and the openings. The form puts its tables on it, and the editor its pieces.

- **A layer of SVG** for walls, openings and floors, hidden from screen readers, with a `viewBox` in squares. **Everything with text or a click is HTML** on top, placed with `calc(var(--square) * x)`. Text then keeps the sizes of `DESIGN.md`, and focus and clicks work like in the rest of the app.
- **The size of a square** is only CSS: `clamp(1.5rem, 100cqw / columns, 2.5rem)`. A table of 2 by 2 is never under 3rem. If the plan is wider than its frame, the frame scrolls.
- **The form only shows what is drawn,** with one square around it, and two on the side of an entrance for its sign.
- **Walls are worked out, not stored.** `lib/planWalls.ts` takes each edge of a square on the sides of `room` and `service` blocks once, so a shared wall is one. It takes away those of the openings, and joins what is left into lines. The boundary of an `outdoor` block is a dashed line where there is no wall.
- *Alternative:* a `<canvas>`, or a library such as Konva. It needs its own focus, text and screen reader support, and it is a new dependency for some rectangles.

### 6. The look

It is an architect's drawing in the app's own colours, and not white lines on blue paper: blue already means *Reservada* and *Nuevo*, and the plan has to work in light and dark.

| Piece | Look |
|---|---|
| Walls | Thick line in the text colour |
| *Salón* | Card colour, its name in small muted text along the top wall |
| *Servicio* | Muted background, its name in the middle |
| *Aire libre* | Card colour, dashed boundary |
| *Objeto fijo* | Filled with the border colour, its name inside |
| *Entrada* | Open wall, with an arrow and the word *Entrada* outside it |
| *Puerta* | Open wall with the quarter circle of a door |
| *Ventana* | Two thin lines |
| *Paso abierto* | Nothing where the wall was |
| Table *sin reserva* | Card colour, border, name and seats |
| Chosen table | Teal border and soft teal, as in the list, with a check |
| Reserved table | Muted background with diagonal lines, its name and the time |

Whether this reads as a blueprint is decided with the drawings of the design project (tasks, group 1), before any code. What changes there is written here and in `DESIGN.md`.

### 7. The form

- **`TablePicker` keeps its frame:** the title, the warning, the hint, the seats that are missing and the error. The chips and the plan are what changes inside it. The chips move to `TableChips`, which the plan also uses for the tables without a place.
- **The state of each table** comes from `lib/planTables.ts`, a pure function of the day, the shift and what `tablesOf` gave: chosen, *sin reserva*, or reserved with its reservation. One that is in `free` is never reserved, also when the backend says that it is held by what this form sent (design §9 of `reservations`).
- **A table is the same checkbox as its chip.** A reserved one can have the focus but not be checked (`aria-disabled`), because it has something to say. Its label has its reservation.
- **The line below the plan** has the table that is pointed at, touched or has the focus: whole name, seats, and who has it. Its height is always the same, so nothing moves.
- **Tab goes by place,** from top to bottom and left to right.
- **The dialog gets wider with the plan** from 1024px on: 72rem at most, with the fields in a column of 24rem and the tables beside them. It is a grid over the same elements in the same order, so switching loses neither the focus nor what was typed. Under 1024px the plan is where the chips are. `FormDialog` only gains a `wide` prop.
- **The switch** is there when the plan has a visible table. `lib/tablesView.ts` remembers the choice, as `theme.ts` does.
- *Alternative:* the plan in a dialog of its own, over the form. It hides the number of people, the time and the seats that are missing while someone chooses.

### 8. The editor

- **In *Mesas*,** with the same switch. A bar has *Guardar plano*, *Deshacer* and *Descartar cambios*. The drawing is in a frame that scrolls. A panel at the right has what can be added, the tables without a place, and the fields of the chosen piece.
- **Edits are pure functions** in `lib/planEdits.ts`, from one plan to the next, or to nothing when it isn't allowed. `lib/planChecks.ts` has the rules of the backend. The mouse, the keyboard and the panel all go through both.
- **The draft is a reducer,** `lib/planDraft.ts`: the saved plan, the one on screen, and the ones before it for *Deshacer*. A drag is one step, and so is a name once its field is left.
- **It is in `PlanDraftProvider`,** above `Shell`, so it stays after *Volver a pedidos*. It is lost when the app closes, like a half-made order.
- **A room that becomes an *Objeto fijo*** loses its openings, because it has no walls. *Deshacer* brings them back.
- **A table that is hidden meanwhile** leaves the draft, so its place counts as empty.
- **Dragging is a hook of our own,** `usePieceDrag`: pointer events with capture, rounded to squares. It serves for moving, for resizing by a corner or a side, and for an opening along its wall.
  - *Alternative:* `dnd-kit`, which is already here for the lists. It moves an element onto a target, and here there are no targets: resizing and rounding would be ours anyway, and its keyboard mode asks to pick up a piece before it moves.
- **An opening is added from the panel of its room,** in the middle of the first side with space, and its side is changed there. Dragging moves it along that side.
- **A placed table** gets as many squares as its seats need along one side: half of them plus one, from 2 to 12, by 2. The first empty place is searched by rows, one square away from walls and other pieces. If there is none, it is searched again without that distance.
- **The example** is a *Salón* of 20 by 14 with its *Entrada*, and a *Cocina* of 8 by 6 beside it with a *Puerta*.
- **After `floor_plan_changed`,** or when `floor_plan.changed` arrives with changes on screen, a notice offers *Quedarme con el mío* and *Usar el guardado*. The first one saves with the new version. The other plan stays in the database.
- *Alternative:* save each change at once, as the order of the tables does. The receptionist would see a room half drawn, and there would be nothing to go back to.

### 9. Files

Limits for new code: 250 lines per file, 10 per function body and 3 parameters.

| | New | Changed |
|---|---|---|
| Backend | `migrations/0007_floor_plan.sql`; `src/floor_plan/`: `mod.rs` (types and errors), `checks.rs` (limits and overlaps), `openings.rs` (those of a side), `store.rs` (read and save); `src/api/floor_plan.rs`; `tests/floor_plan.rs`, `tests/floor_plan_save.rs`, `tests/floor_plan_http.rs`, `tests/restore_floor_plan.rs` | `src/lib.rs`, `src/db/migrations.rs`, `src/api/mod.rs`, `src/api/error.rs`, `tests/access_http.rs`, `shared/error-codes.json` |
| Frontend | `lib/`: `floorPlan.ts` (types and loading), `planChecks.ts`, `planWalls.ts`, `planEdits.ts`, `planPlacing.ts` (the first empty place), `planDraft.ts`, `planTables.ts`, `tablesView.ts`; `components/floor-plan/`: `PlanDrawing`, `Openings`, `ViewSwitch`; there too, for the form: `PlanPicker`, `PlanTable`; and for the editor: `PlanEditor`, `PlanPiece`, `PieceFields`, `AddPieces`, `UnplacedTables`, `PlanConflict`, `PlanDraftProvider`, `usePieceDrag`; `components/reservations/TableChips.tsx`; `test/fakeFloorPlan.ts` | `App.tsx`, `components/tables/TablesScreen.tsx`, `components/reservations/ReservationForm.tsx`, `components/reservations/TablePicker.tsx`, `components/ui/form.tsx` (one prop), `strings/es.ts`, `index.css` (the diagonal lines), `test/fakeBackend.ts` |

## Risks / Trade-offs

- [Nobody draws the plan, and the work is for nothing] → The example and the tables that place themselves in rows make a first plan in a few minutes. Before building, ask the restaurant whether they would use it.
- [The furniture is moved and nobody changes the plan] → The plan can say that a table is where it isn't, but never that it can be reserved when it can't. The list is always there.
- [The editor is the largest screen of the app, for something used once] → It is built after the form works with a plan written by hand (tasks, groups 3 and 4), so what the receptionist sees doesn't wait for it.
- [A restaurant with slanted walls] → They are drawn as steps. It is a drawing to find a table, not to build from.
- [40 tables in 528px on a small window] → The frame scrolls and brings the chosen one into view. The list has no such limit.
- [Rules of the shape in Rust and in TypeScript] → As with every limit of the app, the backend decides and the UI avoids asking for what will be refused. Both are tested with the same cases.
- [Dragging behaves differently in WebKitGTK, WebView2 and with a finger] → Pointer events are the same in the three. The hand checks go to docs/pending-checks.md.

## Migration Plan

- The migration only adds a table. The app opens without a plan, and the form is as it was until a manager draws one.
- The backend and the UI ship together, so no other client is affected.
- Rollback: the previous version refuses a newer database, as with every migration. Going back means restoring a backup from before the update.
