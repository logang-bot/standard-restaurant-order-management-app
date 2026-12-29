# Tasks

> Started on 2026-12-28. Nothing in the backend changes, so there are no Rust tasks. After each group the whole app works and every test passes.

## 1. Before any code

- [ ] 1.1 Show the restaurant the new look in the design project, with an order made from start to end in the board *Prototype*, in light and dark; verify that they accept it, and write in docs/design.md §10.6 the date and what they asked to change. If they don't, stop here. *(2026-12-28: the owner of the product decided to build it before showing it. This stays open, and is in docs/pending-checks.md.)*
- [x] 1.2 Read the drawings again (`ds/elegant/pilot.css`, `Main`, `PanelTicket`, `BarStrip`, `Header`) and compare them with design §2, §3 and §4; verify that each difference is either in the design and the specs of this change, or listed there as left out with its reason
- [x] 1.3 Compare the modified requirements of this change with the main specs, in case they changed since 2026-12-28; verify with `openspec validate ui-redesign --strict`

## 2. The look: brief, fonts, colours and controls (`app-shell`)

- [x] 2.1 Rewrite `DESIGN.md` for Elegante as in design §1 and §2: personality, tokens block, colours, weights, relaxed rules and what each piece looks like, without the parts that later groups write; verify that the values are those of the design, and that no "Nítido" or "teal" is left except as a record
- [x] 2.2 Split `src/index.css`, `ui/form.tsx`, `SettingsScreen.tsx` and `ItemsScreen.tsx` as in design §9, without changing anything else; verify that every test passes, changed only where one reads the styles from the disk, and that `npm run build` makes the same CSS rules as before
- [x] 2.3 Replace Inter with Jost and Cormorant Garamond, with the type scale, the radii and the shadows of design §1; verify with Vitest that `font-serif` asks for lining figures and that the radii are those of the brief, and after `npm run build` that `dist/assets` has both fonts, that nothing in `dist` has `fonts.googleapis.com` or `fonts.gstatic.com`, and that `tauri.conf.json` didn't change
- [x] 2.4 Put the colours of design §2 in `styles/theme.css`, with `gold`, `choice`, `soft`, `wash`, `entry` and `glass` as utilities, and take out `primary-foreground`; verify with `src/theme.test.ts` in both themes: every pair of today, each stop of a gradient against the text on it, the text of a dialog on the glass over black and over white, name, price and category on a tile of each of the eight colours at its darkest point, and `gold-edge`, the star and the switch at 3:1 or more
- [x] 2.5 Restyle `Button`, `Input`, `Textarea`, `SearchField`, `Switch`, `PILL`, the popovers, `actions-menu` and the messages; verify that the tests of the controls pass, and with a new one that no component uses `font-bold` or `font-extrabold` except the paper of the ticket
- [x] 2.6 Restyle `Dialog` and `FormDialog`: glass, a centred 19px title, a 14px description, and the buttons one above the other with the main one first; verify with React Testing Library tests that the focus, Tab, Esc and giving the focus back are as before, that Tab goes through the buttons in the order they are seen, and that an error in a dialog is not 14px
- [x] 2.7 Measure a dialog that opens and closes over a full order view, in a release build on Linux at 1920×1080; verify that no frame of its 360ms takes more than 34ms, or apply the next step of design §6 and write in the design which one was needed

## 3. The header (`app-shell`)

- [x] 3.1 Rebuild `Header` as in design §7, with `ThemeToggle`, `UserMenu` and `ReservationsButton`; verify with React Testing Library tests the order of Tab, the setup without *Reservas*, *Administrar* or a user, and the number of *Reservas* for a screen reader; and in WebKit at 800, 1024, 1280, 1366 and 1920px, with both warnings and a name of 40 letters: every button in reach, nothing on top of the title and no sideways scrolling
- [x] 3.2 Update `DESIGN.md` with the header; verify that it matches the code

## 4. The order view, without changing what it does (`order-entry`, `order-queue`)

- [x] 4.1 Split `OrderView.tsx` and `OrderBar.tsx` as in design §9; verify that every test passes without being changed
- [x] 4.2 Restyle the pills, the tiles and the empty states, with names of 20 and 24px and a line height of 1.1; verify in WebKit that a name of two lines isn't cut in the smallest tile, at 1366 and at 1920px, and that a sold-out dish, one in the bar and one with the focus can be told apart in both themes
- [x] 4.3 Restyle *Pedidos de hoy*: its title at 22px next to the count, the cards, the statuses, *Siguiente*, the next step, *Terminados*, and the dialogs to cancel, of a duplicate and of a sold-out dish; verify that the tests of the queue pass and that each state drawn in the page *Orders* looks like its drawing, in light and dark
- [x] 4.4 Update `DESIGN.md` with the tiles and the queue; verify that it matches the code

## 5. The order bar (`order-entry`)

- [x] 5.1 Write `OrderArea` and the grid of the view as in design §4; verify with React Testing Library tests each scenario of *The order bar appears with the order* and of *Nothing added*, plus: an order that comes back after a lock, *Deshacer* after *Vaciar* with only a name, the name marked as missing, and *Para llevar* that isn't kept when the bar closes
- [x] 5.2 Restyle the form in its three arrangements, with its lines, notes, *Editando*, the order that waits, what blocks it and a conflict; verify with the existing tests of the bar that lines out of view, saving and errors are as before, and in WebKit that the bar is whole at 800×600 with 1 and with 12 dishes and a two-line message above
- [x] 5.3 Write `useSameSpot`; verify with React Testing Library tests each scenario of *Taps while the tiles move*, plus: a tap after one second, one 9px away, a double click, the name field under the pointer not taking the focus, 99 of a dish, and the bar opened by *Editar*
- [x] 5.4 Write `OrderHint`; verify with React Testing Library tests each scenario of *Hints without the bar*, plus a search with results and one without
- [x] 5.5 Check in WebKit at 1280 and 1279px, and from one to the other while a name is being typed; verify that nothing is lost, that the tiles are fitted once when the bar opens, and that 12 dishes are in view at 1366×768 with the bar open
- [x] 5.6 Update docs/design.md §5.2, with its sketch, and §8, and `DESIGN.md` with the bar; verify that they match the specs and the code

## 6. Administrar (`app-shell`)

- [x] 6.1 Write `ManageNav` with a Lucide icon for each section and the mark that slides; verify with React Testing Library tests that the sections, `aria-current` and *Volver a pedidos* are as before, and that the icons aren't read by a screen reader
- [x] 6.2 Restyle `ScreenHeading`, the tables, the empty states and the seven sections with their forms, the tables that are dragged and the switches; verify that their tests pass, that *Productos* shows the colour of each category, and that each state drawn in the page *Administrar* looks like its drawing, in light and dark
- [x] 6.3 Update `DESIGN.md` with Administrar; verify that it matches the code

## 7. Reservas

- [x] 7.1 Restyle the day, the search, the form, the calendar and the hours of a day; verify that their tests pass and that each state drawn in the page *Reservas* looks like its drawing, in light and dark
- [x] 7.2 Check at 1366×768 and 800×600 a day with 20 reservations and the form with 15 tables; verify that nothing is cut and nothing scrolls sideways
- [x] 7.3 Update `DESIGN.md` with Reservas; verify that it matches the code

## 8. Entry, locks, setup and the ticket

- [x] 8.1 Put the background of the entry screens under *¿Quién está atendiendo?*, below the header, and restyle its card; verify with React Testing Library tests that the header stays in the page and the order view keeps its search behind, and in WebKit that the header isn't covered, also with the PIN pad open and in a window of 800×600
- [x] 8.2 Restyle the PIN pad, its results, the recovery code and the form to recover it; verify that their tests pass, and that all of the pad is in view at 800×600 and at 1366×768
- [x] 8.3 Restyle the setup, the hidden screen, the startup error, the restored-data notice and *Restaurando…*; verify that their tests pass and that each looks like its drawing, in light and dark
- [x] 8.4 Restyle the ticket dialog and *Talonarios* around the paper; verify that the paper is the same as before, line by line, and that a saved PDF is identical to one from before this change
- [x] 8.5 Update `DESIGN.md` with these screens, and `README.md` if it mentions the look; verify that they match the code

## 9. Integration check

- [x] 9.1 Run `cargo test`, `npm test`, `npm run lint`, `npm run build` and `openspec validate ui-redesign --strict`; verify that all pass
- [x] 9.2 Run the design audit on `src/` against the new `DESIGN.md`; verify that every finding is fixed or listed with the reason it was left
- [x] 9.3 Run the packaged app on Linux with a copy of a data folder: two quick taps on the first dish, an order from start to end, *Deshacer pedido*, *Editar* with another order half made, one started from a reservation, a dish sold out from its tile, a change in each section of Administrar, a lock and a ticket saved; verify that each does what its spec says
- [x] 9.4 Repeat the order and a reservation with only the keyboard, and with reduced motion; verify that the focus is always in view and that nothing moves
- [x] 9.5 Compare every screen at 1366×768, 1920×1080, 1280×800, 1024×768 and 800×600, in light and dark, with its drawing; verify that each difference is fixed or is in design §2 or §3
- [x] 9.6 Update docs/pending-checks.md: the fonts and the text of section 6 for the new look, and new checks for Windows and for the restaurant's laptop (the blur of the dialogs, the small text read from where the receptionist stands, two quick taps on a touch screen); verify that nothing skipped in this change is missing from it

## Workflow follow-up

- Archive the change once it is accepted, which updates `order-entry` and `app-shell` in the main specs.
- `floor-plan` goes next: compare its design with the new form, dialog and *Mesas* before starting it.
- A photo for *¿Quién está atendiendo?*, if the restaurant wants one, is a change of its own.
