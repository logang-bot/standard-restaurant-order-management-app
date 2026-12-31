# app-shell Specification

## Purpose

The desktop application the restaurant runs on the reception laptop: one window on Linux or Windows, a backend that is ready before the UI, and a Spanish shell that always shows whether the UI is connected to the backend.

## Requirements

### Requirement: Supported platforms
The application SHALL install and run on Linux and on Windows with the same behavior. No requirement in this or later changes may depend on features available on only one of the two, unless that change states a platform-specific alternative.

#### Scenario: Launch on Linux
- **WHEN** the application is launched on a supported Linux desktop
- **THEN** its window opens and the header shows no connection warning

#### Scenario: Launch on Windows
- **WHEN** the application is launched on a supported Windows desktop
- **THEN** its window opens and the header shows no connection warning

### Requirement: Single application window
The application SHALL open exactly one main window, with the application's own title and icon, and SHALL NOT require a separate browser.

#### Scenario: Normal launch
- **WHEN** the user starts the application
- **THEN** one application window opens showing the shell

### Requirement: Single running instance
Only one instance of the application SHALL run at a time on the laptop. Launching it again while it is running SHALL bring the existing window to the front instead of starting a second instance.

#### Scenario: Second launch while running
- **GIVEN** the application is already running, possibly minimized
- **WHEN** the user launches it again
- **THEN** no second instance starts and the existing window is restored and focused

#### Scenario: Launch after the previous instance exited
- **GIVEN** the previous instance has exited, including after a crash
- **WHEN** the user launches the application
- **THEN** a new instance starts normally

### Requirement: Backend ready before the UI
The application SHALL start the backend and finish opening the database before the UI makes its first request. If the backend cannot start, the window SHALL show a Spanish error message explaining that the app could not start, instead of an empty or broken screen.

#### Scenario: Backend starts normally
- **WHEN** the application starts
- **THEN** the UI's first request to the backend succeeds without retries

#### Scenario: Backend fails to start
- **GIVEN** the database cannot be opened (for example, it was created by a newer version of the app)
- **WHEN** the application starts
- **THEN** the window shows a Spanish error message saying the app could not start and why, and no order screen is shown

### Requirement: Connection indicator in the header
The shell SHALL show a header with the application name. When the live event channel has closed or could not connect, the header SHALL show *Sin conexión, reintentando…* until it connects. While the channel is connected, or connecting for the first time after the start, the header SHALL show nothing about the connection.

#### Scenario: Connected
- **WHEN** the live event channel is open
- **THEN** the header shows nothing about the connection

#### Scenario: Starting
- **WHEN** the application has just opened and the live event channel is still connecting
- **THEN** the header doesn't flash the connection warning

#### Scenario: Connection lost and recovered
- **GIVEN** the live event channel is open
- **WHEN** it closes unexpectedly
- **THEN** the header shows *Sin conexión, reintentando…* until the channel reconnects, and then the warning disappears without the user doing anything

### Requirement: Reduced motion
When the operating system's "reduce motion" setting is on, the shell and every screen built on it SHALL show no non-essential animations or transitions.

#### Scenario: Reduce motion on
- **GIVEN** the operating system's reduce-motion setting is on
- **WHEN** the shell changes state (for example, the connection indicator changes)
- **THEN** the change appears immediately, with no animation

#### Scenario: Reduce motion off
- **GIVEN** the operating system's reduce-motion setting is off
- **WHEN** the shell changes state
- **THEN** short transitions may be shown, and none delays the user's next action

### Requirement: Manage area
The header SHALL have an **Administrar** button that opens the Manage area in place of the order view. The area SHALL have its own navigation listing its sections, **Productos**, **Categorías**, **Empleados**, **Talonarios**, **Copias de seguridad** and **Ajustes**, and a *Volver a pedidos* button that returns to the order view. Switching sections SHALL keep unsaved input. Every way into the area SHALL ask for the manager PIN first, as `access-control` specifies, unless the PIN-free mode is on.

#### Scenario: Open the Manage area
- **WHEN** the user clicks **Administrar** in the header and enters a manager's PIN
- **THEN** the Manage area opens on its first section, *Productos*, and its navigation shows that section as selected

#### Scenario: Switch section
- **GIVEN** the Manage area is open on *Productos*
- **WHEN** the user clicks *Categorías* in its navigation
- **THEN** the categories are shown and the navigation shows *Categorías* as selected

#### Scenario: Open from the backup warning or the restored-data notice
- **WHEN** the user clicks the backup warning in the header, or *Ver copias de seguridad* in the restored-data notice
- **AND** enters a manager's PIN if the area isn't open
- **THEN** the Manage area shows *Copias de seguridad*, whichever section was open before

#### Scenario: Administrar while the area is open
- **GIVEN** the Manage area is open on *Categorías*
- **WHEN** the user clicks **Administrar**
- **THEN** it stays on *Categorías* and no PIN is asked for

#### Scenario: Unsaved input while switching sections
- **GIVEN** the user is editing the backup settings and hasn't saved
- **WHEN** they open *Productos* and come back to *Copias de seguridad*
- **THEN** what they typed is still there

#### Scenario: Return to the orders
- **GIVEN** the Manage area is open
- **WHEN** the user clicks *Volver a pedidos*
- **THEN** the order view is shown again

#### Scenario: Header stays visible
- **GIVEN** the Manage area is open
- **WHEN** the connection to the backend drops
- **THEN** the header with the connection indicator is still shown and shows *Sin conexión, reintentando…*

#### Scenario: During the setup
- **GIVEN** there is no active manager
- **WHEN** the setup is shown
- **THEN** the header has no **Administrar** button, and it appears once the manager is created

#### Scenario: PIN-free mode
- **GIVEN** the PIN-free mode is on
- **WHEN** the user clicks **Administrar**, the backup warning, or *Ver copias de seguridad* in the restored-data notice
- **THEN** the area opens on the same section as with a PIN, without asking for one

#### Scenario: Chosen day while switching sections
- **GIVEN** *Talonarios* is on a day that the user chose
- **WHEN** they open *Productos* and come back to *Talonarios*
- **THEN** it is still on that day

### Requirement: Same look without internet
The application SHALL show the same typeface and colors on Linux and Windows, using only files installed with it.

#### Scenario: Laptop with no internet
- **GIVEN** the laptop has never been connected to the internet and doesn't have the app's typeface installed
- **WHEN** the application starts
- **THEN** its text is shown in the app's own typeface

#### Scenario: Operating system in dark mode
- **GIVEN** the operating system is set to a dark appearance
- **WHEN** the application starts
- **AND** nobody has switched the app's theme
- **THEN** the app shows its usual light colors, with every text readable

### Requirement: Light and dark theme
The header SHALL have a control to switch between a light and a dark theme. The application SHALL start in light until someone switches, SHALL remember the choice on that laptop, and SHALL NOT follow the operating system's setting. The two themes SHALL differ only in colors and shadows, and a color SHALL have the same meaning in both.

#### Scenario: Switching to dark
- **GIVEN** the app is in its light theme
- **WHEN** the user clicks *Usar tema oscuro* in the header
- **THEN** the whole screen changes to the dark theme at once, without losing anything typed
- **AND** the control now offers *Usar tema claro*

#### Scenario: Reopening the app
- **GIVEN** the user switched to the dark theme
- **WHEN** the app is closed and opened again
- **THEN** it opens in the dark theme

#### Scenario: Restoring a backup
- **GIVEN** the app is in the dark theme
- **WHEN** a backup is restored and the app restarts
- **THEN** it is still in the dark theme

#### Scenario: The choice can't be read
- **WHEN** the remembered choice is missing or not valid
- **THEN** the app starts in the light theme

### Requirement: Readable text size
Body text, form fields, button labels and error messages SHALL be at least 16px. Secondary labels and the description of a dialog SHALL be at least 14px, except short tags and the version number, which SHALL be at least 12px. *Reservas* and *Administrar* in the header, what a line of the order bar says below its dish, and the number of products of a bar below the dishes SHALL be at least 13px. Text SHALL grow with the window width, up to 18px for body text.

#### Scenario: Small laptop screen
- **WHEN** the window is 1366 pixels wide
- **THEN** body text and button labels are 16px, and no screen needs sideways scrolling

#### Scenario: Full HD screen
- **WHEN** the window is 1920 pixels wide
- **THEN** body text and button labels are 18px

#### Scenario: Smallest window
- **WHEN** the window is at its minimum size of 800 by 600
- **THEN** body text is still 16px and every button can be reached

#### Scenario: Header buttons
- **WHEN** the window is 1366 pixels wide
- **THEN** *Reservas* and *Administrar* are 13px, and the name of the current user is 16px

#### Scenario: Dialog
- **WHEN** a dialog with a description and an error is open in a window 1366 pixels wide
- **THEN** its description is 14px, and its fields, its buttons and the error are 16px

### Requirement: Readable contrast
Text SHALL have a contrast of at least 4.5:1 against its background, including secondary text, placeholders, warnings and errors. This applies to both themes. Disabled controls are exempt. A state SHALL never be shown by color alone. Where a surface lets what is behind it show through, the contrast SHALL be kept whatever is behind.

#### Scenario: Secondary text on the app background
- **WHEN** a hint is shown in the secondary text color on the app background
- **THEN** its contrast is at least 4.5:1

#### Scenario: Connection lost
- **WHEN** the connection to the backend drops
- **THEN** the header shows it in the warning color and with the text *Sin conexión, reintentando…*

#### Scenario: Dialog over a dark message
- **GIVEN** the app is in its light theme and a dark message is in view
- **WHEN** a dialog opens on top of it
- **THEN** the description and any error of the dialog have a contrast of at least 4.5:1, also where the message is behind them

#### Scenario: The blur isn't available
- **GIVEN** the web engine of the laptop can't blur what is behind a dialog
- **WHEN** a dialog opens
- **THEN** nothing shows through it

#### Scenario: Price on a tile
- **WHEN** a dish of any of the eight category colours is in view, in either theme
- **THEN** its name, its price and its category have a contrast of at least 4.5:1 on the tile

### Requirement: Visible keyboard focus
The control that has keyboard focus SHALL show a ring with a contrast of at least 3:1 against the surface around it.

#### Scenario: Moving with Tab
- **WHEN** the user moves through a screen or a dialog with the Tab key
- **THEN** each button and field shows the focus ring when it is reached

#### Scenario: Focus on a destructive button
- **WHEN** the *Restaurar* button of the restore confirmation receives keyboard focus
- **THEN** its ring is as visible as on any other button

### Requirement: No browser menu or text selection
Outside text fields, right-clicking SHALL NOT open the browser's menu and dragging SHALL NOT select text. Text fields SHALL keep both.

#### Scenario: Right-click on the screen
- **WHEN** the user right-clicks a heading, a button or an empty area
- **THEN** no menu opens

#### Scenario: Right-click in a text field
- **WHEN** the user right-clicks a text field
- **THEN** the menu with cut, copy and paste opens

#### Scenario: Dragging over text
- **WHEN** the user drags the pointer across labels and headings
- **THEN** no text is highlighted

### Requirement: Browser shortcuts do nothing
The webview's shortcuts for reload, find, print, save, view source and zoom SHALL do nothing. Text-editing shortcuts SHALL keep working. Development builds MAY keep reload.

#### Scenario: Pressing F5
- **GIVEN** the manager is editing the backup settings in an installed app
- **WHEN** they press F5 or Ctrl+R
- **THEN** the screen doesn't reload and what they typed is still there

#### Scenario: Zoom with the mouse wheel
- **WHEN** the user turns the mouse wheel while holding Ctrl
- **THEN** the size of the screen doesn't change

#### Scenario: Editing text
- **WHEN** the user presses Ctrl+A, Ctrl+C, Ctrl+V, Ctrl+X or Ctrl+Z in a text field
- **THEN** the shortcut works as usual

### Requirement: Reservas in the header
The header SHALL have a **Reservas** button that opens the reservations in place of the order view or of the Manage area, without a PIN. The button SHALL say how many reservations of today are still *Reservada*, and keep that number current. *Reservas* SHALL have a *Volver a pedidos* button. The app SHALL always open on the order view.

#### Scenario: Still expected today
- **GIVEN** today has 5 reservations: 2 *Llegó*, 1 *Cancelada* and 2 *Reservada*
- **WHEN** the user looks at the header
- **THEN** *Reservas* says 2, also for a screen reader

#### Scenario: Nobody is expected
- **WHEN** no reservation of today is *Reservada*, or they can't be loaded
- **THEN** the button is there without a number

#### Scenario: Open and return
- **WHEN** the user clicks **Reservas** and then *Volver a pedidos*
- **THEN** the reservations of today were shown, and the order view is shown again

#### Scenario: From Administrar
- **GIVEN** the Manage area is open with a manager's PIN
- **WHEN** the user clicks **Reservas**
- **THEN** the reservations are shown and Administrar is closed, so it asks for the PIN again the next time

#### Scenario: During the setup
- **GIVEN** there is no active manager
- **WHEN** the setup is shown
- **THEN** the header has no **Reservas** button

#### Scenario: Smallest window
- **WHEN** the window is 800 by 600 and the header also has the backup warning
- **THEN** every button of the header can be reached, without sideways scrolling

### Requirement: Mesas in the Manage area
The Manage area SHALL also have the section **Mesas**, between *Categorías* and *Empleados* in its navigation. *Reservas* SHALL be able to open the area on it, under the same rules as every other way in. Opening the area from *Reservas* SHALL close *Reservas*, and *Volver a pedidos* SHALL then return to the order view.

#### Scenario: In the navigation
- **WHEN** a manager opens the Manage area
- **THEN** its navigation has *Productos*, *Categorías*, *Mesas*, *Empleados*, *Ventas*, *Talonarios*, *Copias de seguridad* and *Ajustes*, in that order

#### Scenario: Open from Reservas without tables
- **GIVEN** the restaurant has no tables and *Reservas* is open
- **WHEN** the user clicks the button to add them and enters a manager's PIN
- **THEN** the Manage area shows *Mesas*, whichever section was open before

#### Scenario: PIN pad cancelled
- **GIVEN** *Reservas* is open
- **WHEN** the user clicks **Administrar** and closes the PIN pad without a PIN
- **THEN** *Reservas* is still there

#### Scenario: Unsaved input
- **GIVEN** the form of a table is half filled and Administrar locks
- **WHEN** a manager enters their PIN
- **THEN** the form is as it was

### Requirement: Dialogs open from their button
Every dialog of the app SHALL grow out of the control that opened it, and SHALL shrink back into it when it closes. One that nobody opened with a control SHALL grow from the middle of the window. Neither SHALL delay anything: what the dialog has can be used from the start, and what is behind it from the moment it closes. With reduced motion, dialogs SHALL appear and go away at once.

#### Scenario: Open
- **WHEN** the user clicks *Nueva reserva*
- **THEN** the form grows out of that button until it is in its place

#### Scenario: Close
- **GIVEN** the form was opened with *Nueva reserva*
- **WHEN** the user saves it, clicks *Volver* or presses Esc
- **THEN** the form shrinks into *Nueva reserva*

#### Scenario: From a menu
- **WHEN** the user taps **⋯** on an order and then *Ver ticket*
- **THEN** the ticket grows out of *Ver ticket*, and goes back there when it closes, although the menu is no longer in view

#### Scenario: With the keyboard
- **GIVEN** the focus is on *Nueva reserva*
- **WHEN** the user presses Enter
- **THEN** the form grows out of that button

#### Scenario: Nobody opened it
- **WHEN** the app opens and asks *¿Quién está atendiendo?*
- **THEN** the question grows from the middle of the window

#### Scenario: One after another
- **WHEN** the user confirms a question that then asks for a manager's PIN
- **THEN** the PIN pad opens, and the question isn't seen leaving on top of it

#### Scenario: Used while it closes
- **WHEN** the user presses Esc in a dialog and clicks a button behind it right away
- **THEN** that button does what it does

#### Scenario: Reduced motion
- **GIVEN** the operating system's reduce-motion setting is on
- **WHEN** a dialog opens or closes
- **THEN** it appears or goes away at once

### Requirement: Ventas in the Manage area
The Manage area SHALL also have the section **Ventas**, between *Empleados* and *Talonarios* in its navigation, under the same rules as the other sections, except for the PIN that `pin-free-mode` asks for. The area SHALL still open on *Productos*.

#### Scenario: Open it
- **GIVEN** a manager opened the Manage area with their PIN
- **WHEN** they click *Ventas* in its navigation
- **THEN** the sales are shown and the navigation shows *Ventas* as selected

#### Scenario: Nothing of it before the PIN
- **WHEN** a receptionist uses the app, with the PIN-free mode on or off, without a manager entering their PIN
- **THEN** no screen shows the sales or a sum of them

#### Scenario: Smallest window
- **WHEN** the window is 800 by 600
- **THEN** every section of the navigation can be reached, and *Ventas* has no sideways scrolling
