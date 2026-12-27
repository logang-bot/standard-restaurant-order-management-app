# Design

## Context

See proposal.md for the motivation and the specs for the behavior. What the code has today:

- **`backend/src/orders.rs` owns every write to an order.** `write()` runs one change in an immediate transaction with one reading of the clock, and `record()` adds the event. The handlers go through `change()`, which publishes `orders.changed` only when something changed.
- **The tables are ready.** `orders.status` allows the five statuses, `cancel_reason` exists, a CHECK asks for a reason unless the order was undone, and `order_events.kind` has no CHECK. Nothing writes `preparing`, `ready` or `delivered` yet.
- **`GET /api/orders`** gives the orders of the business day, the newest first, plus those of the day before that are still within the duplicate window.
- **`TodaysOrders`** shows them in that order. It has a 30-second tick for the times on the cards.
- **`NoticeArea`** shows what can be undone above the order bar, one countdown per notice. The 8 seconds are a constant and a CSS animation.
- **`useSecondClick`** drops the second click of a double click when it lands on another button. On the same button it counts, so that two taps on a dish add two.
- **Reduced motion** is one CSS rule that turns off animations and transitions. It doesn't reach animations started from JavaScript.
- **The demo** (`docs/demo/js/app.js`) has the approved look, texts and motion of the queue. It keeps orders in memory and has no second window.

## Goals / Non-Goals

**Goals:**
- Which moves are allowed is decided in Rust, for any client. The kitchen screen can use the same endpoints.
- A tap that arrives twice, late, or from two windows never moves an order further than someone asked.

**Non-Goals:**
- Working out the grouping in the backend. It is only how a screen shows the list.
- A general undo. Only the last move of an order can be undone.
- Paging through old orders.

## Decisions

### 1. No migration

New event kinds: `moved`, `move_undone` and `cancelled`. The reason goes in `orders.cancel_reason`. It is text the user chose or wrote, like a note, so storing it in Spanish is right.

- **When an order was finished** isn't stored again. It is the time of its last event while it is `delivered` or `cancelled`, because nothing can happen to it after that except undoing the delivery. It is read with a subquery on the `order_events_order` index, by event ID and not by time, which goes back when someone corrects the laptop's clock.
  - *Alternative:* a `finished_at` column. It would need a migration for something the history already says, and could disagree with it.

### 2. API

| Request | Needs | Success |
|---|---|---|
| `POST /api/orders/{id}/status` `{ "to": "preparing" }` | current user | 200 order |
| `POST /api/orders/{id}/status/undo` `{ "from": "preparing" }` | current user | 200 order |
| `POST /api/orders/{id}/cancel` `{ "reason": "El cliente se fue" }` | current user | 200 order |
| `GET /api/orders/search?text=elena` | app token | 200 `{ orders, more }` |
| `GET /api/orders/{id}` | app token | 200 order |
| `PUT /api/orders/settings` `{ "duplicateMinutes"?, "queueOrder"? }` | manager access (free in the PIN-free mode) | 204 |

- **An order gains** `cancelReason` and `finishedAt`, both `null` when they don't apply. `GET /api/orders` gains `queueOrder`: `"ready_first"` or `"new_first"`.
- **One new code,** `order_status_changed` (409), in `ERROR_CODES`, `shared/error-codes.json` and `es.ts`. It has no `data`: the window reloads the list anyway.
- **`order_undo_expired`** is used for both undos. Its text becomes *Ya pasó el tiempo para deshacerlo.*
- **The settings route takes either field,** so each section of *Ajustes* saves its own. A body without any is `bad_request`, and so is `null`, as today. The list of protected routes doesn't change.
- `/api/orders/search` and `/api/orders/{id}` don't clash: axum prefers the fixed path. The query needs an extractor like `ApiPath`, so that a missing `text` gives the uniform error.
- **Searched names stay out of the log.** `log_request` writes the path without its query.

### 3. The request says the status it wants

`status` carries where the order should go, not "one step more".

- Already there → 200 and nothing changes. This covers a lost answer, a repeated tap, and two windows doing the same.
- It is the next one → saved.
- Anything else → `order_status_changed`.

*Alternative:* `POST …/advance`. The second of two requests would move the order again, which is exactly the mistake to avoid. Sending the status it had would work too, but a retry after a lost answer would be refused although it had worked.

`new` and `cancelled` as a target are `bad_request`: the first is only reached by undoing, and the second has its own route because it needs a reason.

### 4. Undoing a move

`from` is the status that the move led to. The checks look at the order's last event:

1. It is a `move_undone` that left that status → 200, nothing changes.
2. It isn't a `moved` that led to that status → `order_status_changed`.
3. It is more than 30 seconds old → `order_undo_expired`.
4. Otherwise the order gets that event's `from_status` back.

- **Only one step back.** After an undo, the last event is the undo, so an older move can't be reached.
- **30 seconds** is the same constant as for a registration, for the same reason: the window offers less, and the rest is for a slow click.
- **An order that is *Nuevo* again** can be edited, and its registration undone, under the rules they already have. Neither looks at whether it had moved.

### 5. Cancelling

It checks the reason, then the status. Repeating it with the same reason succeeds, so the dialog can be sent again after a lost answer. A different reason is refused, or the second window would think that its reason was saved.

There is no undo. The dialog already asks, and docs/design.md §5.3 calls it the one place where a confirmation is worth it.

### 6. Search

One query over `orders`:

- **Number:** the text without a `#` in front, if it is all digits, against `daily_number`.
- **Name:** `instr(customer_key, name_key(text))`, left out when the text is `#` and digits. `instr` and not `LIKE`, where `%` and `_` in the text would mean something else.
- **Order:** today's first, then number matches, then `id` from high to low. It asks for 51 to know if there are more than 50.

It reads the whole table. A year has about 100,000 orders, and it only loads the lines of the ones it returns, so no index is needed.

- *Alternative:* searching the loaded list for today, and the backend only for other days. The answer would come in two parts and with two versions of the same rule.

### 7. Grouping in the window

`src/lib/queue.ts` has `queueOf(list, now)`, without React. It returns the active orders in order, the finished ones, and which one is next.

- **Order within a group** is by ID, like the backend's list.
- **The 10 minutes** end without any event, so they are checked with the column's 30-second tick. A finish time in the future, after the clock was set back, counts as recent.
- **The orders of the day before** that are still in the list go through the same rules, which replaces the filter in `TodaysOrders`.
- *Alternative:* the backend sends the groups. It would have to publish an event each time an order's 10 minutes end.

### 8. Moving from a card

A hook, `useMoves`, holds which orders have a request on its way and the last move that can be undone.

- **The second click of a double click is ignored** on the next-step button, by its `detail`, as *Registrar* does. The card keeps its button after the move, and that button is now the following step. `useSecondClick` already covers another card sliding under the pointer.
- **A click with the mouse or a finger leaves the button without the focus.** Otherwise an Enter meant for the order bar would take the same order one step further. With the keyboard the focus stays, for the step after it.
- **One request per order at a time.** While it is on its way the button is `aria-busy` and ignores clicks. It isn't `disabled`, which would lose the focus. Other cards can be moved meanwhile.
- **The card changes with the answer,** not before it. The backend is on the same laptop, and a move shown and then taken back is worse than a few milliseconds.
- **It doesn't share the lock of the order bar.** A save of the bar and a move are about different orders, except when that order is being edited, which the card prevents.
- **An answer about an order of another day** isn't added to the list of today. `withOrder` adds any order it gets, because until now they were all of today.

| Failure | What happens |
|---|---|
| `order_status_changed` | A message says that the order had already changed, and the orders are reloaded |
| `session_required` | The app asks who is working, as for a registration |
| `network` | A text of its own that names the order and both statuses, and says to try again if it still has the first. The move can have been saved without its answer arriving, and the button is then the one of the following step. The one of an undo asks to check the status instead, because the message stays longer than *Deshacer* |
| `order_undo_expired` | Its text. *Deshacer* isn't offered again |

### 9. The message for a move

It is another notice in `NoticeArea`, with 5 seconds instead of 8. The time becomes part of the notice, and the countdown bar takes its duration from it.

- **There is one at a time for moves.** A newer one replaces it, because someone working through the queue would otherwise pile them up. It never replaces *Deshacer pedido* or *Vaciar*.
- **It is offered while the order has the status it was moved to.** A change in another window takes it away.
- *Alternative:* in the column, next to the card. It would cover the cards someone is about to tap, and there would be two places to look for an undo.

### 10. Cards

- **Row of actions:** the next-step button takes the width, 2.75rem high, and **⋯** is next to it. *Editar* stays where it is, away from both, as decided in `order-registration`.
- **Only *Registrar* is solid teal.** The next-step buttons are outlined, and the one of the *Siguiente* card has the soft teal. Eight solid buttons would compete with the main one.
- ***Siguiente*** is a small teal tag on the card's top edge, as in the demo. The card also has a teal border, so it isn't only text.
- **⋯** is a Radix `DropdownMenu`, not modal. It has one entry now, and `talonarios` adds *Ver ticket*. `useTypeToFind` only looks for open dialogs, so it also has to look for an open menu, where letters choose an entry. It opens with the click and not with the press, as Radix does: a double click would close it again, and a finger that starts to scroll on it would open it.
- **Finished cards** are the smaller version that an undone order already has, plus the reason, or how long ago it was delivered. Not by whom: the name on a card is of who registered it. In a search they have their dishes, because "what did I order yesterday?" is a reason to search.
- **Between two groups** there is 1.5rem instead of 0.75, and 2 above *Terminados*. Without it only the badges showed where a group ends, and the *Siguiente* tag almost touched the card above.
- **The buttons of an order being edited** aren't faded like other disabled ones, because at half opacity the text was at 2.2:1. They use the muted colours.
- **The column's side padding is 1rem,** and it keeps the room of the scrollbar (`scrollbar-gutter`). With a scrollbar that takes up width, *Empezar a preparar* almost touched its border.
- **Icons:** `chef-hat`, `circle-check`, `hand-platter`, `ellipsis` and `ban`, as in the demo.

### 11. The cancel dialog

Four suggestions and one field, 80 characters: *El cliente se fue*, *Pedido repetido*, *Error al registrar*, *Cambió de pedido*. A suggestion fills the field, as in a note, so there is a single value and it can be completed.

- It uses `useForm` for the error at the field, the busy state and a single submit. A click outside doesn't close it.
- The button that cancels is *Anular pedido*, in the danger colour, and the other is *Volver*. *Cancelar* would be confusing in a dialog about cancelling.
- The text says that a cancelled order can't be recovered, because most other actions here offer *Deshacer*, and that the number isn't used again. The demo's sentence about the ticket waits for `talonarios`.
- The reason comes before the order, which can be long enough to push it out of view.
- An error that belongs to no field goes above the buttons, outside the part that scrolls. With the order last, it was out of view at 800×600 with any order, and at 1366×768 with five dishes or more. `FormDialog` does it for every form.
- When it closes, the focus goes back to **⋯**, or to nothing if the card has none any more.

### 12. The search field

The text is state of `OrderView`, because registering clears it and *Ver pedido existente* writes in it.

- **Asked 150 ms after the last character.** An answer to an older text is dropped, as in `useLiveOrders`. It is asked again on `orders.changed`, `access.changed`, `business_day.changed` and a reconnection.
- **While the first answer is on its way** the last results stay. "Ningún pedido coincide" only appears once an answer says so.
- **A move from a result** puts the answer in the results too, so the card doesn't wait for the event.
- ***Ver pedido existente*:** if `queueOf` still shows that order, the search is cleared and the card highlighted as today. If not, the field gets `#n`, and the highlight waits until the results are in the page.
- **Esc** clears it and gives the focus up, so that the next letter searches the dishes again. So does the button in the field, *Borrar búsqueda*. Esc outside any field clears both searches, because after moving an order that was found the focus isn't in the field any more. Esc in the search of the dishes only clears that one.
- **While results show, the heading is *Resultados*** and the count of orders in progress is hidden. The region keeps its name for screen readers.
- **An order of another day has its date** wherever it is named, not only on its card (docs/design.md §4). `orderLabel` in `lib/orders.ts` gives *#12* or *#12 · 20 dic*.
- ***Reintentar*** takes the error away while it tries, so that a second failure is seen.
- **An order of another day can be edited from a result,** but it isn't in the list of today, which tells the bar that an order changed in another window. While one is in the bar, `useEdited` reads it by its ID each time the list is loaded, which every `orders.changed` and reconnection does. It doesn't look in the results, because the search can be left while the order is being edited.

### 13. Motion

A hook, `useSlide`, on the list. After each render it compares each card's `offsetTop` with the one before, and slides it with `element.animate` for 420 ms.

- **`offsetTop` and not the position on screen,** so neither scrolling nor a slide that hasn't finished counts as a move.
- **All cards are in one list,** with the *Terminados* heading as a row in it. In two lists React would make a new card when an order is finished, and it couldn't slide.
- **It checks `reducedMotion()`,** and does nothing where `animate` doesn't exist, as in jsdom.
- **It doesn't run** when the text of the search changes, or on going from the queue to the search and back.
- **A new card no longer grows in height.** `animate-card-in` keeps the slide from the right and the fade, and the cards below make room with `useSlide`. A new card used to be the first one. Now it can be far down, and it would be scrolled into view while it still had no height.
- **A card that leaves** fades out as a copy above the list, 320 ms, that nobody can click or read.
- **The mark for a new status** is a ring in the status colour and a pop of the badge, 900 ms, started by a change of status and not by the first render.

### 14. *Orden de los pedidos*

A section of *Ajustes* after the duplicate window, with its own *Guardar*. Two radio cards with a name, a sentence and the sequence of statuses, as in the demo. The demo saves on the tap. Every other setting here has *Guardar*, so this one has it too.

The key is `orders.queue_order`. A missing or unknown value is `ready_first`.

### 15. Files

| | New | Changed |
|---|---|---|
| Backend | none | `src/orders.rs`, `src/api/orders.rs`, `src/api/mod.rs`, `src/api/error.rs`, `src/settings.rs`, `tests/orders.rs`, `tests/orders_http.rs`, `tests/access_http.rs`, `tests/log_secrets.rs` |
| Frontend | `lib/queue.ts`, and in `components/orders/`: `useEdited.ts`, `useMoves.ts`, `useOrderSearch.ts`, `useSlide.ts`, `CancelDialog.tsx`, `queue.test.tsx`, `orderSearch.test.tsx` | `lib/orders.ts`, `components/ui/form.tsx`, `components/orders/`: `DraftProvider`, `TodaysOrders`, `OrderCard`, `OrderView`, `NoticeArea`, `useTypeToFind`, `today.test.tsx`; `settings/SettingsScreen.tsx`, `strings/es.ts`, `index.css`, `test/fakeBackend.ts` |

## Risks / Trade-offs

- [An order still being prepared at 04:00 leaves the queue] → As the current specs say. A search finds it and it can be moved from there. If the restaurant works past 04:00, the setting for the start of the business day is the answer, and it comes in a later change.
- [Nobody taps *Marcar entregado*, so *Listo* orders fill the top] → *Nuevos primero* puts them last, and the count of orders in progress makes it visible. They are gone the next day.
- [Three notices at once cover the dishes in an 800×600 window] → It takes a registration, *Vaciar* and a move within 8 seconds. It is checked by hand at that size.
- [*Empezar a preparar* with its icon and **⋯** barely fits the narrowest column, 21rem] → Checked at 800×600 and at 1366×768. The column's side padding can go from 1.5 to 1rem.
- [The slide is new code on every change of the list] → It only reads positions and starts animations. If it fails, the cards are already in their place.
- [The laptop's clock is set forward] → Finished cards leave early, and an undo may expire. Nothing is lost, and a search still finds them.

## Migration Plan

- The schema doesn't change. Existing orders are all *Nuevo* or *Anulado*, and work with the new rules as they are.
- The backend and the UI ship together, so no other client is affected.
- Rollback: the previous version opens the same database. It shows the statuses and doesn't let an order that moved on be edited. It shows a cancelled order without its reason, which is still stored.
