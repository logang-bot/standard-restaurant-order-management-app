# Tasks

> Planned, not started. Before group 1: compare the two modified requirements of this change (`reservations` and `access-control`) with the main specs, in case they changed since 2026-12-28.

## 1. The screens in the design project

- [ ] 1.1 Draw, in the design project in Claude and in light and dark: the form with the plan when it opens, with a time, with a table pointed at, with a large group, with a full dinner, with a table without a place, with a plan that doesn't fit, and at 800×600; *Mesas* with the switch, without a plan, with the example, with a room, an opening and a table chosen, with a piece where it can't be, with changes to save, and after a change in another window. Use a plan that looks like the restaurant. Join them in the *Prototype* board; verify that each state of the `floor-plan` spec that has a look of its own is there
- [ ] 1.2 Show them to the user, ask whether it reads as a blueprint, and write what changes into the specs and design of this change; verify that the user has accepted them before group 2 starts

## 2. The plan in the backend (`floor-plan`, `access-control`)

- [ ] 2.1 Write the migration as in design §3 and register it; verify with Rust tests: a database of the version before keeps its tables and reservations, the new table is empty, and a new database still counts as empty
- [ ] 2.2 Write the types and `checks.rs`; verify with Rust tests: each kind of block at its smallest and one square less, at the edge of the grid and one beyond, 40 and 41 blocks, names of 20 and 21 characters and of only spaces, rooms that touch and that overlap by one square, a fixed object in a room and on another one, and tables of 2 and 12 squares, of 1 and 13, touching, overlapping, on a fixed object and repeated
- [ ] 2.3 Write `openings.rs`; verify with Rust tests: each side, the first and last square of a side, one beyond, two that touch and that overlap, 20 and 21 in a block, one in a fixed object, and one of no squares
- [ ] 2.4 Write `store.rs`; verify with Rust tests: no plan, the first and the second with both rows kept, an old version refused, the same plan sent twice with one row, a table that doesn't exist, a hidden table left out and back in its place, one whose place was used meanwhile, one renamed and with other seats, and a row that can't be read
- [ ] 2.5 Add both routes with `floor_plan.changed`, `floor_plan_changed` and its Spanish text, and the entry in the lists of `tests/access_http.rs`; verify with Rust HTTP tests: status and body of each success and refusal, `manage_locked` without access, saved without a PIN in the PIN-free mode, read without a current user, and one event per saved plan and none for a refusal or a repeat
- [ ] 2.6 Write `restore_floor_plan.rs`; verify that a restored backup brings back the plan it had
- [ ] 2.7 Update docs/design.md §4 with the entity **Floor plan**; verify that it matches the `floor-plan` delta

## 3. The drawing (`floor-plan`)

- [ ] 3.1 Write `lib/floorPlan.ts` and `fakeFloorPlan.ts`; verify with Vitest: loaded, loaded again after the event and after a lost connection, and a failure
- [ ] 3.2 Write `lib/planWalls.ts`; verify with Vitest: one room, two that share a whole wall and part of one, an L with its passage, each kind of opening on each side, two openings on one wall, an opening on a shared wall from either room, a terrace alone and next to a room, and a fixed object without walls
- [ ] 3.3 Write `PlanDrawing` and `Openings` as in design §5 and §6; verify with React Testing Library tests: the names of the blocks, the part of the grid that is shown, and nothing of the drawing read by a screen reader; and with `src/theme.test.ts`: the contrast of every text on its background, in light and dark
- [ ] 3.4 Update DESIGN.md with the look of the plan; verify that it matches the code

## 4. The plan in the form of a reservation (`floor-plan`, `reservations`)

- [ ] 4.1 Write `lib/planTables.ts` and `lib/tablesView.ts`; verify with Vitest: *sin reserva*, chosen and reserved for lunch and for dinner, after midnight, *Cancelada* and *No vino*, the tables of the reservation that is being changed, those of one that was sent without an answer, two tables of one reservation, tables without a place, and the choice remembered, missing and without storage
- [ ] 4.2 Take `TableChips` out of `TablePicker`; verify that every existing test passes without being changed
- [ ] 4.3 Write `ViewSwitch`, `PlanPicker` and `PlanTable`, and the `wide` form; verify with React Testing Library tests: no switch without a plan, with only rooms and after a load that failed, the switch with tables chosen and fields half typed, the focus still on it, before there is a time, each scenario of *Reserved tables on the plan*, *Who has a reserved table* and *Choose tables on the plan* with the mouse and the keyboard, a reserved table that isn't chosen with a click or with the space bar, the suggested table on the plan and below it, and the plan and the tables changed in another window
- [ ] 4.4 Check it in the app with a plan written by hand in the database, at 1366×768, 1920×1080 and 800×600, in light and dark; verify that a drawing of 24 by 16 squares is all in view at 1366×768, that a larger one scrolls in its frame, that nothing scrolls sideways, and that long names are written whole below
- [ ] 4.5 Update docs/design.md §5.7 and DESIGN.md with the switch, the plan and the wide form; verify that they match the code

## 5. Edits of the plan, without a page (`floor-plan`)

- [ ] 5.1 Write `lib/planChecks.ts`; verify with Vitest, with the same cases as tasks 2.2 and 2.3
- [ ] 5.2 Write `lib/planEdits.ts`: add, move, resize, turn, rename, change the kind and take out; verify with Vitest: each scenario of *A room keeps what it has*, each edit against another piece and against the edge of the grid, a table turned where it doesn't fit, a room that becomes a fixed object with its openings gone, and openings moved along their wall and to another side
- [ ] 5.3 Write `lib/planPlacing.ts`; verify with Vitest: tables of 1, 2, 4, 8 and 50 seats, three in a row, the next row, around a fixed object, a room where they only fit without distance, no space, only a terrace, and nothing in a *Servicio*
- [ ] 5.4 Write `lib/planDraft.ts`; verify with Vitest: undone step by step to the saved plan, a drag and a name as one step each, nothing to undo after saving, discarded, a table hidden and one created meanwhile, and another plan saved with and without changes on screen

## 6. The editor in *Mesas* (`floor-plan`)

- [ ] 6.1 Write `PlanDraftProvider`, `PlanEditor` and the switch of `TablesScreen`; verify with React Testing Library tests: no switch without tables, no plan yet, the example, saved with one request, a double click, *Guardar plano* and *Deshacer* that can't be used without changes, discarded after a confirmation, and the drawing still there after another section, after *Volver a pedidos* and after the lock
- [ ] 6.2 Write `PlanPiece` and `usePieceDrag`; verify with React Testing Library tests: moved and resized by whole squares, left where it can't be, Esc while dragging, the pointer lost while dragging, a room with its tables, and an opening along its wall
- [ ] 6.3 Add the keyboard; verify with React Testing Library tests: each scenario of *Draw with the keyboard*, the size with Shift, Supr with the focus on the next piece, and what a screen reader is told
- [ ] 6.4 Write `AddPieces`, `PieceFields` and `UnplacedTables`; verify with React Testing Library tests: each kind added, a name at its limit, the kind changed, each opening on each side, a side without space, a table turned and taken out, and each scenario of *Place the tables*
- [ ] 6.5 Handle what goes wrong with `PlanConflict`; verify with React Testing Library tests: a refusal with each of its two choices, a change that arrives with and without changes on screen, no answer and then the same drawing, and locked access asking for the PIN with the drawing kept
- [ ] 6.6 Update docs/design.md §5.5 and DESIGN.md with the editor; verify that they match the code

## 7. Integration check

- [ ] 7.1 Run `cargo test`, `npm test`, `npm run lint` and `openspec validate floor-plan --strict`; verify that all pass
- [ ] 7.2 Run the packaged app on Linux with a copy of a data folder that has tables and reservations: draw a restaurant with a room in the shape of an L, a kitchen, a bar, a terrace and 15 tables, reserve two tables together on the plan, look at a reserved one, move a table and check it in the form, hide one and show it again; close and open the app; verify that each does what its spec says and that nothing from before is missing
- [ ] 7.3 In the same run, at 1366×768 and 800×600, in light and dark, with only the keyboard and with reduced motion: the form and the editor; verify that everything can be reached
- [ ] 7.4 Take a backup, change the plan, restore it, and verify that the plan of the backup is back
- [ ] 7.5 Update docs/pending-checks.md with the hand checks for Windows (dragging, and the size at 125% and 150% scale), for a touch screen (dragging without scrolling the frame, touching a reserved table) and for a screen reader; verify that nothing skipped in this change is missing from it

## Workflow follow-up

- Before starting, ask the restaurant whether they would use the plan and whether its tables are in one room or in several.
- Draw the restaurant's real plan with them, and see whether something is missing.
- Archive the change once it is accepted, which adds `floor-plan` to the main specs.
- If they like it, a later change can show the plan in *Reservas* for a whole lunch or dinner.
