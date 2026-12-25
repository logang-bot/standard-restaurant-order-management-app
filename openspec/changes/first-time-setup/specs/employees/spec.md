# Spec Delta

## MODIFIED Requirements

### Requirement: The first employee is a manager
While there is no active manager, only a manager SHALL be accepted as a new employee. Creating a receptionist SHALL be refused with `first_manager_needed`.

#### Scenario: Form for the first employee
- **GIVEN** there are no employees
- **WHEN** the setup reaches its last step
- **THEN** it creates an *Encargado*, without offering another role, and the PIN is required

#### Scenario: Receptionist first
- **GIVEN** there are no employees
- **WHEN** a request creates a receptionist
- **THEN** it is refused with `first_manager_needed`
