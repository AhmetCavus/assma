# Spec Delta

## Purpose

Offer enough distinct colour themes and page layouts for a freelancer to give each CV a fitting look, with the preview and the exported PDF always matching.

## ADDED Requirements

### Requirement: Pastel colour themes are offered

Besides the existing themes, the CV generator SHALL offer five pastel themes: Rose, Lavender, Mint, Peach and Sky. For every theme, text SHALL meet WCAG AA contrast (at least 4.5:1):

- panel text and muted panel text on the colour area;
- the accent colour on white;
- body text on the light tint.

#### Scenario: Choosing a pastel theme

- **WHEN** the person selects "Mint"
- **THEN** the preview and the PDF use a light mint colour area with dark, readable text

#### Scenario: Contrast is enforced

- **WHEN** a theme's colours fall below 4.5:1 in any of the listed pairs
- **THEN** the automated tests fail

### Requirement: Five more layouts are offered

Besides the existing layouts, the CV generator SHALL offer:

- **Timeline:** references on a vertical line with dates.
- **Compact:** denser single column.
- **Centered:** centred header and headings.
- **Cards:** sections as tinted cards.
- **Stripe:** a colour stripe on the page edge.

"Sidebar left" SHALL remain the default for new CVs. Every layout SHALL work with every theme and photo frame, with and without a photo.

#### Scenario: Choosing a new layout

- **WHEN** the person selects "Timeline"
- **THEN** the preview shows the references on a timeline, and the downloaded PDF shows the same layout

#### Scenario: Long CV

- **WHEN** a CV with many references uses any layout
- **THEN** the PDF continues on further pages without text outside the page, and every selected reference appears

#### Scenario: New CV

- **WHEN** a new CV is created
- **THEN** its layout is "Sidebar left" and its theme is "Aubergine"

### Requirement: Unknown design values fall back to the defaults

When a stored CV names a theme, layout or photo frame that the app doesn't know, the app SHALL use the default for that value and keep the rest of the CV.

#### Scenario: Unknown layout id

- **WHEN** a stored CV names a layout that doesn't exist
- **THEN** the CV opens with "Sidebar left" and all its other content intact
