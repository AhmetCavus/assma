import { z } from "zod";
import { CV_LANGUAGES } from "./cvDesign.js";

/**
 * Translated CV content. One translation per text and target language, kept for the whole
 * account, so every CV that shows the same text in that language reuses it. Skills,
 * organisations, names and contact details are never translated.
 */

export const TRANSLATION_LIMITS = {
  /** The longest text a CV shows (a reference contribution). */
  source: 3500,
  /** Translations may come out longer than their source. */
  text: 6000,
  /** Texts of one CV, as one job or one application. */
  texts: 300,
  /** Stored translations per account and language; the oldest unedited go first. */
  perLanguage: 1500,
};

export const cvLanguageSchema = z.enum(CV_LANGUAGES);

/** The key a text is stored and looked up by. */
export const translationKey = (text: string) => text.trim();

export const translationEntrySchema = z.object({
  source: z.string(),
  text: z.string(),
  /** Changed by the person; a new translation run leaves it as it is. */
  edited: z.boolean(),
  updatedAt: z.string().datetime(),
});
export type TranslationEntry = z.infer<typeof translationEntrySchema>;

const sourceSchema = z.string().trim().min(1).max(TRANSLATION_LIMITS.source);

export const translationRequestSchema = z.object({
  texts: z.array(sourceSchema).min(1).max(TRANSLATION_LIMITS.texts),
});
export type TranslationRequest = z.infer<typeof translationRequestSchema>;

export const translationEditSchema = z.object({
  source: sourceSchema,
  text: z.string().trim().min(1).max(TRANSLATION_LIMITS.text),
});
export type TranslationEdit = z.infer<typeof translationEditSchema>;

export const translationResetSchema = z.object({ source: sourceSchema });

export const translationJobSchema = z.object({
  id: z.string(),
  state: z.enum(["queued", "reading", "done", "failed"]),
  position: z.number().int().min(0),
  /** Texts translated so far. */
  done: z.number().int().min(0),
  total: z.number().int().min(0),
  startedAt: z.string().datetime(),
  error: z.string().nullable(),
});
export type TranslationJob = z.infer<typeof translationJobSchema>;

/** Translations a CV uses, by source text; frozen with an application. */
export const translationMapSchema = z
  .record(z.string().max(TRANSLATION_LIMITS.source), z.string().max(TRANSLATION_LIMITS.text))
  .refine((map) => Object.keys(map).length <= TRANSLATION_LIMITS.texts, "too_many");
export type TranslationMap = Readonly<Record<string, string>>;

/** The translation of a text, or the text itself when there is none. */
export function translated(map: TranslationMap | null, text: string): string {
  if (!map || !text.trim()) {
    return text;
  }
  return map[translationKey(text)] ?? text;
}
