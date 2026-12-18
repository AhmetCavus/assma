# Spec Delta

## Purpose

Keep each editor's main actions where people look for them: at the top right of the page, above the content, reachable without scrolling to the end of a long form.

## ADDED Requirements

### Requirement: The project editor's actions sit at the top right

The project editor SHALL show its actions in a bar at the top right of the page, above the cards:

- Save (labelled "Save and assess" for a new or not yet assessed project);
- Back to overview;
- Archive or Restore;
- Delete.

Archive/Restore and Delete SHALL appear only for an existing project. The editor SHALL NOT repeat these actions at the bottom of the form.

#### Scenario: Editing an existing project

- **WHEN** the person opens an existing project for editing
- **THEN** Save, Back to overview, Archive (or Restore when archived) and Delete appear in the top-right bar, and the bottom of the form has no action row

#### Scenario: Capturing a new project

- **WHEN** the person opens the editor for a new project
- **THEN** the bar shows "Save and assess" and Back to overview, without Archive or Delete

#### Scenario: Submitting with Enter

- **WHEN** the person presses Enter in a single-line field of the project form
- **THEN** the project is saved, as with the Save button

#### Scenario: Deleting still asks first

- **WHEN** the person clicks Delete in the bar
- **THEN** a confirmation naming the project appears, and the project is deleted only after confirming

### Requirement: The CV generator's actions sit at the top right

The CV generator SHALL show Save and, for a project CV, "Apply with this CV" in a bar at the top right of the page. This holds for both project CVs and library CVs. Save SHALL stay disabled while there are no unsaved changes. The bottom action row of the content column SHALL be removed. PDF and Markdown export stay in the preview header.

#### Scenario: Project CV

- **WHEN** the person opens a project's CV
- **THEN** Save and "Apply with this CV" appear at the top right, and Save is disabled until something changes

#### Scenario: Library CV

- **WHEN** the person opens a CV from the CV library
- **THEN** only Save appears in the bar

### Requirement: Actions use icons and stay usable

Each action SHALL show an icon. On wide screens it SHALL also show its label. Below 640 px every action except Save SHALL show its icon only. Every action SHALL keep an accessible name and a tooltip. The bar SHALL stay visible at the top while the page scrolls, and it SHALL NOT cause horizontal scrolling at 390 px.

#### Scenario: Narrow screen

- **WHEN** the project editor is shown at 390 px width
- **THEN** Save keeps its label, the other actions show icons with accessible names, and the page doesn't scroll horizontally

#### Scenario: Long form

- **WHEN** the person scrolls to the end of the project form
- **THEN** the action bar is still visible at the top of the viewport
