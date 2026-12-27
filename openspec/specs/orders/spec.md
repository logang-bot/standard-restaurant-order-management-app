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
An edit SHALL say which version of the order it started from. If the order has changed since, it SHALL be refused with `order_changed` and nothing saved.

#### Scenario: Edited in two windows
- **GIVEN** #7 is open for editing in two windows
- **WHEN** one saves its changes, and then the other
- **THEN** the second is refused with `order_changed`, and #7 has the changes of the first

#### Scenario: Nothing changed
- **WHEN** an edit is saved without any difference
- **THEN** it succeeds, and neither the order nor its history changes

### Requirement: History of an order
The backend SHALL record each registration, edit and undo with the employee who did it and the time. What an order contained before each edit SHALL be kept.

#### Scenario: Registered, edited and seen later
- **GIVEN** *Ana* registered #7 with 2 *Silpancho* and *Luis* edited it to 1
- **WHEN** its history is read from the database
- **THEN** it has the registration by *Ana* and the edit by *Luis*, each with its time and the lines the order had after it

#### Scenario: Employee deactivated or renamed later
- **GIVEN** *Ana* registered #7
- **WHEN** a manager renames her to *Ana María* and deactivates her
- **THEN** #7 says it was registered by *Ana María*

### Requirement: Read today's orders
The backend SHALL list the orders of the current business day, the newest first, undone ones included, each with its lines, total, status, who registered it and when. Orders of the previous day that are still within the duplicate window SHALL be listed too. Reading SHALL NOT need a current user.

#### Scenario: Orders of today
- **GIVEN** #1, #2 (undone) and #3 were registered today, and others yesterday at noon
- **WHEN** the orders are read
- **THEN** the list is #3, #2, #1

#### Scenario: Just after the day starts
- **GIVEN** the window is 15 minutes and #58 was registered at 03:55
- **WHEN** the orders are read at 04:02
- **THEN** #58 is in the list with its business day, and at 04:11 it no longer is

### Requirement: Live order changes
After each registration, edit, undo, or change of the duplicate window, the backend SHALL publish one `orders.changed` event, and every open window SHALL then show the current orders. A refused request SHALL NOT publish it.

#### Scenario: Two windows
- **GIVEN** two windows show the orders of today
- **WHEN** an order is registered in one
- **THEN** it appears in the other without a reload

#### Scenario: Refused request
- **WHEN** a request is refused as a duplicate
- **THEN** no `orders.changed` event is published

### Requirement: Unknown order
A request naming an order that doesn't exist SHALL be refused with `order_not_found`, and one naming a dish that doesn't exist with `menu_entry_not_found`. Neither SHALL change anything.

#### Scenario: Order that doesn't exist
- **WHEN** a request edits or undoes the order with ID 999 and there is none
- **THEN** the response is 404 with error code `order_not_found`

#### Scenario: Dish that doesn't exist
- **WHEN** an order has a dish with ID 999 and there is none
- **THEN** the response is 404 with error code `menu_entry_not_found`
