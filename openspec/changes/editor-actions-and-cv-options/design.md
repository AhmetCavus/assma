# Design

## Context

- **Project editor** (`web/src/pages/ProjectEditorPage.tsx`):
  - A back link at the top left, the title, mode chips, status, then `<form>` with the `capture-grid` cards.
  - `form-actions page-actions` at the end holds:
    - the submit button ("Save changes" or "Save and assess");
    - a "Back to overview" link;
    - Archive/Restore;
    - Delete (`push-right`, trash icon).
- **CV generator** (`web/src/pages/CvEditorPage.tsx`), used for project CVs and for library CVs (`/cv/:id`):
  - The bottom of the content column holds `form-actions` with Save (disabled until the draft changes) and, for a project CV, "Apply with this CV".
  - PDF and Markdown are already in the preview header.
- **CV header:** `web/src/lib/cvDocument.ts` builds the header from `experience.profile`:
  - name and headline;
  - contact lines `address` (or `location` when there is no address), `phone`, `email` and `website`.
  - With translation on, the headline is translated.
- **Design:** `shared/src/cvDesign.ts` has 11 palettes (`CvPalette`: panel, panelText, panelMuted, panelTrack, accent, tint, ink, sub, line, track) and 10 layouts. The PDF code branches on the layout id, and the preview draws "the same layouts as the PDF".
- **Icons:** `components/Icon.tsx` is a small inline SVG set (`trash`, `check`, `plus`, `file`, `send`, …). It has no archive, arrow-left or save icon yet.

## Goals / Non-Goals

**Goals:**

- One action-bar pattern for both editors.
- Header overrides that every output honours: preview, PDF, Markdown, saved CVs and applications.
- New themes and layouts with preview and PDF in parity.

**Non-Goals:**

- No new icon library.
- No server routes.
- No change to the profile.

## Decisions

### 1. One `PageActions` component, sticky at the top right

- A small component renders a right-aligned toolbar in the page header, on the same row as the title on wide screens. It sits above the cards on narrow screens.
- It uses `position: sticky; top: <shell offset>`, so the actions stay reachable while a long form scrolls.
- Each action is an icon plus a short label.
  - Below 640 px the labels collapse to icons only. Every button keeps an accessible name (`aria-label`) and a `title`.
  - The primary action (Save) keeps its label at every width, because it is the one people look for.
- **Project editor:**
  - The submit button lives outside `<form>` and uses `form="project-form"`, so Enter in a field still submits.
  - "Back to overview" uses an arrow-left icon.
  - Archive/Restore uses archive/restore icons.
  - Delete uses trash, styled destructive, last in the row, and keeps its confirmation.
- **CV generator:**
  - Save uses a check icon and stays disabled while nothing changed.
  - "Apply with this CV" uses send and appears for project CVs only.
  - The "unsaved" status shows next to the bar.
- New icons: `arrow-left`, `archive`, `restore`, `save`. They are drawn in the existing 24-unit stroke style.

Alternatives considered: a floating bottom bar (hides content on mobile), or keeping the bottom row and adding a duplicate at the top (two places for the same action).

### 2. Header overrides as an optional object on the draft

```ts
header: {
  name?: string; headline?: string; email?: string;
  phone?: string; address?: string; website?: string;
  hidden?: ("email" | "phone" | "address" | "website")[];
} | null   // default null
```

- **Fields:** a missing or empty field means "use the profile". The same validation as the profile applies: e-mail format, phone pattern, website normalised to https, and the same length limits. The profile schema's field rules are reused.
- **Hidden lines:** `hidden` removes a contact line from this CV, even when the profile has a value. Name and job title can't be hidden.
- **Resolution:** `cvDocument.ts` resolves the header once (override, else profile, minus hidden) and every renderer reads the result. That covers the PDF, the preview, `cvMarkdown` and translation (an overridden headline is translated like the profile headline).
- **Where it's stored:** saved CVs and application snapshots already store `cvDraftSchema`, so they carry the header unchanged. Applications freeze it with the rest of the draft.
- **UI:** a "Header" `CvSection` at the top of the content column.
  - Each field shows the profile value as its placeholder, so an empty field visibly follows the profile.
  - Each contact line has a "Show on CV" toggle.
  - "Reset to profile" clears every override.

Alternative: a sentinel "" meaning "hidden". It was rejected because an empty input already reads as "not overridden", and two meanings for one empty field confuse people.

### 3. Pastel themes as light-panel palettes

The new themes `rose`, `lavender`, `mint`, `peach` and `sky` follow `mist`:

- a light pastel `panel`;
- dark `panelText` and `panelMuted`;
- a mid-tone `accent` dark enough for text on white;
- a soft `tint` and `track`.

A unit test checks contrast:

- `panelText` on `panel` ≥ 4.5:1 and `panelMuted` on `panel` ≥ 4.5:1;
- `accent` on white ≥ 4.5:1;
- `ink` and `sub` on `tint` ≥ 4.5:1.

The test runs over **all** themes, so it also guards the existing ones. If an existing theme fails, the colour is adjusted in this change.

`PHOTO_ON_PANEL` frame logic already handles light panels (`mist`, `sand`); the new themes use the same path.

### 4. Five new layouts, each a branch in the PDF and the preview

| Id         | Idea                                                                                                     |
| ---------- | -------------------------------------------------------------------------------------------------------- |
| `timeline` | Single column; references on a vertical line with dots and dates on the left.                            |
| `compact`  | Single column with smaller type and tighter spacing, aimed at fitting two pages' content on fewer pages. |
| `centered` | Centred name, title, photo and contact block above a single column; section headings centred.            |
| `cards`    | References and side sections as tinted cards with rounded corners on a white page.                       |
| `stripe`   | A narrow colour stripe on the left edge of every page; name and photo in a header row; single column.    |

- The new ids are appended to `CV_LAYOUTS`, so `sidebar` stays first and the default.
- `PHOTO_ON_PANEL` stays as is: none of the new layouts puts the photo on the colour area.
- The preview's layout switch gets the same five branches.
- A test renders every layout × a long and a short fixture to PDF. It checks that rendering doesn't throw, that no text runs outside the page, and that every reference appears.

## Risks / Trade-offs

- **[Five layouts are a lot of PDF code]:** `cvDocument.ts` is ~1,700 lines. Mitigation: build on the existing flow and band helpers. `compact` and `stripe` are mostly parameters of the single-column flow, so the real new drawing is `timeline`, `cards` and `centered`.
- **[Sticky bar covers content]:** the bar is one row high, has a solid background and leaves the page's scroll padding. Check it at 390 px.
- **[Override drift]:** a CV with an overridden e-mail no longer follows profile changes for that field. This is intended. The placeholder still shows the profile value next to the override, so the difference is visible.

## Migration Plan

- **Forward:** additive. There is no data migration and no server change.
- **Unknown values degrade from now on:** `theme`, `layout` and `photoShape` get `.catch(default)` in `cvDesignSchema`. An unknown id then falls back to `aubergine` / `sidebar` / `circle` instead of failing the whole draft. Today the project repository `safeParse`s the draft, so a failure there turns the project's CV into `null`.
- **Rollback is not clean:** code from before this change has no `.catch`. On that code, a draft that uses a new theme or layout id is read as "no CV" for projects, and saved CVs fail to load. Before a rollback, reset those drafts' design to an existing id with a one-off script. Alternatively, ship the `.catch` part first in its own release.
- **`header`:** older code strips the unknown `header` key (zod's default `strip`), so the overrides are lost on the next save but nothing breaks.
