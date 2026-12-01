import {
  cvImportApplySchema,
  cvImportRequestSchema,
  EXPERIENCE_LIMITS,
  profileFill,
  profileInputSchema,
  type CvImportApplied,
  type CvImportJob,
  type CvImportStatus,
  type CvSuggestions,
} from "@assma/shared";
import type { Account } from "../platform/account.js";
import { AssmaError } from "../platform/errors.js";
import { cachedAvailability, inference } from "../platform/inference/provider.js";
import { RateLimiter } from "../platform/rateLimit.js";
import { DAY, modelJobs, type JobView } from "../platform/modelJobs.js";
import { readCv } from "./cvImport.reader.js";
import * as repository from "./experience.repository.js";

const KIND = "cv";

// The review shows the CV next to what was found, so the text stays until it is applied.
modelJobs.define<{ text: string }, CvSuggestions>(KIND, {
  run: ({ text }, _ownerId, signal, progress) => readCv(text, signal, progress),
  notify: true,
  keepInput: true,
  keepFor: 7 * DAY,
});

function toCvJob(view: JobView<CvSuggestions, { text: string }>): CvImportJob {
  return {
    id: view.id,
    state: view.state,
    position: view.position,
    found: view.result ? view.result.references.length : view.progress.found,
    part: view.progress.part,
    parts: view.progress.parts,
    startedAt: view.startedAt,
    suggestions: view.result,
    text: view.input?.text ?? null,
    error: view.error,
  };
}

const importsPerAccount = new RateLimiter(20, 60 * 60 * 1000, "cv-import");

export async function status(): Promise<CvImportStatus> {
  return { available: await cachedAvailability(), model: inference().modelId };
}

export async function start(account: Account, input: unknown) {
  const { text } = cvImportRequestSchema.parse(input);
  await importsPerAccount.attempt(account.id);
  return toCvJob(await modelJobs.start(account.id, KIND, { text }));
}

export async function job(account: Account, id: string) {
  return toCvJob(await modelJobs.get<CvSuggestions, { text: string }>(account.id, KIND, id));
}

export async function cancel(account: Account, id: string) {
  return modelJobs.cancel(account.id, KIND, id);
}

/**
 * Saves the reviewed selection. Profile fields fill only what is still empty, so an import
 * never overwrites details the person already confirmed.
 */
export async function apply(account: Account, input: unknown): Promise<CvImportApplied> {
  const selection = cvImportApplySchema.parse(input);
  const existing = await repository.countReferences(account.id);
  if (existing + selection.references.length > EXPERIENCE_LIMITS.references) {
    throw new AssmaError(409, "reference_limit");
  }
  let profileFields: string[] = [];
  if (selection.profile) {
    const saved = await repository.findProfile(account.id);
    const fill = profileFill(saved, profileInputSchema.required().parse(selection.profile));
    profileFields = Object.keys(fill);
    if (profileFields.length > 0 || !saved) {
      const { updatedAt: _updatedAt, ...current } = saved ?? {
        ...profileInputSchema.parse({}),
        updatedAt: null,
      };
      await repository.saveProfile(account.id, { ...current, ...fill });
    }
  }
  await repository.createReferences(account.id, selection.references);
  if (selection.jobId) {
    await modelJobs.consume(account.id, KIND, selection.jobId);
  }
  return { references: selection.references.length, profileFields };
}
