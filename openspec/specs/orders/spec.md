# orders Specification

## Purpose

What an order is and the rules it obeys whichever screen sends it: its content, its daily number, being saved exactly once, the duplicate check, undoing and editing it, and the record of every change.

## Requirements

### Requirement: Content of an order
An order SHALL have a customer name of 1 to 40 characters, whether it is for here or to take away, and 1 to 50 lines. A line SHALL have a dish of the menu, a quantity from 1 to 99, and optionally a note of up to 80 characters. A dish SHALL appear in one line only. Spaces around texts SHALL be removed. Anything else SHALL be refused with `bad_request` and nothing saved.

#### Scenario: Valid order
- **WHEN** *Ana* registers 2 *Silpancho* with the note *uno sin cebolla* and 1 *Api* for *Carla*, to take away
- **THEN** the order is saved with those two lines, that note, the name, *para llevar* and the status *Nuevo*

#### Scenario: Limits
- **WHEN** orders are sent with an empty name, a name of 41 characters, no lines, 51 lines, a quantity of 0 or 100, or a note of 81 characters
- **THEN** each one is refused with `bad_request` and no number is used

#### Scenario: Same dish twice
- **WHEN** an order has two lines with the same dish
- **THEN** it is refused with `bad_request`

#### Scenario: Here or to take away not said
- **WHEN** an order doesn't say whether it is for here or to take away
- **THEN** it is refused with `bad_request`

### Requirement: Names and prices are copied
Each line SHALL keep the dish's name and price as they were when it was added to the order. The total SHALL be calculated from the lines and stored. Later changes to the menu SHALL NOT change any order.

#### Scenario: Price changed later
- **GIVEN** an order with 2 *Silpancho* at Bs 35,00
- **WHEN** a manager changes the price to Bs 40,00 and the name to *Silpancho cochabambino*
- **THEN** the order still says *Silpancho* and Bs 70,00

### Requirement: Daily number
Each order SHALL get the next number of the business day when it is saved, starting at 1. The number SHALL be assigned together with saving the order, so that no number is repeated or skipped within the day. A refused order SHALL NOT use one.

#### Scenario: First orders of the day
- **WHEN** two orders are registered on a new business day
- **THEN** they are #1 and #2

#### Scenario: After midnight
- **GIVEN** the last order is #57, registered at 23:50
- **WHEN** another is registered at 00:30
- **THEN** it is #58 of the same business day

#### Scenario: New business day
- **GIVEN** the last order is #58, registered at 03:59
- **WHEN** another is registered at 04:00
- **THEN** it is #1 of the new business day

#### Scenario: At the same time
- **WHEN** several orders are sent at the same moment
- **THEN** each has its own number and there is no gap

#### Scenario: Refused order
- **GIVEN** the last order is #8
- **WHEN** an order is refused, and then another is saved
- **THEN** the saved one is #9

### Requirement: Numbers are never reused
An undone or cancelled order SHALL keep its number, and the next order SHALL get the following one.

#### Scenario: Register again after an undo
- **GIVEN** #9 was registered and undone
- **WHEN** the corrected order is registered
- **THEN** it is #10, and #9 is still there as *Anulado*

### Requirement: An order is saved once
Every request to register SHALL carry a key made when the order was started. Sending the same order again with the same key SHALL return the order already saved, without saving another, warning about a duplicate or publishing an event.

#### Scenario: Double submit
- **WHEN** the same request arrives twice, one after the other or at the same time
- **THEN** there is one order, and both answers carry it with the same number

#### Scenario: The answer was lost
- **GIVEN** an order was saved, but its answer never reached the window
- **WHEN** the user clicks *Registrar* again
- **THEN** the saved order is returned and no other is created

#### Scenario: Power cut while saving
- **WHEN** the laptop loses power while an order is being saved
- **THEN** when the app opens again, the order is there with its number and all its lines, or it isn't there at all

### Requirement: Same key with other content
A request with the key of a saved order but different content SHALL be refused with `order_key_used`, and the refusal SHALL carry the saved order. Nothing SHALL change.

#### Scenario: Changed after a lost answer
- **GIVEN** an order was saved as #12, but its answer never reached the window
- **WHEN** the user adds a dish and clicks *Registrar*
- **THEN** it is refused with `order_key_used` and order #12, and #12 is as it was saved

### Requirement: Only available dishes
A dish that is hidden or sold out today SHALL NOT be added to an order. Such a request SHALL be refused with `order_item_unavailable` and nothing saved. When editing, this SHALL apply only to what goes beyond the quantity the order already had.

#### Scenario: Sold out meanwhile
- **GIVEN** *Chairo* was marked sold out in another window
- **WHEN** an order with *Chairo* is registered
- **THEN** it is refused with `order_item_unavailable`

#### Scenario: Sold out yesterday
- **GIVEN** *Chairo* was marked sold out on the previous business day
- **WHEN** an order with *Chairo* is registered
- **THEN** it is saved

#### Scenario: Already in the order
- **GIVEN** order #7 has 2 *Chairo*, and *Chairo* is now sold out
- **WHEN** #7 is edited to 1 *Chairo* and another dish is added
- **THEN** it is saved
- **AND** editing it to 3 *Chairo* is refused with `order_item_unavailable`

### Requirement: The total has to match
A request to register or edit SHALL carry the total the user saw. If it isn't the total of the lines, the request SHALL be refused with `order_total_changed` and nothing saved.

#### Scenario: Price changed at the last moment
- **GIVEN** *Registrar* shows Bs 35,00 and the price of the dish has just changed to Bs 40,00 in another window
- **WHEN** the user clicks it
- **THEN** it is refused with `order_total_changed`, and no order is saved with a total nobody saw

### Requirement: Duplicate check
Registering SHALL be refused with `order_duplicate` when an order registered within the duplicate window has the same dishes in the same quantities, or the same customer name. The refusal SHALL carry the most recent such order and say which of the two matched, the dishes when both do. Notes, and whether it is to take away, SHALL NOT count. Cancelled and undone orders SHALL be ignored. Editing SHALL NOT be checked.

#### Scenario: Same name
- **GIVEN** *Marcelo* registered #8 for *José* 3 minutes ago
- **WHEN** *Ana* registers other dishes for *jose*
- **THEN** it is refused with `order_duplicate` and order #8, matched by the name

#### Scenario: Same dishes
- **GIVEN** #8 has 2 *Salteña de pollo* and 1 *Mocochinchi*
- **WHEN** an order with 1 *Mocochinchi* and 2 *Salteña de pollo*, with a note and to take away, is registered for another customer
- **THEN** it is refused with `order_duplicate` and order #8, matched by the dishes

#### Scenario: Not the same dishes
- **GIVEN** #8 has 2 *Salteña de pollo*
- **WHEN** an order with 3 *Salteña de pollo*, or with 2 and another dish, is registered for another customer
- **THEN** it is saved

#### Scenario: Outside the window
- **GIVEN** the window is 15 minutes and #8 was registered 15 minutes ago
- **WHEN** an identical order is registered
- **THEN** it is saved

#### Scenario: Undone order
- **GIVEN** #9 was undone a moment ago
- **WHEN** the same order is registered again
- **THEN** it is saved without a warning

#### Scenario: Across the start of the business day
- **GIVEN** #58 was registered for *Carla* at 03:55
- **WHEN** an order for *Carla* is registered at 04:02
- **THEN** it is refused with `order_duplicate` and that order

### Requirement: Register in spite of a duplicate
A request that names the order it was warned about SHALL NOT be refused because of that order or any registered before it. A newer match SHALL be refused again.

#### Scenario: It isn't a duplicate
- **GIVEN** registering was refused because of #8
- **WHEN** the user chooses to register it anyway
- **THEN** it is saved as the next number

#### Scenario: Another one arrived meanwhile
- **GIVEN** the user is looking at the warning about #8
- **WHEN** another window registers #9 for the same customer, and the user then chooses to register anyway
- **THEN** it is refused with `order_duplicate` and order #9

### Requirement: Undo a registration
An order SHALL be undoable while it is *Nuevo*, hasn't been edited, and was registered at most 30 seconds ago. Undoing SHALL mark it as cancelled and undone, and SHALL NOT delete it. A later request SHALL be refused with `order_undo_expired`, and one for an order that was edited or is no longer *Nuevo* with `order_not_editable`. Undoing an undone order SHALL change nothing and succeed.

#### Scenario: Undo
- **WHEN** #9 is undone 5 seconds after it was registered
- **THEN** it is *Anulado*, marked as undone, with its number and its lines

#### Scenario: Too late
- **WHEN** a request undoes an order 31 seconds after it was registered
- **THEN** it is refused with `order_undo_expired` and the order is still *Nuevo*

#### Scenario: Already being prepared
- **GIVEN** #9 is *Preparando*
- **WHEN** a request undoes it
- **THEN** it is refused with `order_not_editable`

#### Scenario: Undone twice
- **WHEN** the same undo arrives twice
- **THEN** both succeed, and the order's history has one undo

### Requirement: Edit only while new
An order's customer name, lines, notes, and whether it is to take away SHALL be editable only while its status is *Nuevo*. In every other status the backend SHALL refuse the edit with `order_not_editable` and change nothing.

#### Scenario: New order
- **GIVEN** #7 is *Nuevo*
- **WHEN** a dish is added to it
- **THEN** it is saved, and its total includes the dish

#### Scenario: Already being prepared
- **GIVEN** #7 is *Preparando*, *Listo*, *Entregado* or *Anulado*
- **WHEN** a request edits it
- **THEN** it is refused with `order_not_editable` and #7 is as it was

### Requirement: What an edit keeps
Editing SHALL keep the order's number, its business day, and when and by whom it was registered. A dish the order already had SHALL keep the name and price it had. A dish added by the edit SHALL have the menu's current ones.

#### Scenario: Price changed between registering and editing
- **GIVEN** #7 has 1 *Silpancho* at Bs 35,00, and it now costs Bs 40,00
- **WHEN** #7 is edited to 2 *Silpancho* and 1 *Api* at Bs 6,50
- **THEN** its total is Bs 76,50

#### Scenario: Edited after the day ended
- **GIVEN** #58 was registered at 03:58
- **WHEN** it is edited at 04:05
- **THEN** it is still #58 of the business day it had

#### Scenario: Edited by someone else
- **GIVEN** *Ana* registered #7
- **WHEN** *Luis* edits it
- **THEN** #7 still says it was registered by *Ana*, and its history says that *Luis* edited it

### Requirement: Edits don't overwrite each other
An edit SHALL say which version of the order it started from. If the order has changed since, it SHALL be refused with `order_changed` and nothing saved, unless the order already is as the edit asks.

#### Scenario: Edited in two windows
- **GIVEN** #7 is open for editing in two windows
- **WHEN** one saves its changes, and then the other
- **THEN** the second is refused with `order_changed`, and #7 has the changes of the first

#### Scenario: The answer to an edit was lost
- **GIVEN** an edit of #7 was saved, but its answer never reached the window
- **WHEN** the same edit is sent again, with the version it started from
- **THEN** it succeeds with #7 as it was saved, and neither the order nor its history changes

#### Scenario: Nothing changed
- **WHEN** an edit is saved without any difference
- **THEN** it succeeds, and neither the order nor its history changes

### Requirement: History of an order
The backend SHALL record each registration, edit, status change and cancellation, and each undo of a registration or a status change, with the employee who did it and the time. What an order contained before each edit SHALL be kept. Each PDF made of its ticket SHALL be recorded in the same way, but SHALL NOT count as something that happened to the order: neither when it was finished nor what can be undone SHALL change.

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

#### Scenario: PDF of a ticket
- **GIVEN** *Luis* saved the ticket of #7 as a PDF twice
- **WHEN** its history is read from the database
- **THEN** it has both, each with *Luis* and its time, and #7 has the status and the version it had

#### Scenario: PDF of a finished order
- **GIVEN** #3 was marked *Entregado* at 12:30
- **WHEN** its ticket is saved as a PDF at 12:38
- **THEN** #3 still says that it was finished at 12:30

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

### Requirement: Unknown order
A request naming an order that doesn't exist SHALL be refused with `order_not_found`, and one naming a dish that doesn't exist with `menu_entry_not_found`. Neither SHALL change anything.

#### Scenario: Order that doesn't exist
- **WHEN** a request edits or undoes the order with ID 999 and there is none
- **THEN** the response is 404 with error code `order_not_found`

#### Scenario: Dish that doesn't exist
- **WHEN** an order has a dish with ID 999 and there is none
- **THEN** the response is 404 with error code `menu_entry_not_found`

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

#### Scenario: PDF saved meanwhile
- **GIVEN** #6 was moved to *Preparando* 10 seconds ago, and its ticket was saved as a PDF after that
- **WHEN** the move is undone
- **THEN** #6 is *Nuevo*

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
