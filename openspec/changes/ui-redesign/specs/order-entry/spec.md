# Spec Delta

## ADDED Requirements

### Requirement: The order bar appears with the order
The order bar SHALL be in view while it has a dish or a customer's name, while an order is being edited, and while one is set aside. Otherwise it SHALL NOT be in view nor in reach of the keyboard, and the menu SHALL use its space. It SHALL NOT go away while the focus is in the name field. An order that starts after it went away SHALL be a new one, with *Para comer aquí*.

#### Scenario: First dish
- **GIVEN** the order view is open and nothing was added
- **WHEN** the user taps *Silpancho*
- **THEN** the bar appears with *1× Silpancho*, and every dish of the category can still be reached

#### Scenario: Name from a search
- **GIVEN** nothing was added, and *Fernando* was typed and matches no dish
- **WHEN** the user clicks *Usar «Fernando» como nombre del cliente*
- **THEN** the bar appears with *Fernando*, and the name field has the focus

#### Scenario: Started from a reservation
- **GIVEN** *Carla* has arrived and nothing was added
- **WHEN** the user clicks *Empezar pedido* on her reservation
- **THEN** the order view opens with the bar in view, with *Carla* and no dishes

#### Scenario: Registered
- **GIVEN** the bar has dishes for *Fernando* and no order is set aside
- **WHEN** the user registers the order
- **THEN** the bar goes away and the tiles use its space

#### Scenario: Another order comes back
- **GIVEN** #7 is being edited and an order for *Rosa* is set aside
- **WHEN** the user clicks *Guardar cambios*
- **THEN** the bar stays in view with the order of *Rosa*

#### Scenario: Undone after registering
- **GIVEN** #9 was just registered and the bar went away
- **WHEN** the user clicks *Deshacer pedido*
- **THEN** the bar appears again with the order of #9

#### Scenario: Last dish removed
- **GIVEN** the bar has *1× Api*, *Para llevar* and no name
- **WHEN** the user taps the − button of *Api*, and later taps *Silpancho*
- **THEN** the bar goes away, and comes back with *1× Silpancho* and *Para comer aquí*

#### Scenario: Name being corrected
- **GIVEN** the bar has only the name *Carla*
- **WHEN** the user deletes it letter by letter and types *Karla*
- **THEN** the bar stays in view and the field keeps the focus all the time

#### Scenario: Name deleted
- **GIVEN** the bar has only a name, and the user deleted it
- **WHEN** the focus leaves the name field
- **THEN** the bar goes away

#### Scenario: Tab without a bar
- **GIVEN** nothing was added
- **WHEN** the user moves through the order view with the Tab key
- **THEN** the focus goes from the dishes to *Pedidos de hoy*, and never to something that isn't in view

#### Scenario: Reduced motion
- **GIVEN** the operating system's reduce-motion setting is on
- **WHEN** the first dish is added
- **THEN** the bar is in its place at once, and nothing slides

### Requirement: Place of the order bar
In a window at least 1280 pixels wide, the order bar SHALL be between the dishes and *Pedidos de hoy*, as tall as both. In a narrower one it SHALL be below the dishes. Changing from one to the other SHALL lose nothing.

#### Scenario: Wide window
- **GIVEN** the window is 1366 by 768 and the bar has dishes
- **WHEN** the user goes to a category with 12 dishes
- **THEN** the bar is at the side of the dishes, and all 12 are in view

#### Scenario: Narrow window
- **GIVEN** the window is 1024 by 768
- **WHEN** the first dish is added
- **THEN** the bar appears below the dishes, and *Pedidos de hoy* keeps its size

#### Scenario: Window made narrower
- **GIVEN** the window is 1366 pixels wide, and the user typed *Fern* in the name field
- **WHEN** the window is made 1024 pixels wide
- **THEN** the bar is below the dishes with *Fern*, and the field still has the focus

### Requirement: Taps while the tiles move
When the bar appears or goes away, the tiles change place under the pointer. For one second after that, a tap in the same place SHALL NOT reach what is there now. If the bar appeared because of a dish, that tap SHALL add one more of that dish. If the bar went away, it SHALL do nothing.

#### Scenario: Two quick taps on the first dish
- **GIVEN** nothing was added, and *Silpancho* moves when the bar appears
- **WHEN** the user taps *Silpancho* twice in a row without moving the pointer
- **THEN** the bar has *2× Silpancho* and no other dish

#### Scenario: The bar is now under the pointer
- **GIVEN** nothing was added, and the bar will appear where *Limonada* is
- **WHEN** the user taps *Limonada* twice in a row
- **THEN** the bar has *2× Limonada*, and no button or field of the bar was used

#### Scenario: Another dish right after
- **GIVEN** the bar just appeared with *1× Silpancho*
- **WHEN** the user moves to the tile of *Api* and taps it before a second goes by
- **THEN** the bar has *1× Silpancho* and *1× Api*

#### Scenario: One tap too many on the − button
- **GIVEN** the bar has only *2× Api*, and a dish will take the place of its − button
- **WHEN** the user taps that button three times in a row
- **THEN** the bar goes away and no dish is added

#### Scenario: With the keyboard
- **GIVEN** nothing was added and the tile of *Api* has the focus
- **WHEN** the user presses Enter twice
- **THEN** the bar has *2× Api*, and the tile still has the focus

### Requirement: Hints without the bar
While the order bar isn't in view, a line under the categories SHALL say how to begin and how to mark a dish sold out, in the words for a mouse or for a touch screen. It SHALL NOT be shown when there are no dishes to choose from.

#### Scenario: Nothing added
- **WHEN** the order view opens
- **THEN** the line says to choose the dishes, and to right-click one to mark it sold out

#### Scenario: Order in progress
- **WHEN** the first dish is added
- **THEN** the line goes away

#### Scenario: Touch screen
- **GIVEN** the laptop has a touch screen
- **WHEN** nothing was added
- **THEN** the line says to press and hold a dish to mark it sold out

#### Scenario: Menu without dishes
- **GIVEN** no visible dish exists
- **WHEN** the order view opens
- **THEN** it only says to add dishes in *Administrar → Productos*

## MODIFIED Requirements

### Requirement: Order view
While neither Administrar nor *Reservas* is open, the app SHALL show the menu and *Pedidos de hoy* together, without any navigation between them, and the order bar with them while there is an order in it.

#### Scenario: Opening the app
- **WHEN** the app opens and someone chooses their name
- **THEN** the menu and *Pedidos de hoy* are in view, and there is no order bar

#### Scenario: Smallest window
- **GIVEN** the bar has dishes
- **WHEN** the window is 800 by 600
- **THEN** the dishes, the whole order bar and *Pedidos de hoy* can be used, without sideways scrolling

### Requirement: The bar shows what will be saved
The order bar SHALL show every line with its quantity and note, the number of products, and the total on the button that saves. When some lines are out of view, it SHALL say how many. It SHALL stand out from the rest of the view.

#### Scenario: Order in progress
- **GIVEN** 2 *Silpancho* at Bs 35,00 and 1 *Api* at Bs 6,50 were added
- **WHEN** the bar is shown
- **THEN** it says *3 productos* and the button says *Registrar · Bs 76,50*

#### Scenario: More lines than fit
- **GIVEN** the bar shows two lines at a time
- **WHEN** a third dish is added
- **THEN** its line is in view, and the bar says *3 productos · 1 más arriba*

#### Scenario: Nothing added
- **GIVEN** the bar has a customer's name and no dishes
- **WHEN** it is shown
- **THEN** it says how to begin, and the button is disabled

### Requirement: Mark sold out from a tile
Right-clicking a tile, or pressing and holding it on a touch screen, SHALL offer to mark the dish sold out, or available again if it was. It SHALL ask for a confirmation and SHALL NOT need a PIN. A dish marked this way SHALL be taken out of the bar, except for what an order being edited already had, and the confirmation SHALL say so. Each tile SHALL say how to do it when the pointer rests on it.

#### Scenario: Sold out
- **GIVEN** *Ana*, a receptionist, is the current user
- **WHEN** she right-clicks *Pique macho* and confirms *Marcar agotado*
- **THEN** the tile says *Agotado*, a message confirms it, and no PIN was asked for

#### Scenario: It was in the bar
- **GIVEN** the bar has *2× Pique macho*
- **WHEN** the user marks it sold out
- **THEN** the confirmation says that it will be removed from the order, and after confirming it is

#### Scenario: Available again
- **WHEN** the user right-clicks a sold-out dish and confirms *Sí, disponible*
- **THEN** it can be added again

#### Scenario: Press and hold
- **WHEN** the user presses and holds a tile on a touch screen
- **THEN** the confirmation opens and the dish isn't added

#### Scenario: Keyboard
- **WHEN** a tile has the focus and the user presses the menu key or Shift+F10
- **THEN** the confirmation opens
