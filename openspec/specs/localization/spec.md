# localization Specification

## Purpose

How the app speaks to its users: Spanish-only text kept in one reviewable place, and Bolivian (es-BO) formatting of money and dates that is identical on every platform.

## Requirements

### Requirement: Spanish text from a single strings file
All text shown to users SHALL be in Spanish and SHALL come from one strings file in the frontend, except the words of a ticket and those of an exported file, which SHALL come from the backend, from one file for each. UI components SHALL NOT contain user-visible text literals, and a check run with the frontend tests SHALL fail when one is added.

#### Scenario: Shell text
- **WHEN** the shell is displayed
- **THEN** every visible word (app name, connection states, error messages) comes from the strings file

#### Scenario: Hard-coded text added to a component
- **WHEN** a developer adds a user-visible text literal directly in a UI component
- **THEN** the frontend checks fail and name the offending file

#### Scenario: Document language
- **WHEN** the app window loads
- **THEN** the document's language is declared as `es-BO`

#### Scenario: Words of a ticket
- **WHEN** a ticket is shown or saved as a PDF
- **THEN** its fixed words (*Talonario N°*, *Cliente*, *Para llevar*, *TOTAL*, *Atendido por*, *ANULADO*, *Motivo*) come from the backend's file, and the rest of the dialog from the frontend's

#### Scenario: Words of an exported file
- **WHEN** the sales are exported
- **THEN** the names of its sheets, its headings and its fixed words are in Spanish and come from the backend's file, and the button and its messages from the frontend's

### Requirement: Money formatting
Money SHALL be handled as an integer number of centavos and displayed as `Bs`, a non-breaking space, the amount with a dot as the thousands separator and a comma before exactly two decimal digits. The result SHALL be identical on Linux and Windows and SHALL NOT depend on the webview's locale data. In an exported file an amount SHALL be a number with `Bs` and two decimals, and its separators are those of the program that opens it. Non-integer input SHALL be rejected as a programming error.

#### Scenario: Typical amount
- **WHEN** 123450 centavos are formatted
- **THEN** the result is `Bs 1.234,50`

#### Scenario: Zero
- **WHEN** 0 centavos are formatted
- **THEN** the result is `Bs 0,00`

#### Scenario: Less than one boliviano
- **WHEN** 5 centavos are formatted
- **THEN** the result is `Bs 0,05`

#### Scenario: Millions
- **WHEN** 123456789 centavos are formatted
- **THEN** the result is `Bs 1.234.567,89`

#### Scenario: Negative amount
- **WHEN** -500 centavos are formatted
- **THEN** the result is `-Bs 5,00`

#### Scenario: Non-integer input
- **WHEN** a non-integer value such as 12.5 is passed as centavos
- **THEN** formatting fails with an error instead of producing a rounded amount

#### Scenario: Amount in an exported file
- **WHEN** an order of 123450 centavos is exported and the file is opened on a computer set to Spanish of Bolivia
- **THEN** its cell says *Bs 1.234,50*, and its value is the number 1234.5

### Requirement: Date and time formatting
Dates and times SHALL be shown in Spanish: a short date as day and lowercase abbreviated month (`20 dic`), with the year added only when it differs from the current year (`20 dic 2025`), and times in 24-hour format (`00:30`, `12:41`).

#### Scenario: Date in the current year
- **GIVEN** today is in 2026
- **WHEN** 20 December 2026 is formatted as a short date
- **THEN** the result is `20 dic`

#### Scenario: Date in another year
- **GIVEN** today is in 2026
- **WHEN** 20 December 2025 is formatted as a short date
- **THEN** the result is `20 dic 2025`

#### Scenario: Time after midnight
- **WHEN** 00:30 is formatted as a time
- **THEN** the result is `00:30`

### Requirement: Relative time formatting
Recent moments SHALL be shown relative to now in Spanish: `hace un momento` under one minute, `hace N min` under one hour, `hace N h` under 24 hours, and the short date from 24 hours on. Times in the future, such as from a small clock difference, SHALL be shown as `hace un momento`.

#### Scenario: Seconds ago
- **WHEN** a moment 40 seconds ago is formatted
- **THEN** the result is `hace un momento`

#### Scenario: Minutes ago
- **WHEN** a moment 3 minutes ago is formatted
- **THEN** the result is `hace 3 min`

#### Scenario: Hours ago
- **WHEN** a moment 5 hours ago is formatted
- **THEN** the result is `hace 5 h`

#### Scenario: More than a day ago
- **WHEN** a moment 30 hours ago is formatted
- **THEN** the result is its short date, for example `19 dic`

#### Scenario: Slightly in the future
- **WHEN** a moment 2 seconds in the future is formatted
- **THEN** the result is `hace un momento`

### Requirement: Day of the week in dates
Where a date is one to plan for, as in the reservations, it SHALL have its day of the week in Spanish: short as `sáb 26 dic`, with the year added only when it differs from the current year, or in full as `sábado 26 de diciembre`. The result SHALL NOT depend on the webview's locale data or on the laptop's time zone.

#### Scenario: Short
- **GIVEN** today is in 2026
- **WHEN** 26 December 2026 is formatted with its day of the week
- **THEN** the result is `sáb 26 dic`

#### Scenario: Another year
- **GIVEN** today is in 2026
- **WHEN** 2 January 2027 is formatted with its day of the week
- **THEN** the result is `sáb 2 ene 2027`

#### Scenario: In full
- **WHEN** 26 December 2026 is formatted in full
- **THEN** the result is `sábado 26 de diciembre`

#### Scenario: Accents
- **WHEN** 30 December 2026 is formatted with its day of the week
- **THEN** the result is `mié 30 dic`
