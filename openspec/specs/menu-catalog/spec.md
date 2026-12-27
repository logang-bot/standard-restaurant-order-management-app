# menu-catalog Specification

## Purpose

The restaurant's menu: its categories and items, the rules that keep them consistent, and the Manage screens where they are created, edited, ordered, hidden and marked sold out.

## Requirements

### Requirement: Create and edit categories
A manager SHALL be able to create a category with a name and a colour, and to change both later. The name is required, up to 40 characters. The colour SHALL be one of eight named ones: orange, red, mustard, brown, blue, purple, green and pink. A new category's form SHALL suggest a colour no other category uses, while there is one.

#### Scenario: Create a category
- **WHEN** a manager enters *Sopas*, picks a colour and confirms
- **THEN** *Sopas* appears last in the list with that colour, visible, and a message confirms it was created

#### Scenario: Name missing
- **WHEN** a manager confirms with a name that is empty or only spaces
- **THEN** nothing is saved and *Escriba el nombre de la categoría.* is shown at the name field

#### Scenario: Colour outside the list
- **WHEN** a request sets a colour that isn't one of the eight
- **THEN** it is refused with error code `bad_request` and nothing changes

#### Scenario: Change the colour
- **WHEN** a manager changes a category's colour
- **THEN** its items show the new colour in the item list

### Requirement: Create and edit items
A manager SHALL be able to create an item and edit all of its details: name (required, up to 60 characters), category (required, exactly one), price (required), description (optional, up to 300), short name (optional, up to 20), *Popular*, and whether it is available today. Spaces around texts SHALL be removed. Editing SHALL also allow hiding or showing it.

#### Scenario: Create an item
- **WHEN** a manager enters *Salteña de queso*, picks *Salteñas*, enters the price 7 and confirms
- **THEN** the item appears in the list with *Bs 7,00*, visible and available, and a message confirms it was added

#### Scenario: Category already chosen
- **GIVEN** the list is filtered by *Bebidas*
- **WHEN** a manager opens the form for a new item
- **THEN** *Bebidas* is already selected

#### Scenario: Several fields wrong
- **WHEN** a manager confirms an empty form
- **THEN** the name and price fields each show what is missing, the first of them gets the focus, and nothing is saved

#### Scenario: Description is not needed
- **WHEN** a manager saves an item without a description or a short name
- **THEN** it is saved

### Requirement: Price input
A price SHALL be stored as whole centavos, above 0 and at most Bs 99.999,99. The field SHALL accept a comma or a dot before one or two decimals, dots between thousands, and an optional *Bs* in front. Text that isn't clearly an amount SHALL be refused, never guessed or rounded.

#### Scenario: Accepted ways to write a price
- **WHEN** a manager enters `12`, `12,5`, `12,50`, `12.50`, `Bs 12,50` or `1.234,50`
- **THEN** the price is 1200, 1250, 1250, 1250, 1250 and 123450 centavos respectively

#### Scenario: A dot before three digits separates thousands
- **WHEN** a manager enters `1.234`
- **THEN** the price is Bs 1.234,00

#### Scenario: Refused prices
- **WHEN** a manager enters an empty text, `0`, `-5`, `12,345`, `1,2,3`, `doce` or `100000`
- **THEN** nothing is saved and the price field explains what to write

#### Scenario: The amount understood is shown
- **WHEN** a manager enters `12,5` and leaves the field
- **THEN** the field shows `12,50`

### Requirement: Unique names
Two visible categories SHALL NOT have the same name, nor SHALL two visible items of the same category. Names SHALL be compared ignoring case, accents and repeated or surrounding spaces. This SHALL be checked when something is created, renamed, moved to another category or shown again. A refused save SHALL change nothing.

#### Scenario: Same category name with other case and accents
- **GIVEN** a visible category *Salteñas*
- **WHEN** a manager creates *SALTENAS*
- **THEN** it is refused with error code `category_name_taken`, and the name field says a category with that name already exists

#### Scenario: Same item name in the same category
- **GIVEN** a visible item *Café* in *Bebidas*
- **WHEN** a manager creates or renames another visible item of *Bebidas* to *cafe*
- **THEN** it is refused with error code `item_name_taken`, shown at the name field

#### Scenario: Same item name in another category
- **GIVEN** a visible item *Especial* in *Platos*
- **WHEN** a manager creates *Especial* in *Sándwiches*
- **THEN** it is saved

#### Scenario: Moving into a category that has the name
- **GIVEN** visible items called *Especial* in both *Platos* and *Sándwiches*
- **WHEN** a manager moves one of them to the other's category
- **THEN** it is refused with error code `item_name_taken` and the item stays where it was

#### Scenario: Showing an item whose name is now used
- **GIVEN** a hidden *Flan* and a visible *Flan* in *Postres*
- **WHEN** a manager shows the hidden one
- **THEN** it is refused with error code `item_name_taken` and stays hidden

#### Scenario: Showing a category whose name is now used
- **GIVEN** a hidden *Desayunos* and a visible *Desayunos*
- **WHEN** a manager shows the hidden one
- **THEN** it is refused with error code `category_name_taken` and stays hidden

#### Scenario: Correcting only case or accents
- **WHEN** a manager renames *Cafe* to *Café* and no other visible item of the category has that name
- **THEN** it is saved

### Requirement: Hide and show categories
A manager SHALL be able to hide a category and show it again. A category with visible items SHALL NOT be hidden: the refusal, error code `category_has_visible_items`, SHALL tell the manager to move or hide its items first. A hidden category SHALL stay in the category list with an *Oculta* tag.

#### Scenario: Category with visible items
- **GIVEN** *Sopas* has a visible item
- **WHEN** a manager hides *Sopas*
- **THEN** it is refused, *Sopas* stays visible, and the message says its items must be moved or hidden first

#### Scenario: Category with no visible items
- **GIVEN** *Sopas* has no items, or only hidden ones
- **WHEN** a manager hides it
- **THEN** it gets the *Oculta* tag, and its items don't change

### Requirement: Hide and show items
A manager SHALL be able to hide an item and show it again. An item SHALL NOT be visible in a hidden category: creating, moving or showing one there SHALL be refused with error code `category_hidden`. Hiding SHALL keep every other detail, including the *Popular* mark and its place in the order.

#### Scenario: Hide and show an item
- **GIVEN** a *Popular* item
- **WHEN** a manager hides it and later shows it again
- **THEN** while hidden it has an *Oculto* tag, and afterwards it is still *Popular* and in the same place

#### Scenario: Show an item of a hidden category
- **GIVEN** a hidden item in a hidden category
- **WHEN** a manager shows the item
- **THEN** it is refused, and the message says to show the category first

#### Scenario: Visible item into a hidden category
- **WHEN** a manager moves a visible item into a hidden category, or creates one there
- **THEN** it is refused and nothing changes

#### Scenario: Hidden item into a hidden category
- **WHEN** a manager moves a hidden item into a hidden category
- **THEN** it is saved

### Requirement: Nothing is deleted
The app SHALL NOT offer a way to delete a category or an item, in its screens or its API.

#### Scenario: No delete action
- **WHEN** a manager looks for a way to remove an item
- **THEN** the only one is hiding it, and the item can always be shown again

### Requirement: Popular mark
A manager SHALL be able to turn an item's *Popular* mark on and off from the item list with one click, without opening the form.

#### Scenario: Mark as popular
- **WHEN** a manager clicks an item's star
- **THEN** the item is marked *Popular*, and it still is after restarting the app

### Requirement: Sold out for the business day
A manager SHALL be able to mark an item sold out, or available again, with one click in the item list. Anyone who is working SHALL be able to do the same from the order view, without a PIN. A mark SHALL count only during the business day it was made and SHALL end by itself when the next one starts, whether or not the app was running.

#### Scenario: Mark sold out
- **WHEN** a manager switches an item from *Disponible* to *Agotado*
- **THEN** the item shows *Agotado*, and still does after restarting the app on the same business day

#### Scenario: Available again the same day
- **GIVEN** an item sold out today
- **WHEN** a manager switches it back
- **THEN** it shows *Disponible*

#### Scenario: After midnight, before the day ends
- **GIVEN** an item marked sold out at 23:00
- **WHEN** it is 03:59
- **THEN** it is still sold out

#### Scenario: Marked after midnight
- **GIVEN** an item marked sold out at 01:00
- **WHEN** it is 04:00 on the same calendar day
- **THEN** it is available

#### Scenario: Laptop off overnight
- **GIVEN** an item marked sold out, and the laptop then turned off
- **WHEN** the app opens after the next business day started
- **THEN** the item is available without anyone doing anything

#### Scenario: App left open overnight
- **GIVEN** the item list is open and shows an item as *Agotado*
- **WHEN** the next business day starts
- **THEN** the list shows it as *Disponible* within two minutes, without a reload

#### Scenario: Marked from the order view
- **GIVEN** *Ana*, a receptionist, is the current user
- **WHEN** she marks *Chairo* sold out from its tile
- **THEN** the item list in Administrar shows it as *Agotado*, and the mark ends when the next business day starts

### Requirement: Display order
Categories SHALL have an order, and items an order within their category. The item list SHALL follow category order, then item order. A new category, a new item, and an item moved to another category SHALL go last.

#### Scenario: New item
- **GIVEN** *Bebidas* has ten items
- **WHEN** a manager creates another
- **THEN** it is the eleventh of *Bebidas*

#### Scenario: Item moved to another category
- **WHEN** a manager moves the first item of *Platos* to *Sopas*
- **THEN** it is the last of *Sopas*, and the others of *Platos* keep their order

### Requirement: Reorder by dragging or with the keyboard
A manager SHALL be able to reorder categories, and the items of one category, by dragging a handle or with the keyboard. The new order SHALL be saved on drop. If it can't be saved, the previous order SHALL come back with an error message. Items SHALL be reorderable only while the list shows a single category; *Todos* SHALL say so.

#### Scenario: Drag a category
- **WHEN** a manager drags *Bebidas* above *Platos* and drops it
- **THEN** *Bebidas* is above *Platos*, and still is after restarting the app

#### Scenario: Use the keyboard
- **WHEN** a manager focuses a handle, presses Space, moves with the arrows and presses Space again
- **THEN** the row is saved in its new place, and each step is announced in Spanish to screen readers

#### Scenario: Cancel with Esc
- **WHEN** a manager presses Esc while moving a row
- **THEN** it returns to where it was and nothing is saved

#### Scenario: Saving fails
- **WHEN** a row is dropped and the backend can't be reached
- **THEN** the list goes back to the previous order and an error message is shown

#### Scenario: Hidden items left out of the list
- **GIVEN** a category with items A, B (hidden), C and D, and the list leaves hidden items out
- **WHEN** a manager moves D just before C
- **THEN** the order is A, B, D, C

#### Scenario: All categories shown
- **WHEN** the item list shows *Todos*
- **THEN** there are no handles, and a hint says to choose a category to change the order

### Requirement: Item list
The *Productos* section SHALL list items with their category and colour, price, description, *Popular* and today's availability. It SHALL be filterable by category, showing how many items each has, and SHALL have a control to show hidden items or leave them out. Hidden items SHALL be shown at first.

#### Scenario: Filter by category
- **WHEN** a manager picks *Sopas*
- **THEN** only items of *Sopas* are listed

#### Scenario: Leave out hidden items
- **WHEN** a manager turns off showing hidden items
- **THEN** items with the *Oculto* tag are no longer listed, and the counts match what is listed

#### Scenario: New item outside the current filter
- **GIVEN** the list is filtered by *Sopas*
- **WHEN** a manager creates an item in *Postres*
- **THEN** the list changes so that the new item is in view and highlighted briefly

### Requirement: Empty menu
While there is nothing to list, the screens SHALL say what to do next.

#### Scenario: No categories yet
- **GIVEN** a new database
- **WHEN** a manager opens *Productos*
- **THEN** it says to create a category first, with a button that opens *Categorías*, and an item can't be created

#### Scenario: Categories but no items
- **WHEN** there is a visible category and no items
- **THEN** *Productos* says there are no items yet and offers to create the first

#### Scenario: Menu can't be loaded
- **WHEN** the menu can't be loaded
- **THEN** the screen says so and offers to try again, and never shows the empty-menu text

### Requirement: Forms keep what was typed
A form SHALL keep what was typed when a save is refused or fails, and SHALL show the error at its field, or in the form when it belongs to none. Clicking outside a form SHALL NOT close it. While saving, a second click SHALL NOT save twice.

#### Scenario: Refused by the backend
- **WHEN** a save is refused because the name is taken
- **THEN** the form stays open with everything typed and the error is at the name field

#### Scenario: Click outside
- **WHEN** a manager clicks outside an open form
- **THEN** the form stays open

#### Scenario: Cancel
- **WHEN** a manager clicks *Cancelar* or presses Esc
- **THEN** the form closes and nothing is saved

#### Scenario: Double click on save
- **WHEN** a manager double-clicks the button that creates an item
- **THEN** exactly one item is created

#### Scenario: The menu changes while editing
- **GIVEN** an item's form is open with unsaved changes
- **WHEN** the menu changes from another window or a new business day starts
- **THEN** what was typed is still there, and saving changes only the details the manager edited

### Requirement: Live menu changes
After every saved change to the menu, the backend SHALL publish a `menu.changed` event, and every open window SHALL then show the current menu. A refused change SHALL NOT publish it.

#### Scenario: Two windows
- **GIVEN** two windows show the item list
- **WHEN** a price is changed in one
- **THEN** the other shows the new price without a reload

#### Scenario: Refused change
- **WHEN** a change is refused
- **THEN** no `menu.changed` event is published

### Requirement: Unknown category or item
A request naming a category or item that doesn't exist SHALL be refused with error code `menu_entry_not_found` and SHALL change nothing.

#### Scenario: Item that doesn't exist
- **WHEN** a request changes the item with ID 999 and there is none
- **THEN** the response is 404 with error code `menu_entry_not_found`

#### Scenario: Reorder next to another category's item
- **WHEN** a request moves an item before an item of a different category
- **THEN** it is refused with error code `bad_request` and the order doesn't change
