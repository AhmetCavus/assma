import type { Model } from "mongoose";
import ApplicationModel from "./application.model.js";
import ApplicationFileModel from "./applicationFile.model.js";
import ExperienceProfileModel from "./experienceProfile.model.js";
import ExperienceReferenceModel from "./experienceReference.model.js";
import ModelJobModel from "./modelJob.model.js";
import PreferencesModel from "./preferences.model.js";
import ProfileImageModel from "./profileImage.model.js";
import ProjectModel from "./project.model.js";
import SavedCvModel from "./savedCv.model.js";
import SkillFactsModel from "./skillFacts.model.js";
import TranslationModel from "./translation.model.js";

type OwnedCollection = { model: Model<{ ownerId: string }> };

/**
 * Every assma collection whose records carry `ownerId`. When a person deletes their account
 * or leaves assma, their records are removed from each collection listed here, so a new model
 * must be added to this list (a test fails for any `Assma*` model with `ownerId` that is missing).
 */
export const OWNED_COLLECTIONS: readonly OwnedCollection[] = [
  ApplicationModel,
  ApplicationFileModel,
  ExperienceProfileModel,
  ExperienceReferenceModel,
  ModelJobModel,
  PreferencesModel,
  ProfileImageModel,
  ProjectModel,
  SavedCvModel,
  SkillFactsModel,
  TranslationModel,
] as unknown as OwnedCollection[];

/** Removes everything a person has in assma. Safe to run again. */
export async function deleteOwnedRecords(ownerId: string): Promise<void> {
  await Promise.all(OWNED_COLLECTIONS.map(({ model }) => model.deleteMany({ ownerId })));
}
