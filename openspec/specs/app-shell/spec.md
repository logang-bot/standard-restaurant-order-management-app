# app-shell Specification

## Purpose

The desktop application the restaurant runs on the reception laptop: one window on Linux or Windows, a backend that is ready before the UI, and a Spanish shell that always shows whether the UI is connected to the backend.

## Requirements

### Requirement: Supported platforms
The application SHALL install and run on Linux and on Windows with the same behavior. No requirement in this or later changes may depend on features available on only one of the two, unless that change states a platform-specific alternative.

#### Scenario: Launch on Linux
- **WHEN** the application is launched on a supported Linux desktop
- **THEN** its window opens and the header shows the connection state *Conectado*

#### Scenario: Launch on Windows
- **WHEN** the application is launched on a supported Windows desktop
- **THEN** its window opens and the header shows the connection state *Conectado*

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
The shell SHALL show a header with the application name and a connection indicator. The indicator SHALL show *Conectado* while the live event channel is connected and *Sin conexión, reintentando…* while it is not.

#### Scenario: Connected
- **WHEN** the live event channel is open
- **THEN** the header shows *Conectado*

#### Scenario: Connection lost and recovered
- **GIVEN** the header shows *Conectado*
- **WHEN** the live event channel closes unexpectedly
- **THEN** the header shows *Sin conexión, reintentando…* until the channel reconnects, and then shows *Conectado* again without the user doing anything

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
The header SHALL have an **Administrar** button that opens the Manage area in place of the order view. The area SHALL have its own navigation listing its sections, **Productos**, **Categorías** and **Copias de seguridad**, and a *Volver a pedidos* button that returns to the order view. Switching sections SHALL keep unsaved input. The area opens without a PIN. A later change adds the manager PIN.

#### Scenario: Open the Manage area
- **WHEN** the user clicks **Administrar** in the header
- **THEN** the Manage area opens on its first section, *Productos*, and its navigation shows that section as selected

#### Scenario: Switch section
- **GIVEN** the Manage area is open on *Productos*
- **WHEN** the user clicks *Categorías* in its navigation
- **THEN** the categories are shown and the navigation shows *Categorías* as selected

#### Scenario: Open from the backup warning or the restored-data notice
- **WHEN** the user clicks the backup warning in the header, or *Ver copias de seguridad* in the restored-data notice
- **THEN** the Manage area shows *Copias de seguridad*, whichever section was open before

#### Scenario: Administrar while the area is open
- **GIVEN** the Manage area is open on *Categorías*
- **WHEN** the user clicks **Administrar**
- **THEN** it stays on *Categorías*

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
