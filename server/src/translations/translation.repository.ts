import { createHash } from "node:crypto";
import {
  TRANSLATION_LIMITS,
  translationKey,
  type CvLanguage,
  type TranslationEntry,
} from "@assma/shared";
import TranslationModel, { type TranslationRecord } from "../models/translation.model.js";

type Stored = TranslationRecord & { _id: unknown };

const hashOf = (source: string) =>
  createHash("sha256").update(translationKey(source)).digest("hex");

let indexes: Promise<unknown> | null = null;

/** One translation per account, language and source text. */
function ready(): Promise<unknown> {
  indexes ??= TranslationModel.model.collection
    .createIndex({ ownerId: 1, language: 1, key: 1 }, { name: "one_per_text", unique: true })
    .catch((error: unknown) => {
      indexes = null;
      throw error;
    });
  return indexes;
}

const toEntry = (record: Stored): TranslationEntry => ({
  source: record.source,
  text: record.text,
  edited: record.edited,
  updatedAt: record.updatedAt.toISOString(),
});

export async function listTranslations(
  ownerId: string,
  language: CvLanguage,
): Promise<TranslationEntry[]> {
  const records = await TranslationModel.model
    .find({ ownerId, language })
    .sort({ updatedAt: -1 })
    .limit(TRANSLATION_LIMITS.perLanguage)
    .lean<Stored[]>();
  return records.map(toEntry);
}

/** Sources among `sources` that have no translation yet. */
export async function missing(
  ownerId: string,
  language: CvLanguage,
  sources: readonly string[],
): Promise<string[]> {
  const keys = new Map(sources.map((source) => [hashOf(source), translationKey(source)]));
  const found = await TranslationModel.model
    .find({ ownerId, language, key: { $in: [...keys.keys()] } }, { key: 1 })
    .lean<{ key: string }[]>();
  for (const record of found) {
    keys.delete(record.key);
  }
  return [...keys.values()];
}

/**
 * Stores a translation. A model translation never replaces one the person edited; the
 * person's own text always does.
 */
export async function store(
  ownerId: string,
  language: CvLanguage,
  source: string,
  text: string,
  edited: boolean,
): Promise<TranslationEntry | null> {
  await ready();
  const key = hashOf(source);
  const filter = edited ? { ownerId, language, key } : { ownerId, language, key, edited: false };
  try {
    const record = await TranslationModel.model
      .findOneAndUpdate(
        filter,
        {
          $set: { text, edited, updatedAt: new Date() },
          $setOnInsert: { ownerId, language, key, source: translationKey(source) },
        },
        { new: true, upsert: true, runValidators: true },
      )
      .lean<Stored | null>();
    await trim(ownerId, language);
    return record ? toEntry(record) : null;
  } catch (failure) {
    // The upsert of a model translation collides with an edited one: that one stays.
    if ((failure as { code?: number }).code === 11000 && !edited) {
      return null;
    }
    throw failure;
  }
}

export async function remove(ownerId: string, language: CvLanguage, source: string) {
  const result = await TranslationModel.model.deleteOne({ ownerId, language, key: hashOf(source) });
  return result.deletedCount > 0;
}

/** Keeps at most the limit per language, dropping the oldest unedited translations first. */
async function trim(ownerId: string, language: CvLanguage) {
  const count = await TranslationModel.model.countDocuments({ ownerId, language });
  const excess = count - TRANSLATION_LIMITS.perLanguage;
  if (excess <= 0) {
    return;
  }
  const oldest = await TranslationModel.model
    .find({ ownerId, language })
    .sort({ edited: 1, updatedAt: 1 })
    .limit(excess)
    .select({ _id: 1 })
    .lean<{ _id: unknown }[]>();
  await TranslationModel.model.deleteMany({ _id: { $in: oldest.map((record) => record._id) } });
}
