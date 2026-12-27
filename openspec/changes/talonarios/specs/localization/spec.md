# Spec Delta

## MODIFIED Requirements

### Requirement: Spanish text from a single strings file
All text shown to users SHALL be in Spanish and SHALL come from one strings file in the frontend, except the words of a ticket, which SHALL come from one file in the backend. UI components SHALL NOT contain user-visible text literals, and a check run with the frontend tests SHALL fail when one is added.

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
