# Tasks

## 1. Errors with data and the current user in the backend (`local-api`, `access-control`)

- [x] 1.1 Give `ApiError::Rule` an optional `data`, left out of the body when there is none; verify with Rust tests: an error with data has it next to `code` and `message`, and every other error has no `data` key
- [x] 1.2 Add the nine error codes of design §2 to `ERROR_CODES`, `shared/error-codes.json` and `es.ts`, with their Spanish texts; verify that the existing tests that keep the three in step pass
- [x] 1.3 Add the `CurrentUser` extractor, which reads `X-Session` and refuses with `session_required`; verify with Rust tests on a probe route: no header, an unknown one, a deactivated employee, a signed-out one, a receptionist and a manager, each also in the PIN-free mode
- [x] 1.4 Add a UTC time to `Clock`, taken from the same reading as the business day; verify with Rust tests: a set local time gives the matching UTC time, also at 03:59 and 04:00

## 2. Registering an order (`orders`)

- [x] 2.1 Add `0005_orders.sql` as in design §1; verify with Rust tests: a schema 4 database with a menu and employees keeps its data and becomes schema 5, the new tables are empty, a database with only settings still counts as empty and one with an order doesn't, and each CHECK refuses what it should
- [x] 2.2 Write `orders::register` with the content rules, copied names and prices, the total, and the event with the employee; verify with Rust tests: each limit on both sides, trimmed texts, a dish twice, an unknown service, a price or name changed later leaves the order as it was, `order_total_changed`, and that no refusal saves anything
- [x] 2.3 Assign the daily number in the same transaction; verify with Rust tests: 1 and 2 on a new day, 23:50 and 00:30 on the same day, 03:59 and 04:00 on different ones, 20 parallel registrations without gaps or repeats, and no number used by a refusal
- [x] 2.4 Handle a repeated key before the other checks; verify with Rust tests: the same request twice, in sequence and in parallel, gives one order; it does so also after the dish sold out, after its price changed and after the order was edited; other content gives `order_key_used` with the order; a malformed key is `bad_request`
- [x] 2.5 Refuse hidden and sold-out dishes; verify with Rust tests: hidden, in a hidden category, sold out today, sold out on the previous business day (accepted), and an unknown dish (`menu_entry_not_found`)
- [x] 2.6 Add the duplicate check and `confirmedDuplicateId`; verify with Rust tests: same dishes in another order, notes and service ignored, another quantity or an extra dish, a name with other case and accents, dishes win when both match, the newest is reported, exactly at the window and just before it, across 04:00, undone and cancelled orders ignored, an order from the future, a confirmed one passes with older ones, and a newer one is refused again
- [x] 2.7 Extend the crash test: a process killed while registering leaves the whole order or none of it; verify that `backend/tests/crash.rs` passes

## 3. Undo, edit and read (`orders`)

- [x] 3.1 Write `orders::undo`; verify with Rust tests: the order keeps its number and lines, the next one gets the following number, 30 and 31 seconds, an edited order, every status but *Nuevo* (set in the database), twice in a row with one event, and an unknown order
- [x] 3.2 Write `orders::edit` with a new version of the lines; verify with Rust tests: name, service, notes, quantities, dishes added and removed; number, day, time and author kept, also after 04:00; the old lines still in the database; no change gives no version and no event
- [x] 3.3 Refuse an edit in every status but *Nuevo* and one from an older version; verify with Rust tests: each status set in the database gives `order_not_editable`, a stale version gives `order_changed`, two parallel edits save one, and nothing changes after a refusal
- [x] 3.4 Apply prices and availability when editing; verify with Rust tests: a dish of the order keeps its price and name, an added one gets today's, one removed and added again in a later edit gets today's, and a sold-out or hidden one can stay or go down but not up
- [x] 3.5 Write the list for `GET /api/orders`; verify with Rust tests: newest first, undone ones included, other days left out, the previous day's within the window included and then not, the current version's lines in order, and the author's current name after a rename and a deactivation

## 4. Routes, setting and sold out (`orders`, `restaurant-settings`, `menu-catalog`, `access-control`)

- [x] 4.1 Add the order routes and `orders.changed`; verify with Rust HTTP tests: status and body of each success and refusal in design §2, 201 and then 200 for a repeated key, one event per saved change and none for a refusal, a repeat or an edit without changes, and reading without a current user
- [x] 4.2 Add the duplicate window: 15 when missing or unreadable, 1 to 60 when saved, behind manager access; verify with Rust tests: the limits, the check and the list following the new value, `manage_locked` without access, `orders.changed`, and the value of the backup after a restore
- [x] 4.3 Add `PUT /api/menu/items/{id}/sold-out`; verify with Rust HTTP tests: a receptionist without manager access marks and unmarks, no user is refused, other fields in the body change nothing, `menu.changed` is published, and `PATCH` is still refused without access
- [x] 4.4 Add the new management route to the lists in `backend/tests/access_http.rs`; verify that it passes with `PUT /api/orders/settings` under the routes that are free in the PIN-free mode
- [x] 4.5 Extend `log_secrets.rs`: the session header of a registration never reaches the log at the most detailed level; verify that it passes

## 5. State of the order view (`order-entry`, `access-control`)

- [x] 5.1 Add `data` to `ApiError` in `src/lib/api.ts`, and one listener for `manage_locked` and `session_required`; the second drops the current user; verify with Vitest: `data` reaches the caller, and after `session_required` *¿Quién está atendiendo?* appears
- [x] 5.2 Write `src/lib/draft.ts`: add, remove, note, name, service, limits, the stack, *Vaciar* and its undo, and turning a draft into an edit; verify with Vitest for each, including a key that stays until it is saved, a quantity of 99, 50 lines, an empty draft not being kept underneath, and three levels coming back in order
- [x] 5.3 Write `src/lib/orders.ts` with the live list, following `useLiveMenu`; extend `fakeBackend.ts` with orders; verify with Vitest: reload on `orders.changed`, `business_day.changed`, reconnection and *Reintentar*, late answers dropped, and a failed load kept apart from an empty day
- [x] 5.4 Add `DraftProvider` above the switch to Administrar; verify with React Testing Library tests: the draft and one set aside survive Administrar, a lock and another user signing in, and the hidden screen, and the order is sent with the session of whoever is there

## 6. Menu and search (`order-entry`)

- [x] 6.1 Add the tile and bar colours to `index.css` for light and dark, and to DESIGN.md; verify that `theme.test.ts` covers the contrast of each pair and `rawColors.test.ts` passes
- [x] 6.2 Write `fitTiles` in `src/lib/tiles.ts`; verify with Vitest: 1, 3, 12 and 60 dishes in the space left at 1366×768 and 800×600, the minimums with a larger root font, columns never above 8, and scrolling only when the smallest doesn't fit
- [x] 6.3 Write the pills and tiles; verify with React Testing Library tests: *Populares* first, or absent with the first category selected; hidden dishes and empty categories left out; category order; the category named in *Populares* and in a search; the count in the bar; *Agotado*; and the selected category disappearing
- [x] 6.4 Write typing to search; verify with React Testing Library tests: typing with the focus on the page and on a tile, case and accents, Esc, a new search after adding a dish, and no search from a field, a dialog, a PIN pad, the hidden screen, with Ctrl or with space
- [x] 6.5 Write the states without results, without dishes and without data; verify with React Testing Library tests: the search text used as the customer's name with the focus there, the hint to *Administrar → Productos*, and *Reintentar* for the menu
- [x] 6.6 Write the sold-out dialog for a tile; verify with React Testing Library tests: right-click, press and hold without adding the dish, moving the finger cancels, Shift+F10, one dialog when both events arrive, the line removed from the bar with its warning, available again, a receptionist without a PIN, and an error that keeps the dialog

## 7. Order bar and registering (`order-entry`)

- [x] 7.1 Write the bar with its lines, − and +, name, *Para comer aquí* / *Para llevar* and the total; verify with React Testing Library tests: *3 productos* and *Registrar · Bs 76,50*, the last one removed, 99 with + disabled, the empty bar, a price changed in another window, and *Para comer aquí* back after registering
- [x] 7.2 Write the note popover; verify with React Testing Library tests: written and suggested, changed, removed, 80 characters, and Esc leaves it as it was and gives the focus back
- [x] 7.3 Write *Registrar*; verify with React Testing Library tests: by click and with Enter, a missing name, a double click sends one request, the bar inert while saving, the card highlighted, the message, and the name field without the focus afterwards
- [x] 7.4 Handle each refusal as in design §10; verify with React Testing Library tests: one per row of that table, with the same key after a failed connection and the bar intact each time
- [x] 7.5 Mark lines that stopped being available and block *Registrar*; verify with React Testing Library tests: sold out and hidden in another window, removed and possible again
- [x] 7.6 Write the duplicate dialog; verify with React Testing Library tests: both texts, the focus on *Ver pedido existente*, that order highlighted and the bar intact, *Registrar de todos modos* sending the ID, a second and newer match, and Esc
- [x] 7.7 Write *Vaciar*; verify with React Testing Library tests: it isn't offered for an empty bar or an edit, everything comes back with *Deshacer* and the order set aside takes its turn

## 8. Today's orders, undo and editing (`order-entry`)

- [x] 8.1 Write *Pedidos de hoy* with its cards; verify with React Testing Library tests: newest first, each datum of a card, the five statuses, an undone one, no orders, a failed load with *Reintentar* while registering still works, times that move on, and an order of the previous day with its date until the window ends
- [x] 8.2 Write the notices above the bar with *Deshacer pedido*; verify with React Testing Library tests: gone after 8 seconds, after leaving the view, and when the order is edited or moves on; a toast doesn't replace it; seconds with reduced motion; one announcement for screen readers; and a failed undo
- [x] 8.3 Put an undone order back in the bar; verify with React Testing Library tests: name, dishes, notes and service, a new key, an order already begun set aside and back afterwards, and registering again without a warning
- [x] 8.4 Write *Editar*; verify with React Testing Library tests: only on *Nuevo* cards and not while another is being edited, *Guardar cambios*, *Descartar*, the last dish removed, an order set aside and back, and a sold-out dish that can't go up
- [x] 8.5 React to an order that changes while it is edited; verify with React Testing Library tests: moved to *Preparando*, edited in another window, and one's own save not shown as somebody else's

## 9. Ajustes (`restaurant-settings`)

- [x] 9.1 Add the duplicate window to *Ajustes* with its own *Guardar*; verify with React Testing Library tests: the value shown, saved without touching other unsaved settings, 0, 61, 1,5 and empty refused at the field, and locked access asking for the PIN
- [x] 9.2 Update docs/design.md: §4 with dine-in or takeaway and the undone mark, §5.2 and §5.4 with the departures in proposal.md, §10.2 with that question closed; verify that it no longer contradicts the specs of this change

## 10. Integration check

- [x] 10.1 Run `npm test`, `npm run lint` and `openspec validate order-registration --strict`; verify that all pass
- [x] 10.2 Run the packaged app on Linux with a test data folder at 1366×768 and 800×600, in light and dark: register, get a duplicate warning, undo, correct and register, edit, set an order aside, empty the bar, and mark a dish sold out; verify that each does what its spec says and that nothing is cut or scrolls sideways
- [x] 10.3 In the same run, with PIN login on and a lock of 1 minute, leave an order half made and sign in as someone else; then do the same with the hidden screen; verify that the order is still there and carries the name of who registered it
- [x] 10.4 Do the reduced-motion check of docs/pending-checks.md section 5 on Linux, with *Deshacer pedido* included; verify that nothing moves and the seconds count down, and turn the animations back on
- [x] 10.5 Update docs/pending-checks.md: mark what this change closes, and add the hand checks for Windows (press and hold on a touch screen, reduced motion, typing to search with a Spanish keyboard) and that this change goes to the restaurant together with `order-queue`; verify that nothing skipped in this change is missing from it

## 11. Fixes after the code review (`order-entry`)

- [x] 11.1 Ignore the second click of a double click on *Registrar*, *Guardar cambios*, *Vaciar* and *Descartar*, and on whatever is behind a dialog or message that closed; keep the duplicate warning open with a click outside; verify with React Testing Library tests: an order set aside is neither sent nor emptied, a refused one isn't sent again, no dish is added, and two taps on a dish still add 2
- [x] 11.2 Let a failed undo be tried again, count its time from the registration, and refuse to register while it is on its way; verify with React Testing Library tests: no connection, no current user, a lost answer, a final refusal, the limit of 30 seconds, and an edit discarded within the 8 seconds and after them
- [x] 11.3 Give the focus back after a failed save, and keep what was typed or chosen while saving; verify with React Testing Library tests, with a `focus()` that respects `inert` as browsers do
- [x] 11.4 Repeat 11.1 to 11.3 by hand in the packaged app on Linux, with real double clicks; verify that each does what its spec says

## 12. Fixes after the design audit (`order-entry`)

- [x] 12.1 Keep a note that is still open when something else is clicked; verify with React Testing Library tests: sent by *Registrar*, kept by a tap on a dish, back after *Vaciar* and *Deshacer*, not given to another order by *Editar*, and the focus left in the field that was clicked
- [x] 12.2 Say what keeps an order from being saved and how many lines are out of view, and bring the line into view; verify with tests of `outOfView` and of the bar, for a new order and an edit
- [x] 12.3 Say what to do when the backend can't be reached, that an order set aside comes back, and which one did; verify with React Testing Library tests for registering, saving, undoing, emptying and discarding
- [x] 12.4 Keep the size of the cards while an order is saved or edited; verify with a React Testing Library test
- [x] 12.5 Make the bar's controls 2.5rem high, its text readable when an edit is refused, *Agotado* easy to find, and the search fit next to the pills; verify by rendering the view at 1366×768, 1366×688, 1920×1080 and 800×600, that nothing is cut or scrolls sideways
- [ ] 12.6 Repeat 12.1 to 12.5 by hand in the packaged app; verify that each does what its spec says

## Workflow follow-up

- Review the change, for example with `/code-review`, and commit when asked.
- Archive the change once it is accepted, which adds `orders` and `order-entry` to the main specs.
- Propose `order-queue` next: status moves, grouping, search and cancelling.
