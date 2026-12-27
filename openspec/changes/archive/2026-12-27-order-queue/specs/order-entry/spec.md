# Spec Delta

## MODIFIED Requirements

### Requirement: Register
*Registrar*, or Enter in the name field, SHALL save the order without a confirmation. While it is being saved the button SHALL show it, and nothing in the bar SHALL change. Afterwards the bar SHALL be empty, the new order SHALL be highlighted in *Pedidos de hoy*, and a message SHALL say its number and name.

#### Scenario: Register
- **GIVEN** the last order is #8 and the bar has dishes for *Fernando*
- **WHEN** the user clicks *Registrar*
- **THEN** #9 *Fernando* is highlighted in its place in *Pedidos de hoy*, scrolled into view if it wasn't, the message says *Pedido #9 de Fernando registrado*, and the bar is empty

#### Scenario: Double click
- **WHEN** the user double-clicks *Registrar*
- **THEN** one order is registered

#### Scenario: Double click with another order waiting
- **GIVEN** #7 is being edited and an order for *Rosa* is set aside
- **WHEN** the user double-clicks *Guardar cambios*
- **THEN** the changes to #7 are saved, and *Rosa*'s order is in the bar without being registered

#### Scenario: Straight to the next customer
- **GIVEN** the order was registered with Enter in the name field
- **WHEN** the user types *sil*
- **THEN** it searches the dishes, and the customer's name stays empty

#### Scenario: The next customer while it is being saved
- **GIVEN** an order is being saved
- **WHEN** the user types *sil* or chooses *Bebidas* before the answer arrives
- **THEN** that search or category is still there afterwards

### Requirement: Duplicate warning
When an order looks like a duplicate, a dialog SHALL show the existing order, why it matches, who registered it and how long ago. It SHALL offer *Ver pedido existente*, which has the focus, and *Registrar de todos modos*. Closing it any other way SHALL register nothing and keep the bar. A click outside SHALL NOT close it.

#### Scenario: Same name
- **GIVEN** *Marcelo* registered #8 for *Carla* 3 minutes ago
- **WHEN** *Ana* registers another order for *carla*
- **THEN** the dialog says *Ya hay un pedido para «Carla» (#8). Lo registró Marcelo hace 3 min.* and shows #8 with its dishes

#### Scenario: Double click on *Registrar*
- **WHEN** the first click opens the dialog and the second one falls outside it
- **THEN** the dialog stays open

#### Scenario: See the existing order
- **WHEN** the user chooses *Ver pedido existente*
- **THEN** the dialog closes, that order is scrolled into view and highlighted, and the bar is as it was

#### Scenario: Register anyway
- **WHEN** the user chooses *Registrar de todos modos*
- **THEN** the order is registered

#### Scenario: The existing order already left the queue
- **GIVEN** #8 was delivered 11 minutes ago, and it is the order in the warning
- **WHEN** the user chooses *Ver pedido existente*
- **THEN** the search of *Pedidos de hoy* has *#8*, and that card is highlighted

### Requirement: Orders of today
*Pedidos de hoy* SHALL show the orders the backend lists as today's, in the order and for the time that `order-queue` specifies, and how many are in progress. It SHALL update by itself when an order changes and when a new business day starts.

#### Scenario: No orders yet
- **WHEN** a new business day has no orders
- **THEN** it says *Todavía no hay pedidos hoy.*

#### Scenario: New business day
- **GIVEN** the app is open at 03:59 with the orders of the day
- **WHEN** the business day changes
- **THEN** within two minutes they are gone, except those still within the duplicate window, which show their date next to the number

### Requirement: Order card
Each card SHALL show the order's number, customer, status, dishes with their quantities and notes, whether it is to take away, the total, how long ago it was registered and by whom. A cancelled order SHALL say its reason. An undone order SHALL be shown smaller, as *Anulado* with *Deshecho al registrar*. `order-queue` specifies what the card can do, and when it is smaller.

#### Scenario: New order
- **GIVEN** *Ana* registered #7 for *Doña Elena* 7 minutes ago
- **WHEN** its card is in view
- **THEN** it shows *#7*, *Doña Elena*, *Nuevo*, its dishes and total, *hace 7 min* and *por Ana*

#### Scenario: Time passes
- **WHEN** a card stays in view for a few minutes
- **THEN** how long ago it was registered is kept up to date without a reload

#### Scenario: Cancelled order in a search
- **GIVEN** #7 was cancelled because *Pedido repetido*
- **WHEN** a search finds it
- **THEN** its card has its dishes, *Anulado* and *Pedido repetido*
