# order-queue Specification

## Purpose

The queue of orders in *Pedidos de hoy*: which order is next, how each one is moved on, corrected or cancelled in a tap or two, and how an order that left the queue is found again.

## Requirements

### Requirement: Queue order
The active orders, those that are *Nuevo*, *Preparando* or *Listo*, SHALL be first in *Pedidos de hoy*, grouped by status and with the oldest first in each group. The groups SHALL follow the queue order chosen in *Ajustes*: *Listo*, *Nuevo*, *Preparando* with *Listos primero*, or *Nuevo*, *Preparando*, *Listo* with *Nuevos primero*.

#### Scenario: Ready first
- **GIVEN** the queue order is *Listos primero*, #3 is *Listo*, #4 and #5 are *Preparando*, and #6 and #7 are *Nuevo*
- **WHEN** *Pedidos de hoy* is in view
- **THEN** the cards are #3, #6, #7, #4, #5

#### Scenario: New first
- **GIVEN** the same orders
- **WHEN** a manager changes the queue order to *Nuevos primero*
- **THEN** the cards are #6, #7, #4, #5, #3, also in other open windows, without a reload

#### Scenario: Order just registered
- **GIVEN** #6 and #7 are *Nuevo*
- **WHEN** #8 is registered
- **THEN** its card comes right after #7

#### Scenario: Not finished when the day ends
- **GIVEN** #57 was registered at 23:00 and is still *Listo*
- **WHEN** a new business day starts
- **THEN** it leaves the queue, and a search for its number or name finds it with its date

### Requirement: Next order
One card SHALL be marked *Siguiente*: the oldest *Nuevo* order or, if there is none, the oldest *Preparando*, and then the oldest *Listo*. It SHALL NOT depend on the queue order. Without active orders, and in a search, no card SHALL be marked.

#### Scenario: Next to prepare
- **GIVEN** #3 is *Listo*, #4 is *Preparando*, and #6 and #7 are *Nuevo*
- **WHEN** *Pedidos de hoy* is in view
- **THEN** only #6 says *Siguiente*, with either queue order

#### Scenario: It moves on
- **WHEN** #6 changes to *Preparando*
- **THEN** #7 says *Siguiente*

#### Scenario: Nothing new
- **GIVEN** #3 is *Listo*, #4 and #5 are *Preparando*, and none is *Nuevo*
- **WHEN** *Pedidos de hoy* is in view
- **THEN** #4 says *Siguiente*

### Requirement: Next step in one tap
The card of an active order SHALL have one large button with its next step: *Empezar a preparar*, *Marcar listo* or *Marcar entregado*. A tap SHALL move the order to that status without a menu or a confirmation. A double click SHALL move it one step only. If it can't be moved, the view SHALL say why and show the order as it is.

#### Scenario: Start preparing
- **GIVEN** #6 is *Nuevo*
- **WHEN** the user taps *Empezar a preparar* on its card
- **THEN** #6 is *Preparando*, its card is in that group, and its button says *Marcar listo*

#### Scenario: Double click
- **WHEN** the user double-clicks *Empezar a preparar* on #6
- **THEN** #6 is *Preparando*, and no other order moves, whichever card is under the pointer by then

#### Scenario: Enter after a click
- **GIVEN** the user clicked *Empezar a preparar* on #6 with the mouse
- **WHEN** they press Enter, meant for the order in the bar
- **THEN** #6 stays *Preparando*

#### Scenario: Another window went further
- **GIVEN** this window still shows #6 as *Nuevo*, and another one has just marked it *Listo*
- **WHEN** the user taps *Empezar a preparar*
- **THEN** #6 stays *Listo*, a message says that the order had already changed, and its card is up to date

#### Scenario: Backend unreachable
- **GIVEN** #6 is *Nuevo*
- **WHEN** its move to *Preparando* can't be sent
- **THEN** a message says so and asks to try again if it is still *Nuevo*, and the card is as it was

#### Scenario: The answer to a move was lost
- **GIVEN** #6 was moved to *Preparando*, but the answer never reached the window
- **WHEN** its card is up to date again, with *Marcar listo*
- **THEN** no message asks to repeat the move, which would take it one step too far

### Requirement: An order being edited waits
While an order is being edited in a window, in the bar or set aside, its card there SHALL NOT let it move on or be cancelled. Both SHALL be possible again once the edit is saved or discarded.

#### Scenario: Editing in this window
- **GIVEN** #7 is being edited and a dish was added
- **WHEN** its card is in view
- **THEN** its next step and its **⋯** are disabled, and those of the other cards work

#### Scenario: Edit discarded
- **WHEN** the user clicks *Descartar*
- **THEN** #7 can be moved on

### Requirement: Undo a move from the view
After each move, a message SHALL say the order's number and new status, and offer *Deshacer* for 5 seconds with the time left. A newer move SHALL replace it; other messages SHALL NOT. It SHALL go away when the order changes again or the user leaves the order view. After a failure that isn't final, it SHALL be offered for 5 more seconds, but not for longer than the backend accepts it.

#### Scenario: Mis-tap
- **GIVEN** the user tapped *Empezar a preparar* on #6 by mistake
- **WHEN** they tap *Deshacer*
- **THEN** #6 is *Nuevo* again, in its place in that group, with its *Editar* button

#### Scenario: Marked as delivered by mistake
- **GIVEN** #3 was just marked *Entregado*
- **WHEN** the user taps *Deshacer*
- **THEN** #3 is *Listo* again and back in the queue

#### Scenario: Two moves in a row
- **GIVEN** #6 was moved 2 seconds ago
- **WHEN** the user moves #4
- **THEN** only the message for #4 is in view, with 5 seconds

#### Scenario: Together with the undo of a registration
- **GIVEN** *Deshacer pedido* is offered for #9
- **WHEN** the user moves #6
- **THEN** both are in view, and each one undoes its own

#### Scenario: Reduced motion
- **GIVEN** the operating system's reduce-motion setting is on
- **WHEN** an order is moved
- **THEN** the time left is shown in seconds, and nothing moves

#### Scenario: Undo fails
- **WHEN** the undo can't be sent
- **THEN** an error asks to check whether the order still has the status it was moved to, and *Deshacer* is offered again

### Requirement: Cancel from the card
The card of an active order SHALL have a **⋯** button with *Anular pedido*. It SHALL open a dialog that says that this is final, shows the order, and asks for a reason, chosen from suggestions or written, of up to 80 characters. Without a reason nothing SHALL be cancelled, and the dialog SHALL ask for one. No PIN SHALL be asked for.

#### Scenario: The customer left
- **GIVEN** #7 is *Preparando* and *Ana*, a receptionist, is the current user
- **WHEN** she taps **⋯** and *Anular pedido* on it, chooses *El cliente se fue* and confirms
- **THEN** #7 is *Anulado* with that reason, and a message confirms it

#### Scenario: Double click on the button
- **WHEN** the user double-clicks **⋯**
- **THEN** its menu is open, and another click on it later closes it

#### Scenario: Reason missing
- **WHEN** the user confirms without a reason, or with only spaces
- **THEN** nothing is cancelled, and the dialog says *Elija o escriba un motivo*

#### Scenario: Another reason
- **WHEN** the user writes *Se cortó la luz* and confirms
- **THEN** the order has that reason

#### Scenario: Leaving it
- **WHEN** the user closes the dialog with *Volver* or Esc
- **THEN** the order is as it was

#### Scenario: Delivered meanwhile
- **GIVEN** the dialog is open for #3
- **WHEN** another window marks it *Entregado* and the user then confirms
- **THEN** it stays *Entregado*, and a message says that the order had already changed

#### Scenario: It can't be sent
- **WHEN** the cancellation can't be sent
- **THEN** the dialog stays open with the reason, and says that the order wasn't cancelled and to try again, in view however many dishes the order has

### Requirement: Finished orders
*Entregado* and *Anulado* orders SHALL be shown under *Terminados*, below the active ones, for 10 minutes after they were finished, the last one finished first. They SHALL be smaller, without their dishes. A cancelled one SHALL say its reason, and a delivered one how long ago it was delivered. Then they SHALL leave the column by themselves.

#### Scenario: Delivered
- **WHEN** #3 is marked *Entregado*
- **THEN** its card is the first one under *Terminados*, and one fewer order is in progress

#### Scenario: When it was delivered
- **GIVEN** #3 was registered 30 minutes ago and marked *Entregado* 5 minutes ago
- **WHEN** its card is in view
- **THEN** it says *Entregado hace 5 min*

#### Scenario: Cancelled
- **GIVEN** #7 was cancelled because *El cliente se fue*
- **WHEN** its card is in view
- **THEN** it says *Anulado* and *El cliente se fue*

#### Scenario: Undone when it was registered
- **GIVEN** #9 was undone right after registering it
- **WHEN** its card is in view
- **THEN** it is under *Terminados*, as *Anulado* and *Deshecho al registrar*

#### Scenario: Ten minutes later
- **GIVEN** #3 was registered at 12:00 and marked *Entregado* at 12:30
- **WHEN** it is 12:39, and then 12:41
- **THEN** it is in the column the first time and not the second, without anyone touching the app

#### Scenario: Nothing in progress
- **GIVEN** every order of the day was finished more than 10 minutes ago
- **WHEN** *Pedidos de hoy* is in view
- **THEN** it says that no order is in progress, not that there are no orders today

### Requirement: Search orders from the view
Above the queue there SHALL be a field, *Buscar por nombre o número*. While it has text, the column SHALL show the orders found, finished ones included, instead of the queue, under the heading *Resultados*. Orders of another business day SHALL show their date, also in the dialog and the messages about them. Clearing the field, its *Borrar búsqueda* button, or Esc in it or outside any field, SHALL bring the queue back.

#### Scenario: By number
- **GIVEN** today has #12, and so did other days
- **WHEN** the user types *12*
- **THEN** today's #12 is first, and the others are below it with their dates, for example *#12 · 20 dic*

#### Scenario: By name
- **WHEN** the user types *elena*
- **THEN** the orders of *Doña Elena* are shown

#### Scenario: What an old order had
- **GIVEN** an order of *Doña Elena* was delivered yesterday
- **WHEN** a search finds it
- **THEN** its card has its dishes, notes and total

#### Scenario: Handle an order found
- **GIVEN** #57 of yesterday is still *Listo*
- **WHEN** the user finds it and taps *Marcar entregado*
- **THEN** it is *Entregado*, it is still among the results, and the message gives its number with its date

#### Scenario: Edit an order found
- **GIVEN** #57 of yesterday is still *Nuevo*, and the user found it and is editing it
- **WHEN** another window moves it to *Preparando* or saves changes to it
- **THEN** the bar says so and only *Descartar* is available, as with an order of today, also after leaving the search

#### Scenario: Back to the queue
- **GIVEN** the user searched *elena* and moved the order that was found
- **WHEN** they press Esc or click *Borrar búsqueda*
- **THEN** the field is empty, the queue is back, and the next letter they type searches the dishes

#### Scenario: Nothing found
- **WHEN** no order matches *zoila*
- **THEN** the column says that none does, and names *zoila*

#### Scenario: More than can be shown
- **GIVEN** more orders match than a search returns
- **WHEN** the results are shown
- **THEN** below them it says that there are more, and to write more of the name

#### Scenario: The search fails
- **WHEN** the search can't be made
- **THEN** the column says so and offers *Reintentar*. It doesn't say that nothing was found

#### Scenario: Typing in this field
- **WHEN** the user types *lim* in it
- **THEN** the dishes and their search don't change

#### Scenario: A new order meanwhile
- **GIVEN** the field has *elena*
- **WHEN** the user registers an order
- **THEN** the field is empty, and the queue shows the new order

### Requirement: Changes in the queue are easy to follow
When an order changes status, its card SHALL be marked for a moment, and the cards SHALL slide to their new places. This SHALL NOT delay any action. With reduced motion, nothing SHALL move.

#### Scenario: Moved in another window
- **WHEN** another window marks #4 *Listo*
- **THEN** its card slides to its new place here and is marked

#### Scenario: Searching
- **WHEN** the results of a search change while the user types
- **THEN** the cards don't slide

#### Scenario: Reduced motion
- **GIVEN** the operating system's reduce-motion setting is on
- **WHEN** an order is moved
- **THEN** every card is in its new place at once

### Requirement: Ticket from the card
Every card SHALL offer *Ver ticket* in its **⋯**, to open the ticket of its order as `tickets` specifies. That includes the smaller cards under *Terminados*, those that a search finds and undone orders, whose **⋯** SHALL have nothing else. No PIN SHALL be asked for.

#### Scenario: Active order
- **WHEN** the user taps **⋯** on #7, which is *Preparando*
- **THEN** the menu has *Ver ticket* and *Anular pedido*

#### Scenario: Finished order
- **GIVEN** #3 is *Entregado*, #2 was cancelled and #9 was undone, and all are under *Terminados*
- **WHEN** the user taps **⋯** on each of them
- **THEN** each menu has only *Ver ticket*

#### Scenario: Order of another day
- **GIVEN** a search found #57 of yesterday
- **WHEN** the user taps **⋯** and *Ver ticket* on it
- **THEN** the ticket of yesterday's #57 opens

#### Scenario: Back to the queue
- **WHEN** the user opens a ticket from a card with the keyboard and closes it with Esc
- **THEN** the queue is as it was, and the **⋯** of that card has the focus
