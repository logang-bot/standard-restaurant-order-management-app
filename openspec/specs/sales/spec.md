# sales Specification

## Purpose

What the restaurant sold in a day or in any range of dates: which orders count, how they are added up by day, hour, category, service and dish, which ones were cancelled and why, and the screen where a manager reads it.

## Requirements

### Requirement: What counts as a sale
Every order SHALL count as a sale unless it is cancelled or undone, whatever its status. It SHALL count with the dishes, quantities, prices and total that it has now, in the business day in which it was registered.

#### Scenario: Not delivered yet
- **GIVEN** today has an order *Nuevo* of Bs 20,00, one *Listo* of Bs 30,00 and one *Entregado* of Bs 50,00
- **WHEN** a manager looks at today's sales
- **THEN** they are 3 orders and Bs 100,00

#### Scenario: Cancelled and undone
- **GIVEN** today has an order of Bs 50,00, one of Bs 30,00 that was cancelled and one of Bs 20,00 that was undone
- **WHEN** a manager looks at today's sales
- **THEN** they are 1 order and Bs 50,00

#### Scenario: Edited order
- **GIVEN** an order was registered with 2 *Silpancho* at Bs 35,00 and edited to 1
- **WHEN** a manager looks at the sales of that day
- **THEN** it counts as 1 *Silpancho* and Bs 35,00

#### Scenario: Cancelled on a later day
- **GIVEN** an order was registered on the 20th and cancelled on the 21st
- **WHEN** a manager looks at the 20th and at the 21st
- **THEN** it isn't a sale of either, and it is among the cancelled ones of the 20th

#### Scenario: After midnight
- **GIVEN** an order was registered at 03:59 and another one at 04:00 on 21 December
- **WHEN** a manager looks at the 20th and at the 21st
- **THEN** the first one is only in the 20th, and the second one only in the 21st

### Requirement: Price that was charged
The amount of a dish SHALL come from the price that each order kept, not from the menu's current price.

#### Scenario: Price changed later
- **GIVEN** 2 *Silpancho* were sold at Bs 35,00, and then the price changed to Bs 40,00 and 1 more was sold
- **WHEN** a manager looks at the sales
- **THEN** *Silpancho* has 3 sold and Bs 110,00

### Requirement: Total, orders and average
For a period, the sales SHALL have the total sold, the number of orders, and the average per order rounded to the nearest centavo. Without orders there SHALL be no average.

#### Scenario: Typical day
- **GIVEN** the day has three orders, of Bs 20,00, Bs 30,00 and Bs 50,00
- **WHEN** a manager looks at it
- **THEN** it says *Bs 100,00*, 3 orders, and an average of *Bs 33,33*

#### Scenario: Average that is rounded up
- **GIVEN** the day has two orders, of Bs 10,00 and Bs 10,01
- **WHEN** a manager looks at it
- **THEN** the average is *Bs 10,01*

#### Scenario: Only cancelled orders
- **GIVEN** the only order of the day was cancelled
- **WHEN** a manager looks at it
- **THEN** it says *Bs 0,00* and 0 orders, without an average, and the cancelled one is below with its reason

### Requirement: The parts add up
The amounts by day or month, by hour, by category, by service and by dish SHALL each add up to the total sold of the same period, and the orders by day or month, by hour and by service to its number of orders. All of them SHALL be from the same moment.

#### Scenario: A month of orders
- **GIVEN** a month with orders for here and to take away, after midnight, edited and cancelled
- **WHEN** its sales are read
- **THEN** each part adds up to the total, to the centavo

#### Scenario: An order is registered meanwhile
- **WHEN** an order is registered while the sales are being read
- **THEN** it is in every part or in none

### Requirement: Periods
The sales SHALL be of today, yesterday, this week, this month, last month, or any range of days with both ends included. Days SHALL be business days. A week SHALL start on Monday. This week and this month SHALL end today.

#### Scenario: This week
- **GIVEN** today is Wednesday 30 December 2026
- **WHEN** a manager chooses *Esta semana*
- **THEN** the sales are those of 28, 29 and 30 December

#### Scenario: Week and month across the year
- **GIVEN** today is Friday 1 January 2027
- **WHEN** a manager chooses *Esta semana*, and then *Mes pasado*
- **THEN** the sales are those of 28 December to 1 January, and then those of 1 to 31 December 2026

#### Scenario: Last month is shorter
- **GIVEN** today is 31 March 2027
- **WHEN** a manager chooses *Mes pasado*
- **THEN** the sales are those of 1 to 28 February

#### Scenario: Before 04:00
- **WHEN** a manager chooses *Hoy* at 02:00 on 1 January, and then *Este mes*
- **THEN** the sales are those of 31 December, and then those of 1 to 31 December

### Requirement: Sales by day or by month
For more than one day, the sales SHALL be shown for each day, or for each month when there are more than 62 days. Days and months without sales SHALL be there with zero. They SHALL NOT begin before the first order that the app has.

#### Scenario: A week with a closed day
- **GIVEN** the restaurant didn't open on Tuesday
- **WHEN** a manager looks at that week
- **THEN** Tuesday is between Monday and Wednesday, with *Bs 0,00* and 0 orders

#### Scenario: Two months and three
- **WHEN** a manager looks at 1 July to 31 August, and then at 1 July to 30 September
- **THEN** the first one has 62 days, and the second one has July, August and September

#### Scenario: Part of a month
- **WHEN** a manager looks at 15 January to 20 June
- **THEN** January only has the sales from the 15th on, and says so

#### Scenario: Before the app was used
- **GIVEN** the first order of the app is from 10 December
- **WHEN** a manager looks at 1 January to 31 December
- **THEN** it is shown by day, from 10 to 31 December

#### Scenario: One day
- **WHEN** a manager looks at a single day
- **THEN** there are no sales by day, because the total already says it

### Requirement: Sales by hour
The sales SHALL be shown for each hour of the laptop's time in which orders were registered, added over all the days of the period, in the order of the business day. The hours between the first and the last one with sales SHALL all be there.

#### Scenario: Lunch and a late order
- **GIVEN** a day has orders at 12:10, 12:50 and 14:05, and one at 00:30
- **WHEN** a manager looks at it
- **THEN** it goes from 12 to 0, with 2 orders at 12, none at 13, 1 at 14, none from 15 to 23, and 1 at 0

#### Scenario: Several days
- **GIVEN** Monday and Tuesday have one order each at 13:00
- **WHEN** a manager looks at both days
- **THEN** 13 has 2 orders

### Requirement: Sales by category
The sales SHALL be shown for each category with sales, the largest amount first, with its amount, how many dishes were sold and its share of the total. A dish SHALL count in the category that it has now, also for its past sales, and the category SHALL have its current name.

#### Scenario: Shares
- **GIVEN** *Platos* sold Bs 75,00 and *Bebidas* Bs 25,00
- **WHEN** a manager looks at the categories
- **THEN** *Platos* is first with *75 %*, and then *Bebidas* with *25 %*

#### Scenario: Dish moved to another category
- **GIVEN** *Api* was sold in *Postres*, and a manager later moved it to *Bebidas*
- **WHEN** a manager looks at the sales of that day
- **THEN** *Api* counts in *Bebidas*, and the total of the day is the same as before

#### Scenario: Hidden category
- **GIVEN** a category that sold something is hidden now
- **WHEN** a manager looks at those days
- **THEN** it is there with its sales

#### Scenario: Very small share
- **WHEN** a category sold less than 1 % of the total
- **THEN** it says *menos de 1 %*, and not *0 %*

### Requirement: For here and to take away
The sales SHALL say how many orders were for here and how many to take away, and the amount of each.

#### Scenario: Both
- **GIVEN** the day has 2 orders for here, of Bs 30,00 each, and 1 to take away of Bs 40,00
- **WHEN** a manager looks at it
- **THEN** *Para aquí* has 2 orders and *Bs 60,00*, and *Para llevar* 1 and *Bs 40,00*

#### Scenario: Only one of them
- **WHEN** no order of the day was to take away
- **THEN** *Para llevar* is there, with 0 orders and *Bs 0,00*

### Requirement: Best-selling dishes
Every dish that was sold SHALL be listed with its current name and category, how many were sold and their amount. The user SHALL be able to order them by quantity, which is how they start, or by amount. The first 10 SHALL be in view, and the rest on request.

#### Scenario: By quantity and by amount
- **GIVEN** 20 *Api* were sold for Bs 100,00 and 5 *Pique macho* for Bs 400,00
- **WHEN** a manager looks at the dishes, and then orders them by amount
- **THEN** *Api* is first, and then *Pique macho* is

#### Scenario: Same quantity
- **GIVEN** two dishes sold the same quantity
- **WHEN** they are ordered by quantity
- **THEN** the one with the larger amount goes first

#### Scenario: Renamed dish
- **GIVEN** 3 *Silpancho* were sold, it was renamed to *Silpancho cochabambino*, and 2 more were sold
- **WHEN** a manager looks at both days
- **THEN** there is one row, *Silpancho cochabambino*, with 5

#### Scenario: Two dishes with one name
- **GIVEN** a hidden *Jugo* and a visible *Jugo* of another category were both sold
- **WHEN** a manager looks at the dishes
- **THEN** there are two rows, each with its category

#### Scenario: More than 10
- **GIVEN** 14 different dishes were sold
- **WHEN** a manager opens the screen and clicks *Ver todos*
- **THEN** first there are 10, and then all 14

### Requirement: Cancelled orders and why
The sales SHALL say how many orders of the period were cancelled or undone, and how many for each of the 10 most common reasons, the most common first. The orders with any other reason SHALL be added up as *Otros motivos*, last. Reasons SHALL count as the same whatever their case, accents and extra spaces. An undone order SHALL have the reason *Deshecho al registrar*. They SHALL have no amount.

#### Scenario: Reasons
- **GIVEN** the day has two orders cancelled because *El cliente se fue*, one because *el cliente se fue* and one that was undone
- **WHEN** a manager looks at it
- **THEN** it says 4, with *El cliente se fue* 3 and *Deshecho al registrar* 1

#### Scenario: More than 10 reasons
- **GIVEN** the period has 12 different reasons, with 3 orders each for the first 10 and 1 each for the other two
- **WHEN** a manager looks at it
- **THEN** it says 32, with the first 10 reasons and *Otros motivos* 2 below them

#### Scenario: 10 reasons or less
- **WHEN** the period has 10 different reasons
- **THEN** all of them are listed, without *Otros motivos*

#### Scenario: Same number as in Talonarios
- **WHEN** a manager compares one day in *Ventas* and in *Talonarios*
- **THEN** both have the same number of *anulados*

#### Scenario: None
- **WHEN** no order of the period was cancelled
- **THEN** the screen says so

### Requirement: Which orders were cancelled
While the period has cancelled orders, the screen SHALL offer *Ver pedidos*, which lists them over *Ventas*: the day, the number, the customer, the reason as it was written, and who cancelled or undid each one. The newest SHALL go first. It SHALL load 50 at a time, and the next ones on request. Closing the list SHALL leave *Ventas* as it was.

#### Scenario: See them
- **GIVEN** *Este mes* is in view, and *Ana* cancelled order #12 of *Carla* on 5 December because *El cliente se fue*
- **WHEN** a manager clicks *Ver pedidos*
- **THEN** a list has *5 dic*, *#12*, *Carla*, *El cliente se fue* and *Ana*

#### Scenario: More than 50
- **GIVEN** 120 orders of the period were cancelled
- **WHEN** a manager opens the list and clicks *Ver más* twice
- **THEN** there are 50, then 100, and then all 120 without *Ver más*

#### Scenario: One more while the list is open
- **GIVEN** the list is open with more than 50 orders in it
- **WHEN** another window cancels an order of the period
- **THEN** it is in the list, and none of the others is missing or twice

#### Scenario: The next ones can't be loaded
- **WHEN** *Ver más* fails
- **THEN** the list says so, keeps what it has, and *Ver más* can be clicked again

#### Scenario: None
- **WHEN** no order of the period was cancelled
- **THEN** *Ver pedidos* isn't there

#### Scenario: Access
- **WHEN** a request asks for the cancelled orders without what reading the sales needs
- **THEN** it is refused in the same way, and the answer has no orders

### Requirement: Read the sales
The backend SHALL give the sales of a period named today, yesterday, this week, this month or last month, or of a first and a last day, and say which days those are and which one is the current business day. Without a period, it SHALL be today. It SHALL need manager access and, in the PIN-free mode, a manager's PIN. Reading SHALL change nothing.

#### Scenario: Without a period
- **WHEN** a request at 02:00 on 21 December doesn't say a period
- **THEN** the answer has the sales of the 20th, and says that the 20th is the current one

#### Scenario: Without manager access
- **WHEN** a request without manager access asks for the sales
- **THEN** it is refused with `manage_locked` and the answer has no amounts

#### Scenario: PIN-free mode
- **GIVEN** the PIN-free mode is on
- **WHEN** a request asks for the sales and no manager has entered their PIN
- **THEN** it is refused with `pin_required` and the answer has no amounts

### Requirement: Periods that are refused
A request for the sales SHALL be refused with `bad_request` when a day isn't a date, the first day is after the last one, the last one is after the current business day, only one of them is given, or it has both a named period and days.

#### Scenario: Not a date
- **WHEN** a request asks from *2026-02-30*, or for the period *ayer*
- **THEN** it is refused with `bad_request`

#### Scenario: The wrong way round
- **WHEN** a request asks from the 20th to the 10th
- **THEN** it is refused with `bad_request`

#### Scenario: Later than today
- **WHEN** a request at 02:00 on 21 December asks for days up to the 21st
- **THEN** it is refused with `bad_request`, because the business day is still the 20th

### Requirement: Ventas screen
*Administrar → Ventas* SHALL open on today and offer *Hoy*, *Ayer*, *Esta semana*, *Este mes*, *Mes pasado* and *Otras fechas*, with the chosen one marked. It SHALL say which days are in view. Those days and the figures SHALL always be of the same period.

#### Scenario: Opening it
- **WHEN** a manager opens *Ventas* on Wednesday 30 December
- **THEN** *Hoy* is marked, it says *mié 30 dic*, and it has the sales of that day

#### Scenario: Another period
- **WHEN** a manager clicks *Este mes*
- **THEN** it says *1 dic – 30 dic* and has the sales of those days

#### Scenario: While another period loads
- **GIVEN** today is in view
- **WHEN** a manager clicks *Mes pasado* and the answer takes a moment
- **THEN** until it arrives, the days and the figures in view are still today's

#### Scenario: A period that takes long
- **GIVEN** today is in view
- **WHEN** a manager clicks *Mes pasado* and the answer takes more than 0.3 seconds
- **THEN** the screen says *Cargando…* and today's figures are faded until the answer arrives

#### Scenario: A period that is quick
- **WHEN** the answer arrives before 0.3 seconds
- **THEN** the figures change without *Cargando…* appearing

#### Scenario: Switching sections
- **GIVEN** *Mes pasado* is in view
- **WHEN** the manager opens *Productos* and comes back to *Ventas*
- **THEN** *Mes pasado* is still in view

### Requirement: Other dates
*Otras fechas* SHALL offer *Desde* and *Hasta*, each with the calendar of *Talonarios*, starting from the days in view. A day after today SHALL NOT be offered. When the first day would be after the last one, the other end SHALL move to the same day.

#### Scenario: A range
- **GIVEN** *Este mes* is in view, on 30 December
- **WHEN** a manager clicks *Otras fechas* and picks 5 December in *Desde*
- **THEN** the sales are those of 5 to 30 December

#### Scenario: Desde after Hasta
- **GIVEN** the range is 1 to 10 December
- **WHEN** a manager picks the 20th in *Desde*
- **THEN** *Hasta* is the 20th too, and the sales are those of that day

#### Scenario: Hasta before Desde
- **GIVEN** the range is 10 to 20 December
- **WHEN** a manager picks the 5th in *Hasta*
- **THEN** *Desde* is the 5th too, and the sales are those of that day

### Requirement: What the amounts are
*Ventas* SHALL say, next to the total, that it adds up the orders that weren't cancelled, also those not delivered yet, and that the app doesn't record payments.

#### Scenario: Reading the total
- **WHEN** a manager looks at any period with orders
- **THEN** that explanation is in view with the total, without a click

### Requirement: Read a chart
Each chart SHALL give the exact amount and number of orders of each of its bars, with the mouse, by touch and with the keyboard, and SHALL also be available as a table. Nothing SHALL be told apart only by its colour.

#### Scenario: With the mouse
- **WHEN** a manager points at the bar of 24 December
- **THEN** the chart says *jue 24 dic*, its amount and its number of orders, and nothing around it moves

#### Scenario: With the keyboard
- **WHEN** a manager reaches the chart with Tab and presses the right arrow
- **THEN** the next bar is the chosen one, the chart says what it has, and one more Tab leaves the chart

#### Scenario: As a table
- **WHEN** a manager asks for the table of a chart
- **THEN** there is a row for each bar, with its amount and its number of orders

#### Scenario: Screen reader
- **WHEN** a screen reader goes through the chart
- **THEN** it says what each bar has

#### Scenario: Reduced motion
- **GIVEN** the system's reduce-motion setting is on
- **WHEN** another period is chosen
- **THEN** the bars change at once

### Requirement: Nothing to show in Ventas
A period without any order SHALL say so, instead of showing charts without bars. When the sales can't be loaded, the screen SHALL say so and offer *Reintentar*. It SHALL NOT look like a period without sales.

#### Scenario: No orders yet
- **WHEN** a manager opens *Ventas* before the first order of the day
- **THEN** it says that there are no orders today, and the periods can still be chosen

#### Scenario: It can't be loaded
- **WHEN** the sales of a period can't be loaded
- **THEN** the screen says so and offers *Reintentar*, without any amount

### Requirement: Ventas stays current
*Ventas* SHALL show every saved change to the orders and to the menu without a reload. When a new business day starts, a named period SHALL go on to the days that it means then, and chosen dates SHALL stay.

#### Scenario: Order cancelled in another window
- **GIVEN** today's sales are in view
- **WHEN** another window cancels an order of Bs 50,00
- **THEN** the total goes down by Bs 50,00 here, and there is one more cancelled order

#### Scenario: New business day
- **GIVEN** *Hoy* is in view at 03:59
- **WHEN** the new business day starts
- **THEN** within two minutes it is the new day, without orders

#### Scenario: Dates that were chosen
- **GIVEN** 1 to 10 December is in view
- **WHEN** a new business day starts
- **THEN** 1 to 10 December is still in view

#### Scenario: Dish renamed
- **GIVEN** *Silpancho* is in the list of dishes
- **WHEN** a manager renames it in another window
- **THEN** the list has the new name

### Requirement: Ventas after it locks
When Administrar locks with *Ventas* open, or *Ventas* asks for the PIN again in the PIN-free mode, the figures SHALL leave the page and the period SHALL stay. After a manager's PIN it SHALL show the sales as they are then.

#### Scenario: Orders while it was locked
- **GIVEN** *Este mes* is in view and Administrar locks
- **WHEN** another window registers an order, and then a manager enters their PIN
- **THEN** *Este mes* is still in view, and the total has that order

#### Scenario: Nothing behind the pad
- **GIVEN** the sales are in view
- **WHEN** Administrar locks
- **THEN** no figure is in the page until a manager enters their PIN

#### Scenario: The list of cancelled orders is open
- **GIVEN** the list of *Ver pedidos* is open
- **WHEN** *Ventas* locks
- **THEN** the list is closed, and no order of it is in the page

#### Scenario: Orders while it was locked in the PIN-free mode
- **GIVEN** the PIN-free mode is on, and *Ventas* locked after 5 minutes on *Este mes*
- **WHEN** another window registers an order, and then a manager enters their PIN
- **THEN** *Este mes* is still in view, and the total has that order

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
