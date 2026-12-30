# Tasks

## 1. The rules of the look

- [x] 1.1 Update DESIGN.md: **Motion** (dialogs from and into their button in 360 and 240 ms, the menu that glides in 420), **Order bar**, **Ticket dialog** with the printer and its colours, and UX-04 for the 2.2 s of the printer; verify that nothing in it contradicts the deltas

## 2. Dialogs (`app-shell`)

- [x] 2.1 Write `lib/pressOrigin.ts` and install it in `main.tsx`; verify with Vitest: the control under the pointer, the one with the focus for Enter, Space and the menu key, none after a press outside a control or after 1.5 s, the place it has now if it moved, and the last one it had if it is gone
- [x] 2.2 Write `useDialogZoom` as in design §1 and use it in `ui/dialog.tsx`; verify with React Testing Library tests: from its button, from the middle, back into it, a copy that is inert, without role and removed at the end, the scroll kept, one dialog after another, `StrictMode`, and reduced motion
- [x] 2.3 Verify with a test of *Reservas* that *Nueva reserva* and its form do the same, and with a lint rule that no other file uses the `Dialog` of `radix-ui`

## 3. The menu makes room (`order-entry`)

- [x] 3.1 Write `lib/glide.ts` and `Glide` as in design §2 and use them in the order view; verify with React Testing Library tests: tiles, categories and search from where they were when the bar appears and when it goes away, nothing on another dish, on a resize or with reduced motion, and every test of `sameSpot.test.tsx` as it was
- [x] 3.2 Fit the tiles in the same update as the bar; verify with a test that the glide aims at tiles that are already fitted

## 4. The ticket (`tickets`)

- [x] 4.1 Add `POST /api/orders/{id}/ticket/pdf/download`; verify with Rust HTTP tests: the same bytes as the saved file, `application/pdf`, one event with who made it, `session_required` and `order_not_found` without an event
- [x] 4.2 Offer *Generar PDF* everywhere; verify with React Testing Library tests: downloaded with its name in a browser, saved with the system's dialog in the desktop app, a double click, a refusal said in the dialog, and nobody working
- [x] 4.3 Add *Imprimir* and its printer as in design §4, with the colours in the theme; verify with React Testing Library tests: the text at the end and never *impreso*, a double click, closing meanwhile, again after it ends, nothing sent to the backend, and reduced motion; and the contrast of the printer in `theme.test.ts`
- [x] 4.4 Update docs/design.md §5.6, §8, §9 and §10.6; verify that it matches the three deltas

## 5. Integration check

- [x] 5.1 Run `npm test`, `npm run lint` and `openspec validate ticket-and-motion-fixes --strict`; verify that all pass
- [x] 5.2 In off-screen WebKitGTK with throwaway data, at 1366×768, 1024×768 and 800×600, in light and dark, with 3, 12 and 40 dishes, take frames of the three animations; verify that nothing is cut, stretched too much or left behind, and that nothing moves with reduced motion
- [x] 5.3 In the packaged app on a hidden display, measure the frames of a dialog over a full menu; verify that none takes more than 34 ms, or start the blur after the zoom
- [x] 5.4 Update docs/pending-checks.md: close what this change fixes, extend the check of reduced motion, and add the ones for Windows; verify that every task left open here is in it

## Workflow follow-up

- Archive the change, which brings its deltas into the specs, and commit when asked.
