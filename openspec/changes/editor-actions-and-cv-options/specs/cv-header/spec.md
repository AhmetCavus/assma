# Spec Delta

## Purpose

Let a CV show its own header (name, job title and contact lines), so a specialised CV can present a different title or contact line without changing the Experience profile that every other CV uses.

## ADDED Requirements

### Requirement: A CV can override its header fields

The CV generator SHALL offer a Header section with name, job title, e-mail, phone, address and website for the CV being edited. A field left empty SHALL use the Experience profile's value and follow later profile changes. A filled field SHALL replace the profile value on this CV only. The fields SHALL follow the profile's validation rules and length limits.

#### Scenario: Different job title on one CV

- **WHEN** the profile's job title is "Software Engineer" and the person enters "Mobile Lead" in this CV's header
- **THEN** this CV shows "Mobile Lead", while other CVs and the profile keep "Software Engineer"

#### Scenario: Empty field follows the profile

- **WHEN** this CV's e-mail field is empty and the person later changes the e-mail in the profile
- **THEN** this CV shows the new profile e-mail, and the empty field shows it as a placeholder

#### Scenario: Invalid value

- **WHEN** the person enters an e-mail without "@" or a phone number with letters
- **THEN** the field shows the same error as in the profile, and the CV is not saved

### Requirement: Contact lines can be hidden per CV

The person SHALL be able to hide e-mail, phone, address and website on a CV, even when the profile has a value. Name and job title SHALL NOT be hideable. "Reset to profile" SHALL clear all overrides and hidden lines of the CV.

#### Scenario: Hide the address

- **WHEN** the person hides the address on a CV
- **THEN** the preview, PDF and Markdown of that CV show no address line, and the profile still has it

#### Scenario: Reset

- **WHEN** the person clicks "Reset to profile"
- **THEN** every header field is empty again and the CV shows the profile's values with all contact lines visible

### Requirement: Every output uses the resolved header

The preview, PDF and Markdown SHALL all use the same resolved header: override, else profile, without hidden lines. With translation on, an overridden job title SHALL be translated like the profile's. Saved CVs SHALL keep their header overrides. Copying a saved CV into a project SHALL copy them too. An application SHALL freeze the header as submitted.

#### Scenario: Saved CV reused in a project

- **WHEN** a library CV with job title "Mobile Lead" and a hidden phone is selected for a project's CV
- **THEN** the project's CV shows "Mobile Lead" and no phone line

#### Scenario: Application keeps the header

- **WHEN** the person applies with a CV whose e-mail is overridden and later changes that override
- **THEN** the application still shows the e-mail as it was when submitted

#### Scenario: Existing CVs

- **WHEN** a CV saved before this change is opened
- **THEN** it has no overrides and shows the profile's header as before
