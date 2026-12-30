# Spec Delta

## ADDED Requirements

### Requirement: The menu makes room smoothly
When the order bar appears or goes away, the dishes, the categories and the search SHALL be seen going from where they were to their new place. They SHALL be usable all the time, where they are seen. When the window changes its size, they SHALL take their new place at once. With reduced motion, nothing SHALL move.

#### Scenario: The bar appears
- **GIVEN** nothing was added and the categories take one row
- **WHEN** the user taps the first dish
- **THEN** the dishes glide to their new place and size while the bar slides in, and so do the categories that go to another row

#### Scenario: The bar goes away
- **GIVEN** the bar has only *1× Api*
- **WHEN** the user taps its − button
- **THEN** the dishes and the categories glide into the space that the bar leaves

#### Scenario: Another dish while they move
- **GIVEN** the bar is appearing with *1× Silpancho*
- **WHEN** the user taps *Api* before it has reached its place
- **THEN** the bar has *1× Silpancho* and *1× Api*

#### Scenario: Window resized
- **WHEN** the user makes the window narrower with an order in the bar
- **THEN** the dishes take their new place at once

#### Scenario: Reduced motion
- **GIVEN** the operating system's reduce-motion setting is on
- **WHEN** the first dish is added
- **THEN** every dish and category is in its new place at once
