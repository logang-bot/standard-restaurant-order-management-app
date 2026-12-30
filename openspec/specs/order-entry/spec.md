# order-entry Specification

## Purpose

The order view: where someone at the counter picks dishes, registers the order in a few taps, is warned about a duplicate, corrects a mistake, and sees the orders of today.

## Requirements

### Requirement: Order view
While neither Administrar nor *Reservas* is open, the app SHALL show the menu and *Pedidos de hoy* together, without any navigation between them, and the order bar with them while there is an order in it.

#### Scenario: Opening the app
- **WHEN** the app opens and someone chooses their name
- **THEN** the menu and *Pedidos de hoy* are in view, and there is no order bar

#### Scenario: Smallest window
- **GIVEN** the bar has dishes
- **WHEN** the window is 800 by 600
- **THEN** the dishes, the whole order bar and *Pedidos de hoy* can be used, without sideways scrolling

### Requirement: Category pills
Above the dishes there SHALL be a pill for *Populares* and one for each visible category with visible dishes, in menu order, each category with its colour. *Populares* SHALL be first and selected at the start and after each registration. It SHALL be left out while no visible dish is popular, and the first category is then selected instead.

#### Scenario: Choose a category
- **WHEN** the user taps *Bebidas*
- **THEN** its visible dishes are shown in menu order and its pill is marked as selected

#### Scenario: Popular dishes
- **WHEN** *Populares* is selected
- **THEN** every visible popular dish is shown, in category order and then in item order

#### Scenario: Nothing popular
- **GIVEN** no dish is marked popular
- **WHEN** the order view opens
- **THEN** there is no *Populares* pill and the first category is selected

#### Scenario: Selected category disappears
- **GIVEN** *Postres* is selected
- **WHEN** its last visible dish is hidden in another window
- **THEN** its pill goes away and the first pill is selected

### Requirement: Dish tiles
Each dish SHALL be a tile with its name, its price, its category's colour, and how many of it are in the bar. In *Populares* and in a search it SHALL also say the category. A sold-out dish SHALL say *Agotado*.

#### Scenario: Dish in the bar
- **GIVEN** 2 *Silpancho* are in the bar
- **WHEN** the tile of *Silpancho* is in view
- **THEN** it shows a 2

#### Scenario: Price changed in another window
- **WHEN** a manager changes a price in another window
- **THEN** the tile, the bar and the total show the new price without a reload

### Requirement: Tiles adapt to the menu
Tiles SHALL be as large as the space allows for the number of dishes shown, and SHALL be recalculated when the window changes. They SHALL NOT get smaller than what a two-line name, the price and the category need. The dishes SHALL scroll only when they don't fit at that size.

#### Scenario: Few and many dishes
- **WHEN** the user goes from a category with 3 dishes to one with 12
- **THEN** all 12 are in view in a 1366 by 768 window, with smaller tiles and more columns

#### Scenario: Very large category
- **WHEN** a category has more dishes than fit at the smallest size
- **THEN** the tiles keep that size and the dishes scroll

### Requirement: Type to find
Typing a character in the order view, outside a field, SHALL search the visible dishes of the whole menu by name, ignoring case and accents. It SHALL NOT need a click on the search field first. Esc SHALL clear the search and return to the selected category.

#### Scenario: Search without clicking
- **GIVEN** *Populares* is selected and no field has the focus
- **WHEN** the user types *lim*
- **THEN** *Limonada* is shown, whichever its category, and the search field has *lim*

#### Scenario: Accents
- **WHEN** the user types *SALTENA*
- **THEN** *Salteña de carne* is shown

#### Scenario: Next search
- **GIVEN** the user searched for *lim* and tapped *Limonada*
- **WHEN** they type *sil*
- **THEN** the search is *sil*, not *limsil*

#### Scenario: Typing somewhere else
- **WHEN** the user types in the customer's name, a note, a dialog or the PIN pad
- **THEN** the search doesn't change

#### Scenario: Screen hidden or locked
- **GIVEN** the screen is hidden by the PIN-free mode, or the app is locked
- **WHEN** a key is pressed
- **THEN** the search doesn't change

### Requirement: Search without results
When no dish matches, the view SHALL say so and SHALL offer to use the text as the customer's name.

#### Scenario: Name typed before clicking the field
- **GIVEN** the user typed *Fernando* and no dish matches
- **WHEN** they click *Usar «Fernando» como nombre del cliente*
- **THEN** the customer's name is *Fernando*, the search is empty and the name field has the focus

### Requirement: Add and remove dishes
Tapping a tile SHALL add one of that dish. In the bar, each dish SHALL have one line with buttons to add and remove one. Removing the last one SHALL remove the line. The limits of an order SHALL be kept without an error from the backend.

#### Scenario: Tap twice
- **WHEN** the user taps *Silpancho* twice
- **THEN** the bar has one line, *2× Silpancho*

#### Scenario: Something above the dishes closes
- **GIVEN** a dialog or a message is above a dish
- **WHEN** the user double-clicks its button, and the first click closes it
- **THEN** the dish that was behind it isn't added

#### Scenario: Remove the last one
- **GIVEN** the bar has *1× Api*
- **WHEN** the user taps its − button
- **THEN** the line is gone

#### Scenario: Sold-out dish
- **WHEN** the user taps a sold-out tile
- **THEN** nothing is added

#### Scenario: Highest quantity
- **GIVEN** a line has 99
- **WHEN** the user taps its tile
- **THEN** it stays at 99, and its + button is disabled

### Requirement: Dishes that stop being available
When a dish in the bar is hidden or sold out, its line SHALL say so and *Registrar* SHALL be disabled until the line is removed. For an order being edited, this SHALL apply only to what goes beyond the quantity it already had. The bar SHALL say by name what to remove or lower, and SHALL bring that line into view.

#### Scenario: Sold out in another window
- **GIVEN** the bar has *1× Chairo*
- **WHEN** *Chairo* is marked sold out in another window
- **THEN** its line says *Agotado* and the order can't be registered until it is removed

#### Scenario: Editing an order that has it
- **GIVEN** *Chairo* is sold out and #7, with 2 *Chairo*, is being edited
- **WHEN** the user leaves the 2 or removes one
- **THEN** the changes can be saved, and *Chairo* can't be increased above 2

#### Scenario: Its line is out of view
- **GIVEN** the bar has more lines than it shows, and *Pique macho* is scrolled out of view
- **WHEN** *Pique macho* is marked sold out in another window
- **THEN** the bar says *Quite «Pique macho» para registrar*, and its line is in view

#### Scenario: More than the order already had
- **GIVEN** #7, with 2 *Chairo*, is being edited and has 3 now
- **WHEN** *Chairo* is marked sold out in another window
- **THEN** the bar says *Baje «Chairo» a 2 para guardar*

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

### Requirement: Notes
Each line SHALL allow one note, written or chosen from suggestions, shown under the dish. It SHALL be possible to change it and to remove it. Only Esc SHALL discard what was written: anything else that closes the note SHALL save it, before doing whatever was clicked.

#### Scenario: Suggested note
- **WHEN** the user opens the note of *Silpancho*, taps *sin cebolla* and saves
- **THEN** the line shows *sin cebolla*

#### Scenario: Only one of two is different
- **GIVEN** the bar has *2× Hamburguesa*
- **WHEN** the user writes the note *una sin cebolla*
- **THEN** the bar has one line, *2× Hamburguesa*, with that note

#### Scenario: Leaving without saving
- **WHEN** the user changes a note and presses Esc
- **THEN** the note is as it was

#### Scenario: Registering with the note open
- **GIVEN** the user opened the note of *Silpancho* and tapped *sin cebolla*
- **WHEN** they click *Registrar* without saving the note
- **THEN** the order is registered with *sin cebolla*

#### Scenario: Another order with the note open
- **GIVEN** the user is writing a note for a dish
- **WHEN** they click *Editar* on an order that has the same dish
- **THEN** the note stays with the order that is set aside, and the other one doesn't get it

### Requirement: For here or to take away
The bar SHALL have *Para comer aquí* and *Para llevar*, with one of them always chosen. A new order SHALL start with *Para comer aquí*.

#### Scenario: To take away
- **WHEN** the user chooses *Para llevar* and registers the order
- **THEN** its card says *Para llevar*, and the bar is back to *Para comer aquí*

### Requirement: Customer name is required
*Registrar* SHALL NOT save an order without a customer name. The field SHALL then be marked, say *Falta el nombre* and take the focus.

#### Scenario: Name missing
- **GIVEN** the bar has dishes and no name
- **WHEN** the user clicks *Registrar*
- **THEN** nothing is saved, and the name field is marked and has the focus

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

### Requirement: Register fails
When an order can't be saved, the bar SHALL keep everything, the focus SHALL go back to where it was, and the view SHALL say why and what to do.

#### Scenario: Backend unreachable
- **WHEN** the order can't be sent
- **THEN** an error says that nothing was lost and to click *Registrar* again, the bar is as it was, and doing so can't save it twice

#### Scenario: Try again with Enter
- **GIVEN** an order sent with Enter in the name field couldn't be saved
- **WHEN** the user presses Enter again
- **THEN** it is sent again

#### Scenario: Price changed at the last moment
- **WHEN** the order is refused with `order_total_changed`
- **THEN** the bar shows the current prices and total, and a message asks to check it and register again

#### Scenario: It had been saved
- **GIVEN** an order was saved as #12 but its answer was lost, and the user then added a dish
- **WHEN** they click *Registrar*
- **THEN** the view says that it is already registered as #12, and the bar is editing #12 with what the user has in it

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

### Requirement: Undo after registering
For 8 seconds after a registration, *Deshacer pedido* SHALL be offered with the time left. It SHALL undo the order and put it back in the bar with its name, dishes and notes. Other messages SHALL NOT take its place. It SHALL go away if the order is edited or is no longer *Nuevo*, or if the user leaves the order view. Nothing SHALL be registered while an undo is on its way. After a failure that isn't final it SHALL be offered for 8 more seconds, but not for longer than the backend accepts it.

#### Scenario: Undo
- **GIVEN** #9 was just registered
- **WHEN** the user clicks *Deshacer pedido*
- **THEN** the bar has that order again, and #9 is in *Pedidos de hoy* as *Anulado*, *Deshecho al registrar*

#### Scenario: Correct it and register again
- **GIVEN** #9 was undone and is in the bar
- **WHEN** the user changes a dish and clicks *Registrar*
- **THEN** it is registered as #10 without a duplicate warning

#### Scenario: Another message meanwhile
- **GIVEN** *Deshacer pedido* is in view
- **WHEN** the user marks a dish sold out
- **THEN** that message appears too, and *Deshacer pedido* is still there

#### Scenario: Reduced motion
- **GIVEN** the operating system's reduce-motion setting is on
- **WHEN** an order is registered
- **THEN** the time left is shown in seconds, and nothing moves

#### Scenario: Undo fails
- **WHEN** the undo is refused or can't be sent
- **THEN** an error is shown, the order is still *Nuevo* and the bar doesn't change

#### Scenario: Try the undo again
- **GIVEN** an undo couldn't be sent, or nobody was signed in
- **WHEN** the user clicks *Deshacer pedido* again and it works
- **THEN** the order is undone and back in the bar

#### Scenario: Only the answer was lost
- **GIVEN** the undo worked but its answer was lost, so the order is already *Anulado*
- **WHEN** the user clicks *Deshacer pedido* again
- **THEN** its name, dishes and notes are back in the bar

#### Scenario: An edit is discarded
- **GIVEN** an order was registered, and *Editar* was clicked on it 3 seconds later
- **WHEN** the user clicks *Descartar*
- **THEN** *Deshacer pedido* has only what was left of its 8 seconds, or isn't offered if they are over

### Requirement: Empty the bar
While a new order has dishes or a name, the bar SHALL offer *Vaciar*, which empties it without a confirmation. For 8 seconds it SHALL be possible to undo that.

#### Scenario: The customer left
- **GIVEN** the bar has 3 dishes and a name
- **WHEN** the user clicks *Vaciar*
- **THEN** the bar is empty and nothing was registered

#### Scenario: By mistake
- **WHEN** the user clicks *Vaciar* and then *Deshacer*
- **THEN** the dishes, notes, name and *Para llevar* are back

### Requirement: Edit an order from its card
The card of an order SHALL have an *Editar* button only while the order is *Nuevo*. It SHALL load the order in the bar, which SHALL say which order is being edited and offer *Guardar cambios* and *Descartar*. While one is being edited, no card SHALL offer *Editar*, and while one is being saved it SHALL be disabled. The cards SHALL keep their size in both cases.

#### Scenario: Add a dish
- **GIVEN** #7 is *Nuevo*
- **WHEN** the user clicks *Editar* on it, adds a dish and clicks *Guardar cambios*
- **THEN** #7 has the dish and the new total, a message confirms it, and the bar is empty

#### Scenario: Discard
- **WHEN** the user changes something and clicks *Descartar*
- **THEN** #7 is as it was and the bar is empty

#### Scenario: Order that is being prepared
- **GIVEN** #6 is *Preparando*
- **WHEN** its card is in view
- **THEN** it has no *Editar* button

#### Scenario: It starts being prepared while it is edited
- **GIVEN** #7 is being edited
- **WHEN** it changes to *Preparando* in another window
- **THEN** the bar says that it can no longer be changed, its dishes and notes can still be read, and only *Descartar* is available

#### Scenario: Edited in another window
- **GIVEN** #7 is being edited
- **WHEN** another window saves changes to #7
- **THEN** the bar says that the order has changed, and only *Descartar* is available

#### Scenario: Saved without an answer
- **GIVEN** the changes to #7 were saved, but the answer never arrived
- **WHEN** the bar learns how #7 is now
- **THEN** it doesn't take those changes for another window's, and *Guardar cambios* works again, also with more changes

#### Scenario: Every dish removed
- **WHEN** the user removes the last dish of an order being edited
- **THEN** *Guardar cambios* is disabled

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

### Requirement: Nothing to show
When there is nothing to order from, or the data can't be loaded, the order view SHALL say so and what to do next. An error SHALL never look like an empty menu or an empty day.

#### Scenario: Menu without dishes
- **GIVEN** no visible dish exists
- **WHEN** the order view opens
- **THEN** it says to add dishes in *Administrar → Productos*

#### Scenario: Menu can't be loaded
- **WHEN** the menu can't be loaded
- **THEN** the view says so and offers *Reintentar*

#### Scenario: Orders can't be loaded
- **WHEN** the orders of today can't be loaded
- **THEN** *Pedidos de hoy* says so and offers *Reintentar*, and an order can still be registered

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

### Requirement: The menu makes room smoothly
When the order bar appears or goes away, the dishes, the categories and the search SHALL be seen going from where they were to their new place. They SHALL be usable all the time, where they are seen. When the window changes its size, they SHALL take their new place at once. With reduced motion, nothing SHALL move.

#### Scenario: The bar appears
- **GIVEN** nothing was added and the categories take one row
- **WHEN** the user taps the first dish
- **THEN** the dishes glide to their new place and size while the bar slides in, and so do the categories that go to another row

#### Scenario: The bar goes away
- **GIVEN** the bar has only *1× Api*
- **WHEN** the user taps its − button
- **THEN** the dishes and the categories glide into the space that the bar leaves

#### Scenario: Another dish while they move
- **GIVEN** the bar is appearing with *1× Silpancho*
- **WHEN** the user taps *Api* before it has reached its place
- **THEN** the bar has *1× Silpancho* and *1× Api*

#### Scenario: Window resized
- **WHEN** the user makes the window narrower with an order in the bar
- **THEN** the dishes take their new place at once

#### Scenario: Reduced motion
- **GIVEN** the operating system's reduce-motion setting is on
- **WHEN** the first dish is added
- **THEN** every dish and category is in its new place at once
