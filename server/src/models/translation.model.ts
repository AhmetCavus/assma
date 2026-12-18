import { createCollection, Provider } from "yappio";

/** One translated CV text of an account, for one target language. */
export type TranslationRecord = {
  ownerId: string;
  language: string;
  /** SHA-256 of the trimmed source, so long texts can be indexed. */
  key: string;
  source: string;
  text: string;
  /** Changed by the person; a translation run leaves it alone. */
  edited: boolean;
  updatedAt: Date;
};

export default createCollection<TranslationRecord>("AssmaTranslation").withSchema({
  ownerId: { ...Provider.String, required: true, index: true },
  language: { ...Provider.String, required: true },
  key: { ...Provider.String, required: true },
  source: { ...Provider.String, required: true },
  text: { ...Provider.String, required: true },
  edited: { ...Provider.Boolean, default: false },
  updatedAt: { ...Provider.Date, required: true },
});
