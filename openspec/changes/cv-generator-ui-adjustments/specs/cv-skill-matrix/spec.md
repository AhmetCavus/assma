# Spec Delta

## Purpose

Put the skills with the most experience where a reader looks first.

## ADDED Requirements

### Requirement: The skill matrix is ordered by years of experience

The skill matrix SHALL list the skills by years of experience, highest first, in the preview, PDF and Markdown of every layout. Years set by hand SHALL replace the computed years for the order. Skills with equal years SHALL be ordered by most recent use, then by name.

#### Scenario: Highest on top

- **WHEN** a CV shows Android (3 years), Kotlin (7 years) and Scrum (5 years)
- **THEN** the matrix lists Kotlin, Scrum, Android

#### Scenario: Years set by hand

- **WHEN** the person raises Android to 8 years
- **THEN** the preview lists Android first

#### Scenario: Equal years

- **WHEN** two skills have the same years and one was used more recently
- **THEN** the more recently used skill comes first

#### Scenario: Two-column matrix

- **WHEN** the layout shows the matrix in two columns
- **THEN** the order runs row by row, starting at the top left

### Requirement: The editor's skill list uses the same order

The skill list in the CV generator SHALL be ordered by years, highest first. It SHALL NOT reorder while the person moves a slider; it SHALL take over the new order after saving.

#### Scenario: Moving a slider

- **WHEN** the person changes the years of a skill
- **THEN** its row stays in place, the preview shows the new order, and the list follows after saving
