# Spec Delta

## Purpose

Let a postal address be written on several lines and keep those lines from the input to the finished CV.

## ADDED Requirements

### Requirement: The address is entered on several lines

The profile form and the Header section of the CV generator SHALL both offer a multi-line address field in which Enter starts a new line. Line breaks SHALL be kept when saving. Spaces around a line and empty lines SHALL be removed.

#### Scenario: Address with a line break on one CV

- **WHEN** the person enters "Königsallee 1", Enter, "40212 Düsseldorf" as this CV's address and saves
- **THEN** reopening the CV shows the address on the same two lines

#### Scenario: Empty lines

- **WHEN** the person leaves an empty line between street and city
- **THEN** the CV shows street and city directly below each other

#### Scenario: Profile address as placeholder

- **WHEN** this CV's address is empty and the profile has a two-line address
- **THEN** the field shows both lines as its placeholder

### Requirement: The CV shows the address lines

The preview, PDF and Markdown SHALL show each address line on its own line wherever the address has its own block or line. Layouts that put all contact details in one row SHALL join the address lines with a comma and a space, without doubling a comma that ends a line.

#### Scenario: Contact block

- **WHEN** a CV with a two-line address uses the sidebar or classic layout
- **THEN** the preview and the PDF show the address on two lines

#### Scenario: Contact row

- **WHEN** the same CV uses the modern layout
- **THEN** the contact row shows "Königsallee 1, 40212 Düsseldorf"

#### Scenario: Existing one-line address

- **WHEN** the stored address has no line break
- **THEN** it is shown as before

### Requirement: The import keeps address lines

The CV import SHALL keep line breaks in an address it reads, and the import review and profile summary SHALL show them.

#### Scenario: Two-line address in the imported CV

- **WHEN** the import reads an address with street and city on separate lines
- **THEN** the review shows both lines, and the profile stores them
