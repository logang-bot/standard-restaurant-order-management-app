# Spec Delta

## ADDED Requirements

### Requirement: Export the sales
While the sales of a period are in view, *Ventas* SHALL offer *Exportar a Excel*, which makes an Excel file with the sales of the days in view. It SHALL ask where to save it each time, suggesting a name with those days. The file SHALL be created only after a place is chosen, and never by itself. A period without any order SHALL NOT offer it.

#### Scenario: A month
- **GIVEN** *Mes pasado* is in view, and it is 1 to 31 December 2026
- **WHEN** a manager clicks *Exportar a Excel* and accepts the suggested name in a folder
- **THEN** that folder has *ventas-2026-12-01-a-2026-12-31.xlsx*, with the sales of those days

#### Scenario: One day
- **GIVEN** *Hoy* is in view at 02:00 on 21 December
- **WHEN** a manager clicks *Exportar a Excel*
- **THEN** the suggested name is *ventas-2026-12-20.xlsx*

#### Scenario: Leaving the system's dialog
- **WHEN** the manager cancels the choice of a place
- **THEN** there is no file, nothing is said, and *Ventas* is as it was

#### Scenario: Name without `.xlsx`
- **WHEN** the manager writes the name *diciembre*
- **THEN** the file is saved as *diciembre.xlsx*

#### Scenario: While another period loads
- **GIVEN** today is in view, and *Mes pasado* was chosen and hasn't loaded yet
- **WHEN** the manager clicks *Exportar a Excel*
- **THEN** the file has today's sales, which are the ones in view

#### Scenario: Only cancelled orders
- **GIVEN** every order of the period was cancelled
- **WHEN** a manager looks at it
- **THEN** *Exportar a Excel* is there

#### Scenario: No orders
- **WHEN** the period in view has no orders, or its sales couldn't be loaded
- **THEN** *Exportar a Excel* isn't there

#### Scenario: No orders while a file is being made
- **GIVEN** the file of *Mes pasado* is being made
- **WHEN** the manager chooses a period without orders
- **THEN** the button still says *Generando archivo…*, and how it ended is said there too
- **AND** once it ended, *Exportar a Excel* isn't there until a period with orders is in view

### Requirement: Say that the file is being made
From when the place is chosen until the file is complete, the button SHALL have a spinner and say *Generando archivo…*. A click on it meanwhile SHALL do nothing. The rest of the app SHALL go on working.

#### Scenario: A year of orders
- **GIVEN** a period with a year of orders is in view
- **WHEN** a manager chooses where to save the file
- **THEN** the button says *Generando archivo…* with a spinner until the file is complete, and then says *Exportar a Excel* again

#### Scenario: Double click
- **WHEN** a manager double-clicks *Exportar a Excel*
- **THEN** the place is asked for once, and there is one file

#### Scenario: Another period meanwhile
- **GIVEN** the file of *Mes pasado* is being made
- **WHEN** the manager chooses *Hoy*
- **THEN** today's sales are shown, and the file has those of the month

#### Scenario: Another section meanwhile
- **GIVEN** the file is being made, and the PIN-free mode is off
- **WHEN** the manager opens *Productos* and comes back to *Ventas*
- **THEN** the button still says *Generando archivo…*, or how it ended if it already did

#### Scenario: With the keyboard
- **WHEN** a manager starts the export with Enter
- **THEN** the button keeps the focus while the file is made and afterwards

#### Scenario: Reduced motion
- **GIVEN** the system's reduce-motion setting is on
- **WHEN** the file is being made
- **THEN** the button says *Generando archivo…*, and nothing depends on seeing the spinner turn

### Requirement: Say how the export ended
When the file is complete, *Ventas* SHALL say so below the button, with the name it was saved with. When it failed, it SHALL say that instead. Either SHALL stay until the next export, and a screen reader SHALL read it by itself.

#### Scenario: Saved
- **WHEN** the file is complete
- **THEN** it says *Archivo guardado: ventas-2026-12-01-a-2026-12-31.xlsx*

#### Scenario: The next export
- **GIVEN** it says that a file was saved
- **WHEN** the manager clicks *Exportar a Excel* again
- **THEN** that text goes away before the place is asked for

### Requirement: Export outside the desktop app
Where there is no system dialog to choose a place, *Exportar a Excel* SHALL download the same file with the suggested name, and say *Archivo descargado* with that name.

#### Scenario: In a browser
- **GIVEN** the app is used in a browser, with 1 to 31 December in view
- **WHEN** a manager clicks *Exportar a Excel*
- **THEN** the browser downloads *ventas-2026-12-01-a-2026-12-31.xlsx*, and *Ventas* says *Archivo descargado: ventas-2026-12-01-a-2026-12-31.xlsx*

### Requirement: The summary in the file
The first sheet, *Resumen*, SHALL have the restaurant's name, the days, when the file was made, what the amounts are, and everything that *Ventas* shows for those days: the total, the orders and the average, the sales by day or by month, by hour, by category and by service, every dish, and the cancelled orders with their reasons. Its figures SHALL be those of *Ventas*.

#### Scenario: Same figures
- **GIVEN** *Este mes* is in view
- **WHEN** it is exported and no order changes meanwhile
- **THEN** each figure of *Resumen* is the one that *Ventas* shows

#### Scenario: What the amounts are
- **WHEN** someone opens the file
- **THEN** *Resumen* says that it adds up the orders that weren't cancelled, also those not delivered yet, and that the app doesn't record payments

#### Scenario: More than 10 dishes
- **GIVEN** 14 different dishes were sold and *Ventas* shows the first 10
- **WHEN** the period is exported
- **THEN** *Resumen* has all 14, by quantity

#### Scenario: One day
- **WHEN** a single day is exported
- **THEN** *Resumen* has no sales by day, as *Ventas*

#### Scenario: More than 62 days
- **WHEN** 15 January to 20 June is exported
- **THEN** *Resumen* has them by month, and says that January is from the 15th on

#### Scenario: No restaurant name
- **GIVEN** the data has no restaurant name
- **WHEN** a period is exported
- **THEN** the file is made without that line

### Requirement: The orders in the file
The second sheet, *Pedidos*, SHALL have one row for each order of the period, by day and number: its business day, its number, the time it was registered, its service, its status, its total and who registered it. A cancelled or undone order SHALL be *Anulado*, with its reason and without a total, so that the totals of the sheet add up to the one of *Resumen*.

#### Scenario: Each status
- **GIVEN** a day has an order *Nuevo*, one *Preparando*, one *Listo* and one *Entregado*
- **WHEN** it is exported
- **THEN** *Pedidos* has four rows, each with its status and its total

#### Scenario: Cancelled and undone
- **GIVEN** #2 of Bs 30,00 was cancelled because *El cliente se fue*, and #3 was undone
- **WHEN** the day is exported
- **THEN** both are *Anulado* without a total, #2 with *El cliente se fue* and #3 with *Deshecho al registrar*

#### Scenario: Adding up the column
- **WHEN** someone adds up the totals of *Pedidos* in Excel
- **THEN** the result is the total of *Resumen*, to the centavo

#### Scenario: After midnight
- **GIVEN** an order was registered at 00:30 on 21 December, with the number 58 of the 20th
- **WHEN** the 20th is exported
- **THEN** its row has the day *20/12/2026*, the number 58 and the time *00:30*, after the one of 23:50

#### Scenario: Edited order
- **GIVEN** an order was registered with a total of Bs 70,00 and edited to Bs 35,00
- **WHEN** its day is exported
- **THEN** it has one row, with Bs 35,00

#### Scenario: A year
- **GIVEN** the period has 55,000 orders
- **WHEN** it is exported
- **THEN** *Pedidos* has 55,000 rows below its headings

### Requirement: The file can be worked with
Amounts, quantities, days and times SHALL be numbers and dates of Excel and not texts. The headings of *Pedidos* SHALL stay in view while it scrolls, and SHALL have filters. A text that someone wrote in the app SHALL be a text in the file, whatever it begins with. The file SHALL open without internet, and Excel SHALL NOT have to repair it.

#### Scenario: Sort and add up
- **WHEN** someone sorts *Pedidos* by total and selects several amounts
- **THEN** they are in the order of their value, and Excel says how much they add up to

#### Scenario: A reason that looks like a formula
- **GIVEN** an order was cancelled with the reason *=1+1*
- **WHEN** its day is exported
- **THEN** its cell says *=1+1* and not *2*

### Requirement: What the file leaves out
The file SHALL NOT have the name of any customer nor the dishes of each order. It SHALL NOT have anything of the reservations.

#### Scenario: Customer's name
- **GIVEN** order #12 is of *Carla*
- **WHEN** its day is exported
- **THEN** *Carla* isn't anywhere in the file, and the row of #12 has its day and number, to find it in *Talonarios*

### Requirement: The file is of one moment
Both sheets SHALL have the orders as they were at one moment, after the place was chosen.

#### Scenario: An order is registered meanwhile
- **WHEN** an order is registered while the file is being made
- **THEN** it is in both sheets or in none

### Requirement: The counter doesn't wait for the export
Writing the file SHALL NOT keep any order from being registered, edited or moved, however slow the drive is.

#### Scenario: Slow USB stick
- **GIVEN** the file is being written to a slow USB stick
- **WHEN** an order is registered in another window
- **THEN** it is saved without waiting for the file

### Requirement: The export can't be saved
When the file can't be written, the request SHALL be refused with `sales_export_failed` and no incomplete file SHALL be left. A file that already had that name SHALL stay as it was. *Ventas* SHALL say it and what to check, and the export SHALL be possible again.

#### Scenario: Open in Excel
- **GIVEN** the last export is open in Excel, which doesn't let anyone else write it
- **WHEN** a manager exports again with the same name
- **THEN** *Ventas* says that the file couldn't be saved, and to check that the folder exists and that the file isn't open in another program
- **AND** the file is as it was

#### Scenario: The folder went away
- **GIVEN** the manager chose a folder on a USB stick
- **WHEN** the stick is removed before the file is written
- **THEN** *Ventas* says that it couldn't be saved, and *Exportar a Excel* can be used again

#### Scenario: Name without `.xlsx` that is taken
- **GIVEN** the folder has a *diciembre.xlsx*
- **WHEN** the manager writes the name *diciembre*, so the system doesn't ask whether to replace it
- **THEN** it is refused with `sales_export_failed` and *diciembre.xlsx* is as it was

#### Scenario: Not a place in this laptop
- **WHEN** a request gives an empty path or one that isn't absolute
- **THEN** it is refused with `bad_request`

#### Scenario: Days that make no period
- **WHEN** a request to export has days that reading the sales would refuse, or only one of them
- **THEN** it is refused with `bad_request` and there is no file

### Requirement: Who can export the sales
Exporting SHALL need what reading the sales needs at that moment, and no other PIN. When the sales lock before the place is chosen, nothing SHALL be written. A file that was already being made SHALL be finished.

#### Scenario: Without another PIN
- **GIVEN** the sales are in view
- **WHEN** a manager clicks *Exportar a Excel*
- **THEN** no PIN is asked for

#### Scenario: Locked with the system's dialog open
- **GIVEN** the system's dialog to choose a place is open, and 5 minutes pass without use
- **WHEN** someone chooses a place
- **THEN** there is no file, and the sales need a manager's PIN again

#### Scenario: Locked while the file is made
- **GIVEN** the file is being made
- **WHEN** the sales lock
- **THEN** the file is finished, and *Ventas* says so after a manager enters their PIN

#### Scenario: Without access
- **WHEN** a request asks for an export without what reading the sales needs
- **THEN** it is refused in the same way, there is no file, and the answer has no amounts

### Requirement: Exports are in the log
Each file that is made SHALL leave a line in the app's log with the manager whose PIN opened the sales, the time and the days. It SHALL have no amount, and no name of a customer.

#### Scenario: Saved
- **GIVEN** *Rosa* opened *Ventas* with her PIN
- **WHEN** she exports 1 to 31 December
- **THEN** the log has a line with the time, *Rosa* and both days

#### Scenario: Downloaded
- **WHEN** *Rosa* exports in a browser
- **THEN** the log has the same line

#### Scenario: Someone else is working
- **GIVEN** *Ana* is the current user, and *Rosa* opened Administrar with her PIN
- **WHEN** the sales are exported
- **THEN** the line has *Rosa*

#### Scenario: It wasn't made
- **WHEN** the place isn't chosen or the file can't be written
- **THEN** there is no line that says that the sales were exported
