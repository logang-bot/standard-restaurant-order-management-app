# Spec Delta

## MODIFIED Requirements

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
