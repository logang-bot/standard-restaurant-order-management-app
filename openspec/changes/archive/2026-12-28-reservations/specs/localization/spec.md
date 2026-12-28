# Spec Delta

## ADDED Requirements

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
