# tickets Specification

## Purpose

The restaurant's "talonarios": the numbered ticket of each order, what it says and how it fits the paper, how it is seen or saved as a PDF, and the screen where a manager checks that every number of a day is accounted for.

## Requirements

### Requirement: Content of a ticket
Every order SHALL have a ticket with, from top to bottom: the restaurant's name in capitals, the header text, *Talonario N°* with the order's daily number, its date and time, the customer, the dishes, the total, *Atendido por* with who registered it, and the footer text. Each dish SHALL have its quantity, its name and the amount of its line, and its note below. A text that is empty SHALL leave no gap.

#### Scenario: Typical ticket
- **GIVEN** *Ana* registered #12 for *Carla* at 12:41 on 20 December, with 2 *Hamburguesa clásica* at Bs 18,00 and 1 *Coca-Cola* at Bs 8,00 with the note *sin hielo*
- **WHEN** its ticket is read
- **THEN** it says *Talonario N° 12*, *20/12 12:41*, *Cliente: Carla*, *2 Hamburguesa clásica* with *Bs 36,00*, *1 Coca-Cola* with *Bs 8,00* and *sin hielo* below it, *TOTAL* with *Bs 44,00*, and *Atendido por: Ana*

#### Scenario: Name, header and footer
- **GIVEN** the restaurant is *Pensión Doña Rosa*, the header is *Av. 6 de Agosto 1234* and *Tel. 2 241 5566* on two lines, and the footer is *Gracias*
- **WHEN** a ticket is read
- **THEN** it starts with *PENSIÓN DOÑA ROSA* and those two lines, and ends with *Gracias*, all centred

#### Scenario: No header or footer
- **GIVEN** neither text was ever saved
- **WHEN** a ticket is read
- **THEN** the number comes right after the restaurant's name, and nothing after *Atendido por*

#### Scenario: Data without a restaurant name
- **GIVEN** the data is from before the app asked for the restaurant's name, and has none
- **WHEN** a ticket is read
- **THEN** it has everything else, without a blank line in place of the name

### Requirement: Date of a ticket
A ticket SHALL show the business date of its order and the time at which it was registered, not the calendar date nor when the ticket is read.

#### Scenario: After midnight
- **GIVEN** #58 was registered at 00:30 on 21 December, in the business day of the 20th
- **WHEN** its ticket is read
- **THEN** it says *20/12 00:30*

#### Scenario: Start of the business day
- **GIVEN** #59 was registered at 03:59 and #1 at 04:00 on 21 December
- **WHEN** their tickets are read
- **THEN** they say *20/12 03:59* and *21/12 04:00*

#### Scenario: Read on another day
- **WHEN** the ticket of an order of last week is read today
- **THEN** it has the date and time of the order

### Requirement: The ticket follows the order
A ticket SHALL show the order as it is now, with the names and prices kept in the order, and the restaurant's current name, texts and paper width. An order to take away SHALL say *Para llevar*. One for here SHALL say nothing about it.

#### Scenario: Edited order
- **GIVEN** #7 was registered with 2 *Silpancho* and edited to 1
- **WHEN** its ticket is read
- **THEN** it has 1 *Silpancho* and the new total, with the same number, date and time

#### Scenario: Menu changed later
- **GIVEN** #7 has *Silpancho* at Bs 35,00, and a manager later renamed it and changed its price
- **WHEN** its ticket is read
- **THEN** it says *Silpancho* and *Bs 35,00*

#### Scenario: Short name
- **GIVEN** the menu has the short name *Hamb.* for *Hamburguesa clásica*
- **WHEN** the ticket of an order with it is read
- **THEN** it says *Hamburguesa clásica*

#### Scenario: To take away
- **WHEN** the tickets of an order to take away and of one for here are read
- **THEN** only the first one says *Para llevar*

### Requirement: Ticket of a cancelled order
The ticket of a cancelled order SHALL keep its number and content, and SHALL say *ANULADO* and the reason above the number. For one that was undone when it was registered, the reason SHALL be *Deshecho al registrar*.

#### Scenario: Cancelled with a reason
- **GIVEN** #7 was cancelled because *El cliente se fue*
- **WHEN** its ticket is read
- **THEN** it says *ANULADO* and *Motivo: El cliente se fue*, and has its number, dishes and total

#### Scenario: Undone when it was registered
- **GIVEN** #9 was undone right after registering it
- **WHEN** its ticket is read
- **THEN** it says *ANULADO* and *Motivo: Deshecho al registrar*

### Requirement: The ticket fits the paper
A ticket SHALL be lines of text of the same number of columns: 48 on 80 mm paper and 32 on 58 mm. No line SHALL be longer and nothing SHALL be cut: a text that doesn't fit SHALL continue on the next line, between words when it can. Amounts SHALL be whole and aligned at the right edge, on the first line of their dish.

#### Scenario: Long dish name
- **GIVEN** a dish of 60 characters on 58 mm paper
- **WHEN** the ticket is read
- **THEN** its name takes several lines, one below the other, and its amount is on the first one

#### Scenario: Long word
- **WHEN** a customer's name is one word of 40 characters on 58 mm paper
- **THEN** it continues on the next line, and no letter is missing

#### Scenario: Large amount
- **WHEN** a line costs Bs 9.899.999,01 on 58 mm paper
- **THEN** the amount is whole, and the name still has room next to it

#### Scenario: Paper width changed
- **GIVEN** a ticket was seen at 80 mm
- **WHEN** a manager saves 58 mm and the same ticket is read again
- **THEN** its lines have 32 columns and it says the same

### Requirement: Characters of a ticket
A ticket SHALL only have characters that a receipt printer for western languages can print, which include every letter and sign of Spanish. An accented letter that such a printer doesn't have SHALL lose its accent, and anything else SHALL be shown as *?*. The order itself SHALL NOT change.

#### Scenario: Spanish
- **WHEN** a ticket has *¡Ñoquis con ají, güisqui y café!* in a note
- **THEN** it is shown exactly like that

#### Scenario: Emoji
- **WHEN** a customer was registered as *Carla 🍔*
- **THEN** the ticket says *Carla ?*, and the order's card still says *Carla 🍔*

### Requirement: Read a ticket
The backend SHALL give the ticket of any order, of any business day and status, as the lines to print and which of them are in bold. It SHALL NOT need a current user or manager access, and SHALL NOT change or record anything. An order that doesn't exist SHALL be refused with `order_not_found`.

#### Scenario: Nobody is working
- **WHEN** a request with a valid app token and no current user reads the ticket of an order of yesterday
- **THEN** the ticket is returned

#### Scenario: Unknown order
- **WHEN** the ticket of the order with ID 999 is read and there is none
- **THEN** the response is 404 with error code `order_not_found`

### Requirement: See a ticket
*Ver ticket* SHALL open a dialog with the ticket as the printer will print it, line by line, the order's status and the paper width. It SHALL be readable whole in the smallest window, by scrolling if needed. It SHALL look like paper in the dark theme too. *Cerrar* and Esc SHALL close it, except from the click on *Generar PDF* until that ends, so that the dialog can say how it ended.

#### Scenario: Ticket of today
- **WHEN** the user opens the ticket of #12
- **THEN** the dialog is called *Ticket del pedido #12*, and shows its lines and *papel de 80 mm*

#### Scenario: Ticket of another day
- **WHEN** the user opens the ticket of an order of 20 December, found on a later day
- **THEN** the title has its date, *#12 · 20 dic*

#### Scenario: It changes meanwhile
- **GIVEN** the ticket of #12 is open
- **WHEN** another window cancels #12, or changes the restaurant's name
- **THEN** the ticket shows it without a reload

#### Scenario: No restaurant name
- **GIVEN** the data has no restaurant name
- **WHEN** a ticket is open
- **THEN** the dialog, outside the ticket, says that the name is missing and that it is set in *Ajustes*

#### Scenario: It can't be loaded
- **WHEN** the ticket can't be loaded
- **THEN** the dialog says so and offers *Reintentar*

#### Scenario: Closing while a PDF is being saved
- **GIVEN** the user clicked *Generar PDF*, and is choosing a place or the file isn't written yet
- **WHEN** they press Esc or click *Cerrar* in the ticket
- **THEN** it stays open. It can be closed once the PDF is saved or refused, or no place was chosen

### Requirement: Save a ticket as a PDF
*Generar PDF* in that dialog SHALL be offered whenever the ticket is in view. In the desktop app it SHALL ask where to save the file, suggesting a name with the business date and the number, such as *talonario-2026-12-20-N12.pdf*, and the file SHALL be created only after a place is chosen. Anywhere else, the file SHALL be downloaded with that name. The dialog SHALL then say that it was saved and with which name. No PDF SHALL ever be created by itself.

#### Scenario: Save
- **WHEN** *Ana* clicks *Generar PDF* on #12 and accepts the suggested name in a folder
- **THEN** that folder has the PDF, and the dialog says *PDF guardado: talonario-2026-12-20-N12.pdf*

#### Scenario: Leaving the system's dialog
- **WHEN** the user cancels the choice of a place
- **THEN** there is no file, nothing is recorded, and the ticket is still open

#### Scenario: Double click
- **WHEN** the user double-clicks *Generar PDF*
- **THEN** the place is asked for once

#### Scenario: Outside the desktop app
- **GIVEN** the app is used in a browser, which has no system dialog to choose a place
- **WHEN** the user clicks *Generar PDF* on #12
- **THEN** the browser downloads *talonario-2026-12-20-N12.pdf*, and the dialog says *PDF descargado: talonario-2026-12-20-N12.pdf*

#### Scenario: The same file everywhere
- **WHEN** the ticket of #12 is saved from the desktop app and downloaded from a browser
- **THEN** both files are identical, and each one is in the history of the order with who made it

### Requirement: The PDF is the same ticket
The PDF SHALL have the same lines as the ticket on screen, the same ones in bold, on one page as wide as the chosen paper and as long as the ticket. Its text SHALL be selectable. It SHALL open without internet and without any font of this laptop.

#### Scenario: Same text
- **GIVEN** the ticket of #12 is open
- **WHEN** it is saved as a PDF and the text of the file is read
- **THEN** it is the text of the dialog, line by line, with its accents

#### Scenario: Paper width
- **WHEN** the same ticket is saved with 80 mm and with 58 mm paper
- **THEN** the pages are 80 and 58 mm wide

#### Scenario: Long order
- **WHEN** an order of 50 dishes with notes is saved
- **THEN** the PDF has one page with all of them

#### Scenario: Cancelled order
- **WHEN** the ticket of a cancelled order is saved
- **THEN** the PDF says *ANULADO* and the reason

### Requirement: The PDF can't be saved
When the file can't be written, the request SHALL be refused with `ticket_pdf_failed`, nothing SHALL be recorded, and no incomplete file SHALL be left. A file that already had that name SHALL stay as it was. The dialog SHALL say so, stay open, and let the user try again.

#### Scenario: The folder went away
- **GIVEN** the user chose a folder on a USB stick
- **WHEN** the stick is removed before the file is written
- **THEN** the dialog says that the PDF couldn't be saved, and *Generar PDF* can be used again

#### Scenario: Name without `.pdf`
- **WHEN** the user writes the name *carla*
- **THEN** the file is saved as *carla.pdf*

#### Scenario: Name without `.pdf` that is taken
- **GIVEN** the folder has a *carla.pdf*
- **WHEN** the user writes the name *carla*, so the system doesn't ask whether to replace it
- **THEN** it is refused with `ticket_pdf_failed` and *carla.pdf* is as it was

#### Scenario: Not a place in this laptop
- **WHEN** a request gives an empty path or one that isn't absolute
- **THEN** it is refused with `bad_request`

### Requirement: Talonarios of a day
*Administrar → Talonarios* SHALL list every order of one business day by its number, from 1 up, each with its time, customer, status and total, and *Ver ticket*. A cancelled or undone one SHALL be *anulado*, with its reason, and any other *emitido*. It SHALL say which day it is and how many there are of each. It SHALL have no total of money.

#### Scenario: Today
- **GIVEN** #1 is *Entregado*, #2 was cancelled because *Pedido repetido*, #3 was undone and #4 is *Nuevo*
- **WHEN** a manager opens *Talonarios*
- **THEN** it lists 1 to 4, with 1 and 4 *emitido*, 2 *anulado* with *Pedido repetido*, 3 *anulado* with *Deshecho al registrar*, and says *2 emitidos · 2 anulados*

#### Scenario: Order after midnight
- **GIVEN** #58 was registered at 00:30 on 21 December
- **WHEN** a manager looks at the 20th and at the 21st
- **THEN** #58 is only in the 20th, at 00:30

#### Scenario: No orders
- **WHEN** the day has none
- **THEN** the screen says so, and says nothing about the numbering

#### Scenario: See a ticket from the list
- **WHEN** a manager clicks *Ver ticket* on #2
- **THEN** its ticket opens, with *ANULADO*, and closing it goes back to the list as it was

#### Scenario: It can't be loaded
- **WHEN** the day can't be loaded
- **THEN** the screen says so and offers *Reintentar*. It doesn't look like a day without orders

### Requirement: Choose the day
*Talonarios* SHALL open on the current business day. The user SHALL be able to go to the previous or the next day, pick one in a calendar in Spanish, with the mouse or the keyboard, and go back to today. A day after the current business day SHALL NOT be offered.

#### Scenario: Yesterday
- **WHEN** the user clicks *Día anterior*
- **THEN** yesterday's numbers are listed, and *Hoy* goes back

#### Scenario: Pick a date
- **WHEN** the user opens the calendar, goes to the month before and picks the 5th
- **THEN** the calendar closes and that day's numbers are listed

#### Scenario: Today is the last one
- **GIVEN** the current business day is in view
- **WHEN** the user looks for the next one
- **THEN** *Día siguiente* is disabled, and so are the later days in the calendar

#### Scenario: Before 04:00
- **WHEN** a manager opens *Talonarios* at 02:00 on 21 December
- **THEN** it shows the 20th as today, and the 21st can't be chosen

#### Scenario: A system in another language
- **GIVEN** the laptop's system is in English
- **WHEN** the calendar is open
- **THEN** its months and days are in Spanish, and the week starts on Monday

### Requirement: Missing numbers
For each day with orders, *Talonarios* SHALL say whether every number from 1 to the last one has its order. If some don't, it SHALL say which, as a warning. Cancelled and undone orders SHALL NOT count as missing.

#### Scenario: All there
- **GIVEN** the day has #1 to #40, and some of them are *anulado*
- **WHEN** the day is in view
- **THEN** it says *Sin saltos en la numeración*

#### Scenario: Some missing
- **GIVEN** the data was changed outside the app, and the day has 1, 2, 4 and 8
- **WHEN** the day is in view
- **THEN** it warns that 3 and 5 to 7 are missing

#### Scenario: The first one is missing
- **GIVEN** the lowest number of the day is 2
- **WHEN** the day is in view
- **THEN** it warns that 1 is missing

### Requirement: Talonarios stay current
*Talonarios* SHALL show every saved change to the orders of the day in view without a reload. While nobody has chosen another day, it SHALL go on to the new business day when it starts. A day that was chosen SHALL stay.

#### Scenario: Cancelled in another window
- **GIVEN** today's numbers are in view
- **WHEN** another window cancels #4
- **THEN** #4 is *anulado* here, and the counts change

#### Scenario: New business day
- **GIVEN** the screen is on today, and it is 03:59
- **WHEN** the new business day starts
- **THEN** within two minutes it shows the new day, without orders

#### Scenario: Another day was chosen
- **GIVEN** the user chose the 5th
- **WHEN** a new business day starts
- **THEN** the 5th is still in view, and *Hoy* goes to the new day

### Requirement: Read a day's numbers
The backend SHALL give the orders of any business day by number, which numbers are missing, and the current business day. Without a day, it SHALL give the current one. A day that isn't a date SHALL be refused with `bad_request`. Like the other data, reading it SHALL NOT need manager access.

#### Scenario: Without a day
- **WHEN** a request at 02:00 on 21 December doesn't say a day
- **THEN** the answer has the orders of the 20th, and says that the 20th is the current one

#### Scenario: Not a date
- **WHEN** a request asks for *2026-02-30* or *ayer*
- **THEN** it is refused with `bad_request`

### Requirement: Simulated printing
Until the app can print, *Imprimir* in the dialog of a ticket SHALL show the ticket coming out of a printer that is labelled as a simulation. When it ends, the dialog SHALL say that it was a simulation, that no paper came out and that no printer is connected. It SHALL NOT say that the ticket was printed. Nothing SHALL be sent to a printer nor recorded, and the ticket SHALL NOT change.

#### Scenario: Print
- **WHEN** the user clicks *Imprimir* on the ticket of #12
- **THEN** the ticket comes out of the printer, and the dialog says *Simulación: no salió ningún papel. Todavía no hay una impresora conectada.*

#### Scenario: Nothing is recorded
- **WHEN** the user clicks *Imprimir* on #12 twice, one after the other
- **THEN** the history of #12 is as it was, and its ticket never says *COPIA*

#### Scenario: Double click
- **WHEN** the user double-clicks *Imprimir*
- **THEN** the ticket comes out once

#### Scenario: Closing meanwhile
- **GIVEN** the ticket is still coming out
- **WHEN** the user presses Esc or clicks *Cerrar*
- **THEN** the dialog closes at once

#### Scenario: Reduced motion
- **GIVEN** the operating system's reduce-motion setting is on
- **WHEN** the user clicks *Imprimir*
- **THEN** nothing moves, and the dialog says at once that it was a simulation
