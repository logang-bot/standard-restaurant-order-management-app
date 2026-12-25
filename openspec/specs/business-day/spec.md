# business-day Specification

## Purpose

Defines what "today" means for the restaurant: a business day that starts at a set hour instead of midnight, so a late shift belongs to the day it began.

## Requirements

### Requirement: Business day boundary
"Today" SHALL be the business day, which starts at 04:00 in the laptop's local time and is named after the calendar day it starts on. The backend SHALL decide it; screens SHALL NOT work it out themselves.

#### Scenario: Just before the boundary
- **WHEN** it is 03:59 on 21 December
- **THEN** the business day is 20 December

#### Scenario: At the boundary
- **WHEN** it is 04:00 on 21 December
- **THEN** the business day is 21 December

#### Scenario: Before midnight
- **WHEN** it is 23:59 on 20 December
- **THEN** the business day is 20 December

#### Scenario: New year
- **WHEN** it is 02:00 on 1 January 2027
- **THEN** the business day is 31 December 2026

### Requirement: Announce a new business day
When the business day changes while the app is running, the backend SHALL publish one `business_day.changed` event carrying the new day, within two minutes of the change or of the laptop waking up. Windows showing anything that depends on "today" SHALL then reload it.

#### Scenario: App open at the boundary
- **GIVEN** the app is running at 03:59
- **WHEN** 04:00 passes
- **THEN** connected windows receive one `business_day.changed` event with the new day

#### Scenario: Laptop asleep at the boundary
- **GIVEN** the laptop went to sleep at 23:00 with the app open
- **WHEN** it wakes at 08:00
- **THEN** connected windows receive the event within two minutes

#### Scenario: Same day
- **WHEN** the app runs from 10:00 to 23:00
- **THEN** no `business_day.changed` event is published
