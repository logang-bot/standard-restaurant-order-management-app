# Spec Delta

## ADDED Requirements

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
Body text, form fields and button labels SHALL be at least 16px. Secondary labels SHALL be at least 14px, except short tags and the version number, which SHALL be at least 12px. Text SHALL grow with the window width, up to 18px for body text.

#### Scenario: Small laptop screen
- **WHEN** the window is 1366 pixels wide
- **THEN** body text and button labels are 16px, and no screen needs sideways scrolling

#### Scenario: Full HD screen
- **WHEN** the window is 1920 pixels wide
- **THEN** body text and button labels are 18px

#### Scenario: Smallest window
- **WHEN** the window is at its minimum size of 800 by 600
- **THEN** body text is still 16px and every button can be reached

### Requirement: Readable contrast
Text SHALL have a contrast of at least 4.5:1 against its background, including secondary text, placeholders, warnings and errors. This applies to both themes. Disabled controls are exempt. A state SHALL never be shown by color alone.

#### Scenario: Secondary text on the app background
- **WHEN** a hint is shown in the secondary text color on the app background
- **THEN** its contrast is at least 4.5:1

#### Scenario: Connection lost
- **WHEN** the connection to the backend drops
- **THEN** the header shows it in the warning color and with the text *Sin conexión, reintentando…*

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

## MODIFIED Requirements

### Requirement: Supported platforms
The application SHALL install and run on Linux and on Windows with the same behavior. No requirement in this or later changes may depend on features available on only one of the two, unless that change states a platform-specific alternative.

#### Scenario: Launch on Linux
- **WHEN** the application is launched on a supported Linux desktop
- **THEN** its window opens and the header shows no connection warning

#### Scenario: Launch on Windows
- **WHEN** the application is launched on a supported Windows desktop
- **THEN** its window opens and the header shows no connection warning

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
