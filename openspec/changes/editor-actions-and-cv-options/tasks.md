# Tasks

## 1. Shared

- [x] 1.1 Add `header` (optional fields, `hidden` lines, default null) to `cvDraftSchema`, reusing the profile field rules. Verify: tests that old drafts parse with `header: null`, that invalid e-mail/phone are rejected, that empty strings mean "use profile", and that name/headline can't be hidden.
- [x] 1.2 Add `.catch(default)` to `theme`, `layout` and `photoShape` in `cvDesignSchema`. Verify: a test where an unknown layout id parses to `sidebar` and keeps the rest of the draft.
- [x] 1.3 Add the palettes `rose`, `lavender`, `mint`, `peach` and `sky`, plus a contrast test over **all** themes (panelText/panelMuted on panel, accent on white, ink/sub on tint ≥ 4.5:1). Fix any existing theme that fails. Verify: `npm test` green.
- [x] 1.4 Append `timeline`, `compact`, `centered`, `cards` and `stripe` to `CV_LAYOUTS`. Add DE/EN labels for the themes, the layouts and the Header section. Verify: type check green, and `sidebar` is still first.

## 2. Web: rendering

- [x] 2.1 Resolve the header once in `lib/cvDocument.ts` (override → profile → minus hidden) and use it in the PDF, the preview and `cvMarkdown`. The translation map includes the overridden headline. Verify: unit tests on the resolver; Markdown of a CV with a hidden phone has no phone line.
- [x] 2.2 Draw the five new layouts in the PDF, building on the existing flow and band helpers. Verify: a test renders every layout × long and short fixture without throwing, with every reference present and no text outside the page. _Done with a scratch harness (Vite SSR, 15 layouts × 2 themes × long/short, pdftotext checks for every reference and for words outside the page, page images reviewed), not a committed test: the web package has no test runner and the PDF code needs Vite for its fonts._
- [x] 2.3 Add the same five layouts to the preview. Verify: in the browser, preview and PDF match for each new layout with a pastel and a dark theme, with and without a photo.

## 3. Web: editors

- [x] 3.1 Add the icons `arrow-left`, `archive`, `restore` and `save`, and a `PageActions` component (right-aligned, sticky, labels collapse below 640 px except the primary action, `aria-label` + `title`).
- [x] 3.2 Project editor: move Save / Back to overview / Archive-Restore / Delete into `PageActions` (submit through `form="project-form"`) and remove the bottom row. Verify in the browser: new and existing project, Enter submits, Delete confirms, light/dark, 390 px without horizontal scroll, and the bar stays visible at the end of the form.
- [x] 3.3 CV generator: move Save and "Apply with this CV" into `PageActions` for project and library CVs, and remove the bottom row. Verify in the browser: Save disabled until a change; Apply appears only for project CVs.
- [x] 3.4 CV generator: add the Header section (profile values as placeholders, "Show on CV" toggles, "Reset to profile"). Verify in the browser: override the title, hide the address, save, reload; copy the saved CV into a project; apply and then change the override, and the application keeps the old value.

## 4. Integration

- [x] 4.1 `npm run check`, `npm test` and `npm run format:check` pass.
- [x] 4.2 Update the README pages table and the screenshots if the CV page changed visibly.
- [ ] 4.3 Archive the change with `openspec archive editor-actions-and-cv-options` once shipped.
