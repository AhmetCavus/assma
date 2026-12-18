import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CV_LAYOUTS,
  CV_THEMES,
  cvDesignSchema,
  cvDraftSchema,
  DEFAULT_CV_DESIGN,
  type Rgb,
} from "../src/index.js";

const luminance = (color: Rgb) => {
  const [r, g, b] = color.map((channel) =>
    channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  ) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: Rgb, b: Rgb) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
};
const WHITE: Rgb = [1, 1, 1];

test("every theme keeps its text readable (WCAG AA, 4.5:1)", () => {
  for (const [id, palette] of Object.entries(CV_THEMES)) {
    const pairs: [string, Rgb, Rgb][] = [
      ["panelText on panel", palette.panelText, palette.panel],
      ["panelMuted on panel", palette.panelMuted, palette.panel],
      ["accent on white", palette.accent, WHITE],
      ["ink on tint", palette.ink, palette.tint],
      ["sub on tint", palette.sub, palette.tint],
    ];
    for (const [pair, text, background] of pairs) {
      const ratio = contrast(text, background);
      assert.ok(ratio >= 4.5, `${id}: ${pair} is ${ratio.toFixed(2)}:1`);
    }
  }
});

test("the pastel themes and the new layouts are offered, sidebar stays the default", () => {
  for (const id of ["rose", "lavender", "mint", "peach", "sky"]) {
    assert.ok(id in CV_THEMES, id);
  }
  assert.equal(Object.keys(CV_THEMES).length, 16);
  assert.equal(CV_LAYOUTS.length, 15);
  assert.equal(CV_LAYOUTS[0], "sidebar");
  assert.deepEqual(cvDesignSchema.parse({}), DEFAULT_CV_DESIGN);
});

test("an unknown design value falls back to its default and keeps the rest of the CV", () => {
  const draft = cvDraftSchema.parse({
    summary: "Hi",
    design: { theme: "neon", layout: "zigzag", photoShape: "star" },
  });
  assert.deepEqual(draft.design, DEFAULT_CV_DESIGN);
  assert.equal(draft.summary, "Hi");
  assert.deepEqual(cvDesignSchema.parse({ theme: "mint", layout: "timeline" }), {
    theme: "mint",
    layout: "timeline",
    photoShape: "circle",
  });
});
