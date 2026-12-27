# Spec Delta

## ADDED Requirements

### Requirement: Ticket from the card
Every card SHALL offer *Ver ticket* in its **⋯**, to open the ticket of its order as `tickets` specifies. That includes the smaller cards under *Terminados*, those that a search finds and undone orders, whose **⋯** SHALL have nothing else. No PIN SHALL be asked for.

#### Scenario: Active order
- **WHEN** the user taps **⋯** on #7, which is *Preparando*
- **THEN** the menu has *Ver ticket* and *Anular pedido*

#### Scenario: Finished order
- **GIVEN** #3 is *Entregado*, #2 was cancelled and #9 was undone, and all are under *Terminados*
- **WHEN** the user taps **⋯** on each of them
- **THEN** each menu has only *Ver ticket*

#### Scenario: Order of another day
- **GIVEN** a search found #57 of yesterday
- **WHEN** the user taps **⋯** and *Ver ticket* on it
- **THEN** the ticket of yesterday's #57 opens

#### Scenario: Back to the queue
- **WHEN** the user opens a ticket from a card with the keyboard and closes it with Esc
- **THEN** the queue is as it was, and the **⋯** of that card has the focus
