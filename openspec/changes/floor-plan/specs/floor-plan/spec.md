# Spec Delta

## Purpose

A drawing of the restaurant, with its walls, entrance, kitchen and tables, that a manager puts together once and whoever takes a reservation can use to see where each table is and which ones are already reserved.

## ADDED Requirements

### Requirement: Content of the plan
The restaurant SHALL have one plan, on a grid of 80 by 60 squares. It SHALL have up to 40 blocks, each a rectangle on that grid with one of four kinds: *Salón*, *Servicio*, *Aire libre* or *Objeto fijo*. A block SHALL have an optional name of up to 20 characters, without counting spaces around it. An *Objeto fijo* SHALL be at least 1 by 1 square, and the others at least 2 by 2.

#### Scenario: Salon, kitchen and terrace
- **WHEN** a manager saves a plan with a *Salón*, a *Servicio* named *Cocina* and an *Aire libre* named *Terraza*
- **THEN** the plan has the three, each with its name, its place and its size

#### Scenario: Second floor
- **WHEN** a manager draws a *Salón* named *Segundo piso* apart from the other rooms
- **THEN** it is saved as part of the same plan

#### Scenario: Out of the limits
- **WHEN** a request saves a block outside the grid, a *Salón* of 1 by 5, a name of 21 characters, or 41 blocks
- **THEN** it is refused with `bad_request`, and the plan stays as it was

### Requirement: Blocks don't overlap
Two blocks that are rooms (*Salón*, *Servicio* or *Aire libre*) SHALL NOT overlap, and neither SHALL two of *Objeto fijo*. Rooms SHALL be able to share an edge, and an *Objeto fijo* SHALL be able to be inside a room.

#### Scenario: Kitchen next to the salon
- **WHEN** a *Cocina* is saved whose right edge is the left edge of the *Salón*
- **THEN** it is saved, and there is one wall between them

#### Scenario: Kitchen on top of the salon
- **WHEN** a request saves a *Cocina* that covers part of the *Salón*
- **THEN** it is refused with `bad_request`

#### Scenario: Bar in the salon
- **WHEN** an *Objeto fijo* named *Barra* is saved inside the *Salón*
- **THEN** it is saved

### Requirement: Walls and openings
The edges of a *Salón* and of a *Servicio* SHALL be walls. Those of an *Aire libre* SHALL be a boundary without a wall. Each side of a room SHALL be able to have openings, each an *Entrada*, *Puerta*, *Ventana* or *Paso abierto*, up to 20 for each block. An opening SHALL take whole squares within its side, SHALL NOT overlap another one of that side, and SHALL also open the wall of the room on the other side.

#### Scenario: Room in the shape of an L
- **GIVEN** two *Salón* blocks share an edge of 6 squares
- **WHEN** a manager puts a *Paso abierto* of 6 squares on it
- **THEN** no wall is drawn between them, and they look like one room

#### Scenario: Kitchen door
- **GIVEN** the *Cocina* and the *Salón* share a wall
- **WHEN** the *Cocina* has a *Puerta* on it
- **THEN** the wall is open there, seen from both rooms

#### Scenario: Opening longer than its wall
- **WHEN** a request saves an opening that goes beyond the end of its side, or one on an *Objeto fijo*
- **THEN** it is refused with `bad_request`

### Requirement: Tables on the plan
A table SHALL be on the plan at most once, as a rectangle of 2 to 12 squares on each side. It SHALL NOT overlap another table or an *Objeto fijo*. A table SHALL be able to be left out of the plan. The size of its rectangle SHALL NOT change its seats, nor the seats its rectangle.

#### Scenario: Placed
- **WHEN** a manager saves the plan with *Mesa 4* in the *Salón*
- **THEN** *Mesa 4* is on the plan at that place, also after restarting the app

#### Scenario: On top of another table
- **WHEN** a request saves *Mesa 4* and *Mesa 5* on the same squares, or *Mesa 4* on the *Barra*
- **THEN** it is refused with `bad_request`

#### Scenario: Table that doesn't exist
- **WHEN** a request saves the plan with a table that was never created, or with the same one twice
- **THEN** it is refused with `bad_request`

#### Scenario: More seats
- **GIVEN** *Mesa 4* is on the plan
- **WHEN** a manager changes its seats from 4 to 8
- **THEN** the plan says 8, and its rectangle is as it was

### Requirement: The plan follows the tables
The plan SHALL show the visible tables with their current names and seats. A hidden one SHALL NOT be on it. One that is shown again SHALL be where it was, unless the plan was saved without it meanwhile. Being on the plan SHALL NOT keep a table from being hidden.

#### Scenario: Renamed
- **GIVEN** *Mesa 4* is on the plan
- **WHEN** a manager renames it to *Ventanal*
- **THEN** the plan says *Ventanal*, without saving it again

#### Scenario: Hidden and shown
- **GIVEN** *Mesa 9* is on the plan
- **WHEN** a manager hides it, and later shows it again
- **THEN** it leaves the plan, and comes back to the same place

#### Scenario: Its place was used meanwhile
- **GIVEN** *Mesa 9* is hidden, and a manager saved the plan with *Mesa 3* where it was
- **WHEN** *Mesa 9* is shown again
- **THEN** it isn't on the plan, and it is offered to be placed

### Requirement: The plan is saved whole
The plan SHALL be saved as a whole, with a button, and never while it is being drawn. A refused or failed save SHALL leave the saved plan as it was, and what was drawn SHALL stay on screen. The plans saved before SHALL be kept in the database.

#### Scenario: Half drawn
- **GIVEN** a manager moved *Mesa 4* and hasn't saved
- **WHEN** someone opens the form of a reservation in another window
- **THEN** *Mesa 4* is where it was in the saved plan

#### Scenario: The backend can't be reached
- **WHEN** a manager saves the plan and no answer arrives
- **THEN** the drawing stays, with a message that it may not have been saved, and saving again leaves it saved once

#### Scenario: Older plans
- **WHEN** a manager saves a plan and later another one
- **THEN** the app uses the second, and the database still has the first

### Requirement: Changes to the plan don't overwrite each other
A save SHALL say which plan it started from. If another one was saved since, it SHALL be refused with `floor_plan_changed`, unless it asks for what is already saved. The screen SHALL then offer to keep the drawing on screen or to go on from the saved one.

#### Scenario: Two windows
- **GIVEN** two windows have the plan open, and one of them saves it
- **WHEN** the other one saves a different drawing
- **THEN** it is refused with `floor_plan_changed`, and the screen says that the plan changed in another window

#### Scenario: Keep mine
- **GIVEN** a save was refused with `floor_plan_changed`
- **WHEN** the manager chooses to keep their drawing
- **THEN** it is saved, and the other one stays in the database as an older plan

#### Scenario: Saved without an answer
- **GIVEN** a save arrived but its answer was lost
- **WHEN** the same drawing is saved again
- **THEN** the answer is a success, and there is one new plan in the database

### Requirement: Read the plan
The backend SHALL give the current plan, or an empty one if none was saved, with its blocks, openings and visible tables. Reading it SHALL NOT need manager access or a current user.

#### Scenario: Never drawn
- **WHEN** a request with a valid app token reads the plan and none was ever saved
- **THEN** it gets a plan without blocks or tables

### Requirement: Live plan changes
After every saved plan, the backend SHALL publish one `floor_plan.changed` event, and every open window SHALL then show it. A refused save SHALL NOT publish it. A window with a drawing that isn't saved SHALL keep it.

#### Scenario: Form open in another window
- **GIVEN** the form of a reservation shows the plan
- **WHEN** a manager saves another one
- **THEN** the form shows the new one, and what was typed and chosen is still there

#### Scenario: Refused save
- **WHEN** a save is refused
- **THEN** no `floor_plan.changed` event is published

### Requirement: Draw the plan in Mesas
*Administrar → Mesas* SHALL have a *Lista | Plano* switch, once there are tables. *Plano* SHALL let a manager add blocks, openings and tables, move them, change their size, name and kind, turn a table a quarter, and take them out of the plan. Before the first plan, it SHALL say what it is for and offer to start with an example that has a *Salón* with its *Entrada* and a *Cocina*.

#### Scenario: Start
- **GIVEN** there are tables and no plan
- **WHEN** a manager opens *Plano* and clicks *Empezar el plano*
- **THEN** the drawing has a *Salón* with an *Entrada* and a *Cocina* next to it, and nothing is saved yet

#### Scenario: Without tables
- **GIVEN** no table was ever created
- **WHEN** a manager opens *Mesas*
- **THEN** there is no switch, and the screen offers to create the first table

#### Scenario: Change a block
- **WHEN** a manager chooses the *Salón* and changes its name to *Salón principal*
- **THEN** the drawing says *Salón principal*

### Requirement: A room keeps what it has
Moving a room SHALL move with it its openings, and the tables and fixed objects that are whole inside it. Changing its size SHALL NOT move them. An opening SHALL move along its wall when the wall gets shorter, and a wall SHALL NOT be able to be shorter than its openings together. Taking a room out SHALL take out its openings, and SHALL leave its tables where they are.

#### Scenario: Move a room with tables
- **GIVEN** the *Salón* has a *Puerta*, a *Barra* and 10 tables
- **WHEN** a manager moves the *Salón* 3 squares to the right
- **THEN** the door, the bar and the 10 tables are 3 squares to the right too

#### Scenario: One of its tables doesn't fit there
- **WHEN** a manager moves a room to where it, or something inside it, would overlap another piece or leave the grid
- **THEN** nothing moves

#### Scenario: Smaller than its openings
- **GIVEN** a wall of the *Salón* has a *Ventana* of 4 squares and a *Puerta* of 2
- **WHEN** a manager makes that wall shorter
- **THEN** both move along it to stay within it, and the wall can't be made shorter than 6 squares

### Requirement: Place the tables
*Plano* in *Mesas* SHALL list the visible tables that aren't on the drawing. Choosing one SHALL put it in the first empty place of a *Salón*, or of an *Aire libre* when none has one, with a size that depends on its seats. It SHALL then be able to be moved like the rest. When there is no empty place, the screen SHALL say so and leave the table in the list.

#### Scenario: One after another
- **GIVEN** the drawing has an empty *Salón*, and *Mesa 1*, *Mesa 2* and *Mesa 3* aren't on it
- **WHEN** a manager chooses the three in that order
- **THEN** they are in a row, without touching each other or the walls, and none is left in the list

#### Scenario: No empty place
- **WHEN** a manager chooses a table and nothing in the rooms has space for it
- **THEN** the drawing doesn't change, and it says that there is no space and to make a room larger

#### Scenario: Created in another window
- **GIVEN** a manager is drawing
- **WHEN** a table is created in another window
- **THEN** it is in the list of tables to place, and the drawing is as it was

### Requirement: Pieces snap to the grid
What is dragged SHALL move and change its size in whole squares. While it is where it can't be, it SHALL look so, and if it is left there it SHALL go back to where it was.

#### Scenario: Left on another table
- **WHEN** a manager drags *Mesa 4* onto *Mesa 5* and lets go
- **THEN** *Mesa 4* is where it was before, and nothing else moved

#### Scenario: Esc while dragging
- **WHEN** a manager presses Esc while dragging a piece
- **THEN** the piece is where it was before

### Requirement: Draw with the keyboard
Every piece SHALL be able to be reached, moved, resized, turned and taken out with only the keyboard. The arrows SHALL move the chosen piece one square, and Shift with an arrow SHALL change its size by one. A move that can't be done SHALL change nothing and say why, also for a screen reader.

#### Scenario: Move with the arrows
- **GIVEN** *Mesa 4* has the focus
- **WHEN** the manager presses the right arrow twice
- **THEN** it is two squares to the right

#### Scenario: No space
- **GIVEN** *Mesa 5* is right next to *Mesa 4*
- **WHEN** the manager presses the arrow towards it
- **THEN** *Mesa 4* doesn't move, and a message says that there is no space

### Requirement: Undo while drawing
*Deshacer* SHALL take back the last change of the drawing, one at a time, back to how it was when the drawing started or was last saved. Taking a piece out SHALL NOT ask for a confirmation.

#### Scenario: Room taken out by mistake
- **GIVEN** the *Salón* has a door and a window
- **WHEN** the manager takes it out and clicks *Deshacer*
- **THEN** the *Salón* is back with its door and its window

#### Scenario: Nothing to undo
- **WHEN** nothing changed since the plan was saved
- **THEN** *Deshacer* and *Guardar plano* can't be used

### Requirement: A drawing that isn't saved stays
While the app is open, a drawing that isn't saved SHALL stay when the manager opens another section, goes back to the orders, or Administrar locks. *Plano* SHALL say that there are changes to save, and SHALL let them be discarded after a confirmation.

#### Scenario: Back to the orders
- **GIVEN** a manager is drawing and hasn't saved
- **WHEN** they click *Volver a pedidos*, attend a customer, and open *Mesas* again with their PIN
- **THEN** the drawing is as they left it

#### Scenario: Administrar locks
- **GIVEN** a manager left the drawing for 5 minutes
- **WHEN** Administrar locks, and a manager enters their PIN
- **THEN** the drawing is as it was

#### Scenario: Discard
- **WHEN** the manager clicks *Descartar cambios* and confirms
- **THEN** the drawing is the saved plan again

### Requirement: Choose between the list and the plan
The form of a reservation SHALL have a *Lista | Plano* switch above its tables while at least one visible table is on the plan. Without one, or while the plan can't be loaded, the form SHALL offer the list without a switch. Switching SHALL keep the chosen tables and everything that was typed.

#### Scenario: No plan
- **GIVEN** nobody drew the plan
- **WHEN** someone opens the form of a reservation
- **THEN** it offers the tables as a list, and there is no switch

#### Scenario: Only rooms
- **GIVEN** the plan has rooms and no table
- **WHEN** someone opens the form of a reservation
- **THEN** there is no switch

#### Scenario: Switch with tables chosen
- **GIVEN** the user chose *Mesa 4* and *Mesa 5* in the list
- **WHEN** they switch to *Plano*, and back to *Lista*
- **THEN** both are chosen in the plan and in the list

#### Scenario: The plan can't be loaded
- **WHEN** the form opens and the plan can't be loaded
- **THEN** the list is offered and the reservation can be saved

### Requirement: The last choice is remembered
The form of a reservation SHALL open with *Lista* until someone switches to *Plano*. The laptop SHALL then remember the last choice, also after restarting the app. It SHALL NOT be part of the restaurant's data.

#### Scenario: After restarting
- **GIVEN** the user switched to *Plano* and saved the reservation
- **WHEN** the app starts again and they open a new reservation
- **THEN** it shows *Plano*

#### Scenario: Backup restored
- **GIVEN** the last choice was *Plano*
- **WHEN** a manager restores a backup from when nobody had switched yet
- **THEN** the form still opens with *Plano*, if that backup has a plan with tables

### Requirement: Reserved tables on the plan
Once the day and time are valid, the plan in the form SHALL show every table as *sin reserva*, chosen or reserved, for that lunch or dinner of that business day. A table that the form offers in the list SHALL be *sin reserva* or chosen, and every other one reserved. The plan SHALL NOT say that a table is free or available. The difference SHALL NOT depend only on colour.

#### Scenario: Dinner and lunch
- **GIVEN** *Mesa 2* is reserved for dinner on the 26th
- **WHEN** the user types 20:00 for that day, and then 13:00
- **THEN** *Mesa 2* is reserved at first, and *sin reserva* after the change

#### Scenario: Cancelled and didn't come
- **GIVEN** the only reservations of *Mesa 2* for that dinner are *Cancelada* and *No vino*
- **WHEN** the plan is shown for it
- **THEN** *Mesa 2* is *sin reserva*

#### Scenario: After midnight
- **GIVEN** dinner goes from 18:00 to 01:00, and *Mesa 2* is reserved for the business day of the 26th at 20:00
- **WHEN** the user chooses the 26th and types *00:30*
- **THEN** *Mesa 2* is reserved, because it is the same dinner

#### Scenario: Changing a reservation
- **GIVEN** *Carla* has *Mesa 4* on the 26th
- **WHEN** the user opens her reservation to change it, with the plan
- **THEN** *Mesa 4* is chosen and can be taken out

#### Scenario: Reserved by another window
- **GIVEN** the plan is in view and *Mesa 4* is chosen
- **WHEN** another window reserves it for the same dinner
- **THEN** the plan shows it as reserved, and the form says that *Mesa 4* was just reserved

### Requirement: Who has a reserved table
A reserved table SHALL say the time of its reservation. When it is pointed at, touched or has the focus, the form SHALL also say the name of its customer and how many people they are. It SHALL NOT be choosable.

#### Scenario: Look at a reserved table
- **GIVEN** *Carla* reserved *Mesa 2* at 20:00 for 6 people
- **WHEN** the user points at *Mesa 2*, touches it, or reaches it with the keyboard
- **THEN** the form says that *Mesa 2* is reserved at 20:00 by *Carla*, for 6 people
- **AND** *Mesa 2* isn't chosen

#### Scenario: Two tables for one reservation
- **GIVEN** *Carla* reserved *Mesa 2* and *Mesa 3*
- **WHEN** the user points at *Mesa 3*
- **THEN** the form says the same reservation as at *Mesa 2*

#### Scenario: Nobody said how many
- **GIVEN** a reservation has no number of people
- **WHEN** the user points at its table
- **THEN** the form says the customer and the time, and nothing about the people

### Requirement: Choose tables on the plan
A table *sin reserva* SHALL be chosen, or taken out of the choice, with one click, one touch or the keyboard. The suggested table, the seats that are missing, the limits and the warnings SHALL be the ones of the list. The plan SHALL bring the chosen table into view.

#### Scenario: Two tables together
- **GIVEN** the user typed 12 people, and *Mesa 4* and *Mesa 5* have 6 seats each
- **WHEN** they click *Mesa 4* and then *Mesa 5* on the plan
- **THEN** the form says that 6 seats are missing and then that everyone fits, and *Reservar* sends both

#### Scenario: Suggested
- **GIVEN** *Mesa 3* is the smallest one where 5 people fit
- **WHEN** the user types 5 people with the plan in view
- **THEN** *Mesa 3* is chosen on the plan, until they choose another one

#### Scenario: Full dinner
- **GIVEN** all the tables are reserved for that dinner
- **WHEN** the plan is shown for it
- **THEN** every table is reserved, and the form says that no table is left

### Requirement: Before there is a time
Until the day and time are valid, the plan in the form SHALL show the restaurant without saying which tables are reserved, SHALL NOT let any be chosen, and SHALL say what has to be filled in first.

#### Scenario: Form just opened
- **GIVEN** the last choice was *Plano*
- **WHEN** the user opens a new reservation
- **THEN** the plan is drawn, no table can be chosen, and it says to type the time first

### Requirement: Tables that aren't on the plan
While the form shows the plan, the tables that the list would offer and that aren't on the plan SHALL be offered below it, with the same rules. Without any, nothing SHALL be shown there.

#### Scenario: New table
- **GIVEN** a manager created *Mesa 12* and didn't put it on the plan
- **WHEN** the user looks at the plan for a dinner when nobody has reserved it
- **THEN** *Mesa 12* is below the plan and can be chosen

#### Scenario: Suggested table without a place
- **GIVEN** *Mesa 12* isn't on the plan and is the one that fits best
- **WHEN** the form suggests it
- **THEN** it is shown as chosen below the plan

### Requirement: The plan looks like the place
The plan SHALL draw the walls, the openings with a different sign for each kind, the name of each block, and each table as a rectangle with its name, in the light and the dark theme. *Servicio* SHALL look different from where customers sit. A name that doesn't fit in its table SHALL be shortened, and written whole when the table is pointed at, touched or has the focus.

#### Scenario: Find the way
- **WHEN** someone who knows the restaurant looks at the plan
- **THEN** they can tell the entrance, the kitchen, the walls and the windows without an explanation

#### Scenario: Long name
- **GIVEN** a table of 2 by 2 squares is named *Mesa del ventanal*
- **WHEN** the user points at it
- **THEN** its whole name and its seats are written

### Requirement: The plan fits in the form
The plan in the form SHALL show only the part of the grid that is drawn, and SHALL NOT be able to be changed there. A table on it SHALL be at least 2.5rem on each side. When it doesn't all fit, the plan SHALL scroll within its own frame, and the form SHALL NOT scroll sideways.

#### Scenario: Usual laptop
- **GIVEN** the window is 1366 by 768 and the drawing takes 24 by 16 squares
- **WHEN** the form shows the plan
- **THEN** all of it is in view, beside the other fields

#### Scenario: Smallest window
- **WHEN** the window is 800 by 600 and the form shows the plan
- **THEN** every field, table and button can be reached, and the form doesn't scroll sideways
