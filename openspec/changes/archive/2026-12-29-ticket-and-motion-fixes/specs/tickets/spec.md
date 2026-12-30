# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
