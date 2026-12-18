# Proposal

## Why

Two editors put their main actions where people don't look for them:

- **Project editor:** Save, Back to overview, Archive and Delete sit at the bottom of a long form, below every card. You have to scroll past the whole form to save or archive.
- **CV generator:** the Save button and "Apply with this CV" sit at the bottom of the content column.

The CV generator is also missing options people ask for:

- **Header:** the header (name, job title such as "Software Engineer", e-mail, mobile, address, website) always comes from the Experience profile. A specialised CV from the CV library can't use a different job title or contact line without changing the profile for every CV.
- **Colours:** 9 of the 11 colour themes are dark or strong. There is no soft, pastel option.
- **Layouts:** there are 10 layouts. Several of them are variations of the sidebar.

## What Changes

- **Project editor actions:** an action bar at the top right of the page, above the cards. It holds Save (or "Save and assess"), Back to overview, Archive/Restore and Delete, each with an icon. The bar stays visible while the form scrolls. The bottom action row is removed.
- **CV generator actions:** the same kind of action bar at the top right holds Save and "Apply with this CV". It replaces the bottom row. PDF and Markdown stay in the preview header.
- **CV header overrides:** a new "Header" section in the CV generator edits name, job title, e-mail, phone, address and website for this CV only.
  - An empty field shows the profile value and follows it.
  - Each contact line can be hidden on this CV.
  - Preview, PDF, Markdown, saved CVs and application snapshots use the overridden header.
  - The Experience profile is never changed.
- **+5 pastel colour themes:** rose, lavender, mint, peach and sky. Their text stays readable (WCAG AA) on the light colour areas.
- **+5 layouts:** timeline, compact, centered, cards and stripe. Each one renders the same in the preview and the PDF. `sidebar` stays the default.

## Capabilities

### New Capabilities

- `page-actions`: the top-right action bar of the project editor and the CV generator.
- `cv-header`: per-CV overrides of the CV header.
- `cv-design`: the colour themes and layouts offered by the CV generator, including the new ones.

### Modified Capabilities

None. The main specs folder is still empty; the existing behaviour is described in these new capabilities.

## Impact

- **shared:** `cvDraftSchema` gets an optional `header`, `CV_THEMES` gets 5 palettes and `CV_LAYOUTS` gets 5 ids. The locales get labels in DE and EN.
- **web:** `ProjectEditorPage.tsx`, `CvEditorPage.tsx`, `lib/cvDocument.ts` (PDF, preview and Markdown) and new icons in `components/Icon.tsx`, plus styles.
- **server:** no new routes. CV drafts, saved CVs and application snapshots already store the whole `cvDraftSchema`, so the header goes with them.
- **Stored data:** additive. Older drafts have no `header` and keep showing the profile. Unknown design ids will fall back to the defaults from now on, but a rollback to older code is not clean (see design, Migration Plan).

## Out of Scope

- Editing the Experience profile from the CV generator.
- Other pages' action rows (Experience, references, applications).
- Custom colours or a colour picker.
- More photo frames.
