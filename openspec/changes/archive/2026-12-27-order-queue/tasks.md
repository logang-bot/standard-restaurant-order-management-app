# Tasks

## 1. Moving, undoing and cancelling in the backend (`orders`)

- [x] 1.1 Add `cancelReason` and `finishedAt` to the order, as in design §1; verify with Rust tests: both `null` for an order in progress, and an undone one has a time and no reason
- [x] 1.2 Write the change of status of design §3 with its event; verify with Rust tests: the three steps with their `finishedAt`, every other pair of statuses refused with `order_status_changed`, `new` and `cancelled` as a target refused, the status it already has accepted without an event, two at the same time with one event, an order of the previous business day, an unknown order, and nothing changed after a refusal
- [x] 1.3 Write the undo of a move of design §4; verify with Rust tests: each of the three moves goes back, 30 and 31 seconds, moved on meanwhile, cancelled since, only one step back, the same undo twice with one event, never moved, and an order that is *Nuevo* again can be edited and its registration undone within its 30 seconds
- [x] 1.4 Write the cancellation of design §5; verify with Rust tests: from each of the three active statuses, with the number and lines kept; reasons of 0, 1, 80 and 81 characters and of only spaces; a delivered one, an undone one and one cancelled with another reason refused; the same reason again accepted without an event; ignored by the duplicate check; and not undoable, editable or movable afterwards
- [x] 1.5 Check the history; verify with a Rust test: an order registered, moved, moved back, edited and cancelled by two employees has the five events with who, when, and the status before and after

## 2. Search, setting and routes in the backend (`orders`, `restaurant-settings`, `access-control`)

- [x] 2.1 Write the search of design §6; verify with Rust tests: a number on several days with today's first, also just after 04:00; `12` doesn't find #1 or #112; a number inside a name, and only the number with `#`; case, accents and part of a name; undone and cancelled ones found; `%`, `_` and a lone `#`; a number too long for an integer; 50 and 51 matches; and an empty text refused
- [x] 2.2 Add the queue order to the settings; verify with Rust tests: `ready_first` when missing or unknown, and each value saved and read
- [x] 2.3 Add the four routes, the error code with its Spanish text, the new text of `order_undo_expired`, and the two optional settings; verify with Rust HTTP tests: status and body of each success and refusal in design §2, one `orders.changed` per saved change and none for a refusal or a repeat, `session_required` for the three changes and not for the search, a search without `text`, and one setting saved without changing the other
- [x] 2.4 Extend the restore test of the duplicate window with the queue order, and `backend/tests/access_http.rs` with a body that has it; verify that both pass
- [x] 2.5 Extend `log_secrets.rs`: the text of a search never reaches the log at the most detailed level; verify that it passes
- [x] 2.6 Update docs/design.md §4: when an order that moved can be undone and for how long, the reason of a cancellation, and that a number also finds names; verify that it doesn't contradict the `orders` delta

## 3. State in the window (`order-queue`)

- [x] 3.1 Add the new fields to `src/lib/orders.ts` and the four routes to `fakeBackend.ts`; an order of another day isn't added to the list of today; verify with Vitest in `orders.test.tsx`
- [x] 3.2 Write `queueOf` in `src/lib/queue.ts`; verify with Vitest: both queue orders, the oldest first, the next one in each of the three cases and with none, finished 9 and 11 minutes ago, one finished in the future, the last finished first, and orders of the day before within the duplicate window and outside it
- [x] 3.3 Write `useOrderSearch` as in design §12; verify with Vitest: one request after several characters, a late answer dropped, asked again on each event, a failure kept apart from no results, and the last results kept meanwhile

## 4. The queue (`order-queue`, `order-entry`)

- [x] 4.1 Show the groups, *Siguiente*, *Terminados* and the message without orders in progress; verify with React Testing Library tests: the order of the cards with each setting, one *Siguiente*, a finished order leaving after 10 minutes without any event, a reason, an undone order, an order just registered in its place, a new business day, and a day whose orders all finished
- [x] 4.2 Write `useSlide` and the mark for a new status as in design §13, and make `animate-card-in` keep its height; verify with React Testing Library tests with a stubbed `animate`: slid when it moves, not on the first render, on scrolling, while searching or with reduced motion; the mark only after a change; and the copy of a card that left is hidden from screen readers and gone afterwards
- [x] 4.3 Update docs/design.md §5.2 and §5.3 and DESIGN.md (card actions, *Siguiente*, finished cards, the notice of 5 seconds, a new card's motion); verify that neither contradicts the specs of this change

## 5. Next step and undo (`order-queue`)

- [x] 5.1 Write `useMoves` and the next-step button; verify with React Testing Library tests: the three steps with their texts, no button on a finished order, a double click sends one request, also when another card is under the pointer; two cards at once; the button busy and with the focus; and each row of the table in design §8
- [x] 5.2 Give each notice its own time and add the one for a move; verify with React Testing Library tests: 5 seconds, seconds shown with reduced motion, a newer move replaces it, *Deshacer pedido* and *Vaciar* don't, both undos work side by side, gone after a change in another window or leaving the view, offered again after a failed connection but not beyond 30 seconds, and *Editar* is back on an order that is *Nuevo* again
- [x] 5.3 Disable the actions of an order that is being edited, in the bar or set aside; verify with a React Testing Library test, also after *Guardar cambios* and *Descartar*

## 6. Cancelling (`order-queue`)

- [x] 6.1 Write the **⋯** menu, and make `useTypeToFind` ignore an open one; verify with React Testing Library tests: only on active orders, with the keyboard, and letters typed in it don't search dishes
- [x] 6.2 Write the dialog of design §11; verify with React Testing Library tests: a suggestion, a suggestion completed, a reason of one's own, none and only spaces, 80 characters, *Volver*, Esc and a click outside, a double click, a failed connection that keeps the reason, an order delivered meanwhile, a receptionist without a PIN, and where the focus goes

## 7. Searching (`order-queue`, `order-entry`)

- [x] 7.1 Add the field and the results to the column; verify with React Testing Library tests: today's without a date and others with it, a finished order with its dishes, a move and a cancellation from a result of another day, no results, more than 50, a failure with *Reintentar*, no *Siguiente*, Esc and then typing a dish, and typing in the field leaves the dishes as they are
- [x] 7.2 Clear it after a registration, and make *Ver pedido existente* reach an order that left the queue; verify with React Testing Library tests: the new card highlighted, an order still in the queue highlighted with the search empty, and one that left found by `#n` and highlighted

## 8. Ajustes (`restaurant-settings`)

- [x] 8.1 Add *Orden de los pedidos* with its own *Guardar*; verify with React Testing Library tests: the saved value shown, saved without touching other unsaved settings, not saved without *Guardar*, a failed save that keeps the choice, locked access asking for the PIN, and a change in another window
- [x] 8.2 Update docs/design.md §5.5; verify that it matches the `restaurant-settings` delta

## 9. Integration check

- [x] 9.1 Run `npm test`, `npm run lint` and `openspec validate order-queue --strict`; verify that all pass
- [x] 9.2 Run the packaged app on Linux with a test data folder at 1366×768 and 800×600, in light and dark: move an order to *Entregado*, undo a move, cancel, search today's and another day's, and change the queue order; verify that each does what its spec says, that the texts of the buttons fit on the cards, and that nothing scrolls sideways
- [x] 9.3 In the same run, with real double clicks and with the list scrolled: move orders one after the other, register one that lands out of view, and have three notices at once; verify that no order moves twice, the new card ends in view, and the notices don't cover the order bar
- [x] 9.4 Do what docs/pending-checks.md left for this change, in the packaged app and a second window or client: *Deshacer pedido* goes away when the order moves on, and an order being edited can only be discarded; then undo the move, and verify that the edit can be saved again
- [x] 9.5 Repeat a move and its undo with reduced motion on Linux; verify that nothing moves and the seconds count down, and turn the animations back on
- [x] 9.6 Update docs/pending-checks.md: close the points of this change, remove the warning about giving the restaurant `order-registration` alone, and add the hand checks for Windows and a touch screen (the slide, the menu, the search field with a Spanish keyboard, two quick taps on neighbouring cards); verify that nothing skipped in this change is missing from it

## 10. Findings of the code review (`order-queue`, `orders`)

- [x] 10.1 Show an error that belongs to no field above the buttons of `FormDialog`, outside the part that scrolls; verify with a React Testing Library test, and by measuring *Anular pedido* in WebKitGTK at 1366×768 and 800×600 with 1 to 8 dishes
- [x] 10.2 Name both statuses when a move can't be sent, and ask to check the status when its undo can't; verify with React Testing Library tests, also with a move that was saved and whose answer was lost
- [x] 10.3 Add `GET /api/orders/{id}` and use it to follow an order of another day while it is edited; verify with a Rust HTTP test, and with React Testing Library tests: moved and edited in another window after leaving the search, saved after the move is undone, and nothing kept from an earlier edit

## Workflow follow-up

- Review the change, for example with `/code-review` and `/design-audit`, and commit when asked.
- Archive the change once it is accepted, which adds `order-queue` to the main specs.
- Propose `talonarios` next: the ticket, *Ver ticket* in the **⋯** menu, *Generar PDF* and the control screen.
