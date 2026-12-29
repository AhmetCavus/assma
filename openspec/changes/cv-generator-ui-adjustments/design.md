# Design

## Context

- `profileInputSchema.address` is a trimmed string of up to 200 characters that may contain newlines. `cvHeaderSchema` picks the same rule.
- The profile form uses a textarea; `CvHeaderSection` renders every field as an `<input>`, which drops newlines.
- Layouts show contact details in one of three ways: a contact block (three sidebar layouts and header), one line per entry (classic), or a single row separated by dots (all others). Only the block shows newlines today.
- `cvMatrix` sorts alphabetically and is the only source of the matrix for the preview, PDF and Markdown.

## Decisions

### 1. Normalise the address in the shared schema

The schema trims each line, drops empty lines and turns `\r\n` into `\n`. Profile and CV header share the rule, so preview, PDF and stored value agree. The 200-character limit stays.

### 2. A row of contact details keeps the address on one line

Where the address has its own block or line, each address line is its own line. In layouts that put all contact details in one dot-separated row, the lines are joined with ", ", because a line break there would split the row between unrelated details. A comma typed at the end of a line is not doubled.

Alternative: move the address out of the row in those ten layouts. Rejected, because it changes their header design and height.

### 3. Matrix order: years, then last use, then name

`cvMatrix` sorts by the years shown (set by hand, else computed), highest first. Ties go to the more recently used skill, then to the name in the CV's language. The two-column grid reads row by row, so the highest is top left. Sorting in `cvMatrix` covers every output at once.

The order in which skills are _selected_ by default (project-relevant first, then most practised) doesn't change; only the display order does.

### 4. The editor list sorts by the saved years

The skill list in the editor has a slider per skill. Sorting on every slider step would move the row away from the pointer. The list therefore sorts by the last saved years and reorders after saving; the preview reorders immediately.

## Risks

- **Changed look of saved CVs:** intended. The PDFs stored with applications are not redrawn.
- **Import depends on the model:** if it returns the address on one line, the address stays on one line and can be edited.
