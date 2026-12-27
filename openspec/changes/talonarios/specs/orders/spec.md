# Spec Delta

## MODIFIED Requirements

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
