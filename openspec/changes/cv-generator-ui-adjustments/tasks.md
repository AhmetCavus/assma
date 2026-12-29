# Tasks

## 1. Shared

- [ ] 1.1 Normalise the address lines in `profileInputSchema` (and with it `cvHeaderSchema`). Verify: tests for CRLF, blank lines, spaces around lines and the length limit.
- [ ] 1.2 Keep line breaks of the address in the CV import and ask for them in the import prompt. Verify: an import test with a two-line address.
- [ ] 1.3 Sort `cvMatrix` by years, last use and name; remove the unused alphabetical helper. Verify: tests for hand-set years and for ties.
- [ ] 1.4 Say in the DE/EN address hint that each part goes on its own line, and in the skills hint that the matrix starts with the most years.

## 2. Web

- [ ] 2.1 Use a textarea for the address in the Header section, with the profile's address as placeholder.
- [ ] 2.2 Show the address lines in the classic layout (preview and PDF) and in Markdown; join them with a comma in one-row layouts without doubling commas.
- [ ] 2.3 Show the address lines in the profile summary and the import review.
- [ ] 2.4 Sort the editor's skill list by the saved years.

## 3. Integration

- [ ] 3.1 `npm run check`, `npm test` and the web build pass; changed files are formatted.
- [ ] 3.2 Render every layout with a multi-line address and check the address lines and the matrix order in the PDF text.
- [ ] 3.3 Check the Header section and the preview in a browser.
- [ ] 3.4 Update the README.
- [ ] 3.5 Archive the change once shipped.
