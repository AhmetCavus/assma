import {
  cvLanguageSchema,
  translationEditSchema,
  translationKey,
  translationRequestSchema,
  translationResetSchema,
  type CvLanguage,
  type TranslationJob,
} from "@assma/shared";
import type { Account } from "../platform/account.js";
import { AssmaError, notFound } from "../platform/errors.js";
import { inference } from "../platform/inference/provider.js";
import { DAY, HOUR, modelJobs, type JobProgress, type JobView } from "../platform/modelJobs.js";
import { RateLimiter } from "../platform/rateLimit.js";
import * as repository from "./translation.repository.js";
import {
  answerOf,
  partsOf,
  TRANSLATION_SCHEMA,
  translationMessages,
} from "./translation.prompt.js";

const KIND = "translation";
const PART_TIMEOUT_MS = 10 * 60 * 1000;

type Input = { language: CvLanguage; texts: string[] };
type Result = { translated: number; total: number };

async function translate(
  { language, texts }: Input,
  ownerId: string,
  signal: AbortSignal,
  progress: (update: JobProgress) => void,
): Promise<Result> {
  const parts = partsOf(texts);
  let translated = 0;
  for (const [index, part] of parts.entries()) {
    progress({ found: translated, part: index + 1, parts: parts.length });
    let output = "";
    for await (const delta of inference().streamStructured(
      { messages: translationMessages(language, part), schema: TRANSLATION_SCHEMA },
      AbortSignal.any([signal, AbortSignal.timeout(PART_TIMEOUT_MS)]),
    )) {
      output += delta;
    }
    let answer: Map<number, string>;
    try {
      answer = answerOf(output, part.length);
    } catch {
      throw new Error("unreadable");
    }
    for (const [id, text] of answer) {
      // Stored part by part, so a later failure keeps what was already translated.
      await repository.store(ownerId, language, part[id]!, text, false);
      translated += 1;
    }
  }
  if (translated === 0 && texts.length > 0) {
    throw new Error("unreadable");
  }
  progress({ found: translated, part: parts.length, parts: parts.length });
  return { translated, total: texts.length };
}

modelJobs.define<Input, Result>(KIND, {
  run: translate,
  notify: true,
  keepInput: false,
  keepFor: DAY,
});

const translationsPerAccount = new RateLimiter(30, HOUR, "cv-translation");

function toJob(view: JobView<Result, Input>, total: number): TranslationJob {
  return {
    id: view.id,
    state: view.state,
    position: view.position,
    done: view.result?.translated ?? view.progress.found,
    total: view.result?.total ?? total,
    startedAt: view.startedAt,
    error: view.error,
  };
}

export const languageOf = (value: unknown) => {
  const parsed = cvLanguageSchema.safeParse(value);
  if (!parsed.success) {
    throw notFound();
  }
  return parsed.data;
};

export const list = (account: Account, language: CvLanguage) =>
  repository.listTranslations(account.id, language);

/**
 * Translates the texts that have none yet in the background. Answers null when every text
 * is translated already.
 */
export async function start(
  account: Account,
  language: CvLanguage,
  input: unknown,
): Promise<TranslationJob | null> {
  const { texts } = translationRequestSchema.parse(input);
  const unique = [...new Set(texts.map(translationKey))];
  const open = await repository.missing(account.id, language, unique);
  if (open.length === 0) {
    return null;
  }
  await translationsPerAccount.attempt(account.id);
  const view = await modelJobs.start<Result, Input>(
    account.id,
    KIND,
    { language, texts: open },
    language,
  );
  return toJob(view, open.length);
}

export async function job(account: Account, id: string): Promise<TranslationJob> {
  const view = await modelJobs.get<Result, Input>(account.id, KIND, id);
  // The total is known to whoever started the job; a running job reports 0.
  return toJob(view, 0);
}

export const cancel = (account: Account, id: string) => modelJobs.cancel(account.id, KIND, id);

/** The person's own wording replaces the translation and survives later runs. */
export async function edit(account: Account, language: CvLanguage, input: unknown) {
  const { source, text } = translationEditSchema.parse(input);
  const entry = await repository.store(account.id, language, source, text, true);
  if (!entry) {
    throw new AssmaError(409, "conflict");
  }
  return entry;
}

/** Forgets a translation, so the next run translates the text again. */
export async function reset(account: Account, language: CvLanguage, input: unknown) {
  const { source } = translationResetSchema.parse(input);
  await repository.remove(account.id, language, source);
  return { source };
}
