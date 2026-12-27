# Spec Delta

## ADDED Requirements

### Requirement: Status changes
An order SHALL move only from *Nuevo* to *Preparando*, to *Listo* and to *Entregado*, one step at a time. A request SHALL say the status it wants. If that isn't the next one, it SHALL be refused with `order_status_changed` and nothing changed. If the order already has it, the request SHALL succeed and change nothing. *Nuevo* and *Anulado* SHALL be refused with `bad_request`.

#### Scenario: Every step
- **WHEN** #6 is moved to *Preparando*, then to *Listo*, and then to *Entregado*
- **THEN** each move is saved

#### Scenario: Skipping a step
- **GIVEN** #6 is *Nuevo*
- **WHEN** a request moves it to *Listo*
- **THEN** it is refused with `order_status_changed` and #6 is still *Nuevo*

#### Scenario: Going back
- **GIVEN** #6 is *Listo*
- **WHEN** a request moves it to *Preparando*
- **THEN** it is refused with `order_status_changed`

#### Scenario: Finished order
- **GIVEN** #2 is *Anulado* and #1 is *Entregado*
- **WHEN** requests move #2 to *Preparando* and #1 to *Listo*
- **THEN** both are refused with `order_status_changed` and nothing changes

#### Scenario: The same move from two windows
- **WHEN** two windows move #6 to *Preparando* at the same time
- **THEN** both succeed, #6 is *Preparando*, and its history has one move

#### Scenario: Order of a previous business day
- **GIVEN** #57 of yesterday is *Listo*
- **WHEN** a request moves it to *Entregado*
- **THEN** it is saved, and #57 keeps its number and its business day

### Requirement: Undo a status change
A move SHALL be undoable for 30 seconds, while it is the last thing that happened to the order. The order SHALL then have the status it had before. A request SHALL say which status it undoes. It SHALL be refused with `order_status_changed` if something else happened since, and with `order_undo_expired` after the 30 seconds. Undoing the same move again SHALL succeed and change nothing.

#### Scenario: Undo
- **GIVEN** #6 was moved to *Preparando* 5 seconds ago
- **WHEN** that move is undone
- **THEN** #6 is *Nuevo*, and it can be edited again

#### Scenario: A delivered order
- **GIVEN** #3 was moved to *Entregado* 5 seconds ago
- **WHEN** that move is undone
- **THEN** #3 is *Listo*

#### Scenario: Too late
- **WHEN** a request undoes a move after 31 seconds
- **THEN** it is refused with `order_undo_expired` and the status doesn't change

#### Scenario: It moved on meanwhile
- **GIVEN** #6 was moved to *Preparando*, and another window then moved it to *Listo*
- **WHEN** the first window undoes the move to *Preparando*
- **THEN** it is refused with `order_status_changed` and #6 is still *Listo*

#### Scenario: Only one step back
- **GIVEN** #6 was moved to *Preparando* and then to *Listo*, and the second move was undone
- **WHEN** a request undoes the move to *Preparando*
- **THEN** it is refused with `order_status_changed`

#### Scenario: The answer was lost
- **GIVEN** a move was undone, but the answer never reached the window
- **WHEN** the same undo is sent again
- **THEN** it succeeds, and the history has one undo

### Requirement: Cancel an order
A *Nuevo*, *Preparando* or *Listo* order SHALL be cancellable with a reason of 1 to 80 characters, without spaces around it. Without a valid reason it SHALL be refused with `bad_request`. Cancelling any other order SHALL be refused with `order_status_changed`, except that repeating a cancellation with the same reason SHALL succeed and change nothing. A cancelled order SHALL keep its number and lines, and SHALL NOT change again.

#### Scenario: Cancel
- **GIVEN** #7 is *Preparando*
- **WHEN** it is cancelled with the reason *El cliente se fue*
- **THEN** it is *Anulado* with that reason, not marked as undone, and with its number and lines

#### Scenario: Reason not valid
- **WHEN** cancellations are sent with no reason, with only spaces, and with 81 characters
- **THEN** each one is refused with `bad_request` and the order doesn't change

#### Scenario: Delivered order
- **GIVEN** #3 is *Entregado*
- **WHEN** a request cancels it
- **THEN** it is refused with `order_status_changed`

#### Scenario: Already cancelled
- **GIVEN** #7 was cancelled because *El cliente se fue*
- **WHEN** a request cancels it with the reason *Pedido repetido*, or an order undone at registration is cancelled with any reason
- **THEN** it is refused with `order_status_changed` and the order is as it was

#### Scenario: Registered again
- **GIVEN** #7 for *Doña Elena* was cancelled a minute ago
- **WHEN** another order is registered for *Doña Elena*
- **THEN** it is saved as the next number, without a duplicate warning

### Requirement: Search orders
The backend SHALL find orders of any business day, finished ones included, by number or by part of the customer's name, ignoring case and accents. `#12` SHALL find only the number 12, and `12` also names that contain it. The results SHALL have today's first, then those found by number, then the newest: at most 50, saying whether there are more. A search without text SHALL be refused with `bad_request`. It SHALL NOT need a current user.

#### Scenario: Number on several days
- **GIVEN** there is a #12 today, yesterday and the day before
- **WHEN** *12* or *#12* is searched
- **THEN** the results are today's, yesterday's and the one of the day before

#### Scenario: Not part of a number
- **GIVEN** today has #1, #12 and #112
- **WHEN** *12* is searched
- **THEN** only #12 is found

#### Scenario: Number in a name
- **GIVEN** today has #4 for *Luis* and #9 for *Mesa 4*
- **WHEN** *4* is searched
- **THEN** #4 is first and #9 second
- **AND** *#4* finds only #4

#### Scenario: Part of a name
- **WHEN** *ELENA* is searched
- **THEN** the orders of *Doña Elena* and *Elena Ríos* are found, cancelled and undone ones too

#### Scenario: Characters with a meaning elsewhere
- **WHEN** *%* or *_* is searched
- **THEN** only names with that character are found

#### Scenario: Just after the day starts
- **GIVEN** there was a #1 at 03:50 for *Carla* and there is a #1 at 04:02 for *Luz*
- **WHEN** *#1* is searched at 04:05
- **THEN** the one of *Luz* is first, and the one of *Carla* comes after it with the previous business day

#### Scenario: Too many
- **WHEN** 51 orders match
- **THEN** 50 are returned, and the answer says that there are more

### Requirement: Read one order
The backend SHALL give any order by its ID, whatever its business day, with everything the list of today's orders says about one. It SHALL NOT need a current user.

#### Scenario: Order of another day
- **GIVEN** #57 was registered yesterday and isn't in the list of today's orders
- **WHEN** it is read by its ID
- **THEN** it is returned with its lines, status and business day

#### Scenario: Unknown ID
- **WHEN** the order with ID 999 is read and there is none
- **THEN** the response is 404 with error code `order_not_found`

## MODIFIED Requirements

### Requirement: History of an order
The backend SHALL record each registration, edit, status change and cancellation, and each undo of a registration or a status change, with the employee who did it and the time. What an order contained before each edit SHALL be kept.

#### Scenario: Registered, edited and seen later
- **GIVEN** *Ana* registered #7 with 2 *Silpancho* and *Luis* edited it to 1
- **WHEN** its history is read from the database
- **THEN** it has the registration by *Ana* and the edit by *Luis*, each with its time and the lines the order had after it

#### Scenario: Employee deactivated or renamed later
- **GIVEN** *Ana* registered #7
- **WHEN** a manager renames her to *Ana María* and deactivates her
- **THEN** #7 says it was registered by *Ana María*

#### Scenario: Moved, undone and cancelled
- **GIVEN** *Ana* moved #7 to *Preparando* and undid it, and *Luis* then cancelled it
- **WHEN** its history is read from the database
- **THEN** after the registration it has the move and its undo by *Ana* and the cancellation by *Luis*, each with its time and the status before and after it

### Requirement: Read today's orders
The backend SHALL list the orders of the current business day, the newest first, undone ones included, each with its lines, total, status, who registered it and when. A finished one SHALL also say when it was finished, and a cancelled one its reason, unless it was undone. Orders of the previous day that are still within the duplicate window SHALL be listed too. Reading SHALL NOT need a current user.

#### Scenario: Orders of today
- **GIVEN** #1, #2 (undone) and #3 were registered today, and others yesterday at noon
- **WHEN** the orders are read
- **THEN** the list is #3, #2, #1

#### Scenario: Just after the day starts
- **GIVEN** the window is 15 minutes and #58 was registered at 03:55
- **WHEN** the orders are read at 04:02
- **THEN** #58 is in the list with its business day, and at 04:11 it no longer is

#### Scenario: Finished orders
- **GIVEN** #1 was marked *Entregado* at 12:30, and #2 was cancelled at 12:35 because *El cliente se fue*
- **WHEN** the orders are read
- **THEN** #1 says that it was finished at 12:30, #2 at 12:35 with that reason, and an order in progress says neither

### Requirement: Live order changes
After each registration, edit, status change, cancellation, undo, or change of the duplicate window or the queue order, the backend SHALL publish one `orders.changed` event, and every open window SHALL then show the current orders. A refused request SHALL NOT publish it.

#### Scenario: Two windows
- **GIVEN** two windows show the orders of today
- **WHEN** an order is registered in one
- **THEN** it appears in the other without a reload

#### Scenario: Refused request
- **WHEN** a request is refused as a duplicate
- **THEN** no `orders.changed` event is published

#### Scenario: Moved in another window
- **GIVEN** two windows show the orders of today
- **WHEN** an order is moved to *Preparando* in one
- **THEN** the other shows it as *Preparando* without a reload

#### Scenario: Nothing to change
- **WHEN** a request asks for the status that the order already has
- **THEN** no `orders.changed` event is published
