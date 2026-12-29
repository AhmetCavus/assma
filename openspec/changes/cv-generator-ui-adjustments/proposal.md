# Proposal

## Why

Two details of the CV generator don't match how a CV is normally written:

- **Address:** the Header section edits the address in a single-line input, so a postal address can't be split into street, postal code and city. The profile form accepts several lines, but the CV import, the profile summary, the classic layout and the Markdown export flatten them again.
- **Skill matrix:** the skills are listed alphabetically. The strongest skills can end up at the bottom, although years of experience are what the matrix is about.

## What Changes

- **Multi-line address:** the address in the CV header becomes a multi-line field, like the one in the profile. Line breaks are kept when saving and shown wherever the address has its own block: preview, PDF, Markdown, profile summary and import review. The CV import keeps the line breaks it reads.
- **Skill matrix by years:** the matrix lists the skill with the most years first, in the preview, PDF and Markdown of every layout. Years set by hand count. The skill list in the editor uses the same order.

## Capabilities

### New Capabilities

- `cv-address`: how a multi-line address is entered, stored and shown.
- `cv-skill-matrix`: the order of the skill matrix.

### Modified Capabilities

None. The main specs folder is still empty. `cv-address` adds to the Header section described by the change `editor-actions-and-cv-options` and doesn't alter its requirements.

## Impact

- **shared:** address normalisation in `experience.ts`, `cvMatrix` order in `skills.ts`, address reading in `cvImport.ts`, address hints in DE and EN.
- **web:** `CvHeaderSection.tsx`, `CvEditorPage.tsx`, `CvImportPage.tsx`, `ExperiencePage.tsx`, `lib/cvDocument.ts` and styles.
- **server:** the import prompt asks for the address with line breaks. No new routes and no data migration.
- **Existing CVs:** saved CVs show the new skill order the next time they are opened. An application's stored PDF doesn't change, but its on-page preview is drawn live and shows the new order.

## Out of Scope

- Separate fields for street, postal code, city and country.
- Splitting existing one-line addresses automatically.
- A choice between several sort orders, or sorting by hand.
- The order of the roles, which are already sorted by years.
