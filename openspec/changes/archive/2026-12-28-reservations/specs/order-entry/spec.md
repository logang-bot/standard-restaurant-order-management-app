# Spec Delta

## MODIFIED Requirements

### Requirement: Order view
While neither Administrar nor *Reservas* is open, the app SHALL show the menu, the order bar and *Pedidos de hoy* together, without any navigation between them.

#### Scenario: Opening the app
- **WHEN** the app opens and someone chooses their name
- **THEN** the menu, an empty order bar and *Pedidos de hoy* are in view

#### Scenario: Smallest window
- **WHEN** the window is 800 by 600
- **THEN** the dishes, the whole order bar and *Pedidos de hoy* can be used, without sideways scrolling

### Requirement: Set a half-made order aside
Undoing or editing an order, or starting one from a reservation, while the bar has another one SHALL set that one aside. The bar SHALL say that there is one waiting and that it will come back. It SHALL come back as it was when the other is registered, saved, emptied or discarded, and a message SHALL say which one it is.

#### Scenario: Edit in the middle of an order
- **GIVEN** the bar has 2 dishes for *Rosa*
- **WHEN** the user edits #7 and saves it
- **THEN** the bar has the 2 dishes for *Rosa* again, and the message says *Cambios del pedido #7 guardados. Vuelve el pedido de Rosa*

#### Scenario: Undo after starting the next one
- **GIVEN** #9 was just registered and the user already added a dish for the next customer
- **WHEN** they click *Deshacer pedido*
- **THEN** the bar has the order of #9 and says that there is another one waiting
- **AND** once it is registered again, the bar has the next customer's dish

#### Scenario: Start from a reservation
- **GIVEN** the bar has 2 dishes for *Rosa*
- **WHEN** the user clicks *Empezar pedido* on the reservation of *Carla*
- **THEN** the bar has a new order for *Carla* and says that there is another one waiting
- **AND** once it is registered or emptied, the bar has the 2 dishes for *Rosa* again

#### Scenario: Start from a reservation while editing
- **GIVEN** the user is editing #7
- **WHEN** they open *Reservas* and click *Empezar pedido*
- **THEN** the changes to #7 are set aside, and come back when the new order is finished

### Requirement: A half-made order is kept
What is in the bar, or set aside, SHALL be kept when the app locks, the screen hides, the user changes, or Administrar or *Reservas* is opened and closed. The order SHALL be registered by whoever is the current user at that moment.

#### Scenario: The app locks
- **GIVEN** PIN login is on with an idle lock, and *Ana* left an order half made
- **WHEN** the app locks and *Luis* signs in
- **THEN** the order is in the bar, and if he registers it, it says *Luis*

#### Scenario: Administrar
- **GIVEN** the bar has dishes and an order set aside
- **WHEN** the user opens Administrar and clicks *Volver a pedidos*
- **THEN** both are as they were

#### Scenario: Hidden screen
- **GIVEN** the PIN-free mode hid the screen with an order half made
- **WHEN** someone presses a key
- **THEN** the order is as it was, and the key did nothing else

#### Scenario: Reservas
- **GIVEN** the bar has dishes for a customer at the counter, and the phone rings
- **WHEN** the user opens *Reservas*, takes a reservation and clicks *Volver a pedidos*
- **THEN** the bar is as it was
