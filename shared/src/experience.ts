import { z } from "zod";
import { identifier } from "./account.js";

/**
 * Contracts for the Experience page: the freelancer's personal details and the project
 * references assma later matches against listings and selects for a CV.
 */

export const EXPERIENCE_LIMITS = {
  name: 80,
  headline: 80,
  location: 80,
  email: 254,
  summary: 800,
  phone: 40,
  address: 200,
  website: 200,
  certificate: 120,
  certificates: 30,
  hobby: 60,
  hobbies: 20,
  images: 6,
  language: 60,
  languages: 12,
  degree: 120,
  institution: 120,
  educationNote: 200,
  education: 12,
  /** A square JPEG, resized in the browser; base64 makes it about a third larger. */
  imageBytes: 600 * 1024,
  organization: 120,
  role: 120,
  contribution: 3500,
  skill: 40,
  skillsPerReference: 40,
  link: 500,
  linksPerReference: 10,
  references: 100,
} as const;

const text = (max: number) => z.string().trim().max(max);
const required = (max: number) => text(max).min(1, "required");

/** A calendar month, "YYYY-MM". References need no finer dates. */
export const yearMonthSchema = z
  .string()
  .regex(/^(19[5-9]\d|20\d\d)-(0[1-9]|1[0-2])$/, "invalid_month");
export type YearMonth = z.infer<typeof yearMonthSchema>;

export const certificateSchema = z.object({
  name: required(EXPERIENCE_LIMITS.certificate),
  issuer: text(EXPERIENCE_LIMITS.certificate).default(""),
  /** Year obtained, or "" when unknown. */
  year: z
    .union([z.literal(""), z.string().regex(/^(19[5-9]\d|20\d\d)$/, "invalid_year")])
    .default(""),
});
export type Certificate = z.infer<typeof certificateSchema>;

/** From native speaker down to beginner, in CV order. */
export const LANGUAGE_LEVELS = ["native", "C2", "C1", "B2", "B1", "A2", "A1"] as const;
export const languageLevelSchema = z.enum(LANGUAGE_LEVELS);
export type LanguageLevel = z.infer<typeof languageLevelSchema>;

export const languageSchema = z.object({
  name: required(EXPERIENCE_LIMITS.language),
  level: languageLevelSchema.default("B2"),
});
export type Language = z.infer<typeof languageSchema>;

const year = z.union([z.literal(""), z.string().regex(/^(19[5-9]\d|20\d\d)$/, "invalid_year")]);

export const educationSchema = z
  .object({
    degree: required(EXPERIENCE_LIMITS.degree),
    institution: text(EXPERIENCE_LIMITS.institution).default(""),
    start: year.default(""),
    /** "" while ongoing or unknown. */
    end: year.default(""),
    note: text(EXPERIENCE_LIMITS.educationNote).default(""),
  })
  .refine((entry) => !entry.start || !entry.end || entry.end >= entry.start, {
    message: "end_before_start",
    path: ["end"],
  });
export type Education = z.infer<typeof educationSchema>;

/** Newest first: by end year (ongoing first), then start year. */
export function sortEducation<T extends Pick<Education, "start" | "end">>(
  entries: readonly T[],
): T[] {
  return [...entries].sort(
    (a, b) => (b.end || "9999").localeCompare(a.end || "9999") || b.start.localeCompare(a.start),
  );
}

const website = z.union([
  z.literal(""),
  z
    .string()
    .trim()
    .max(EXPERIENCE_LIMITS.website)
    .transform((value) => (/^https?:\/\//i.test(value) ? value : `https://${value}`))
    .pipe(z.string().url("invalid_url")),
]);

/** A project link: the address is completed with https:// when no scheme was typed. */
export const referenceLinkSchema = z
  .string()
  .trim()
  .min(1)
  .max(EXPERIENCE_LIMITS.link, "too_long")
  .transform((value) => (/^https?:\/\//i.test(value) ? value : `https://${value}`))
  // Checked by pattern too: browsers' URL parsers differ (Chromium accepts spaces in hosts).
  .pipe(
    z
      .string()
      .regex(/^https?:\/\/[^\s/?#@]+\.[^\s/?#@]+(?:[/?#]\S*)?$/i, "invalid_url")
      .url("invalid_url"),
  );

/** Empty entries are dropped and repeated links kept once. */
const referenceLinksSchema = z
  .array(z.string().max(EXPERIENCE_LIMITS.link * 2))
  .max(EXPERIENCE_LIMITS.linksPerReference * 2)
  .transform((links) => links.map((link) => link.trim()).filter(Boolean))
  .pipe(z.array(referenceLinkSchema).max(EXPERIENCE_LIMITS.linksPerReference, "too_many"))
  .transform((links) => [...new Set(links)]);

/** Trimmed address lines without empty ones, separated by "\n". */
export function addressLines(address: string): string {
  return address
    .split(/\r\n?|\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");
}

/** The address on one line, for a row of contact details; a comma ending a line is not doubled. */
export function addressInline(address: string): string {
  return address.replace(/\s*,?\s*\n\s*/g, ", ");
}

export const profileInputSchema = z.object({
  name: text(EXPERIENCE_LIMITS.name).default(""),
  headline: text(EXPERIENCE_LIMITS.headline).default(""),
  location: text(EXPERIENCE_LIMITS.location).default(""),
  email: z.union([z.literal(""), z.string().trim().email("invalid_email").max(254)]).default(""),
  phone: z
    .string()
    .trim()
    .max(EXPERIENCE_LIMITS.phone)
    .regex(/^[+\d][\d\s()/.-]*$|^$/, "invalid_phone")
    .default(""),
  /** Postal address, one line per part. */
  address: z
    .string()
    .transform(addressLines)
    .pipe(z.string().max(EXPERIENCE_LIMITS.address))
    .default(""),
  website: website.default(""),
  summary: text(EXPERIENCE_LIMITS.summary).default(""),
  certificates: z.array(certificateSchema).max(EXPERIENCE_LIMITS.certificates).default([]),
  languages: z.array(languageSchema).max(EXPERIENCE_LIMITS.languages).default([]),
  education: z.array(educationSchema).max(EXPERIENCE_LIMITS.education).default([]),
  hobbies: z
    .array(z.string().max(EXPERIENCE_LIMITS.hobby))
    .max(EXPERIENCE_LIMITS.hobbies * 2)
    .default([])
    .transform((items) => uniqueSkills(items).slice(0, EXPERIENCE_LIMITS.hobbies)),
});
export type ProfileInput = z.input<typeof profileInputSchema>;

/** Header lines of a CV that can be hidden; name and job title always show. */
export const CV_CONTACT_LINES = ["email", "phone", "address", "website"] as const;
export type CvContactLine = (typeof CV_CONTACT_LINES)[number];

/**
 * The header of one CV, overriding the profile. An empty field means "use the profile", so
 * the CV follows later profile changes; the same rules as in the profile apply.
 */
export const cvHeaderSchema = profileInputSchema
  .pick({ name: true, headline: true, email: true, phone: true, address: true, website: true })
  .extend({
    /** Contact lines left off this CV, even when the profile has them. */
    hidden: z
      .array(z.enum(CV_CONTACT_LINES))
      .max(CV_CONTACT_LINES.length * 2)
      .default([])
      .transform((lines) => CV_CONTACT_LINES.filter((line) => lines.includes(line))),
  });
export type CvHeader = z.infer<typeof cvHeaderSchema>;

/**
 * The profile as one CV shows it: each filled header field replaces the profile's, and a
 * hidden contact line is left empty. A hidden address also hides the location, which
 * otherwise stands in for it.
 */
export function withCvHeader<T extends ProfileInputFields>(profile: T, header: CvHeader | null): T {
  if (!header) {
    return profile;
  }
  const hidden = new Set(header.hidden);
  const pick = (field: keyof ProfileInputFields & keyof CvHeader) =>
    hidden.has(field as CvContactLine) ? "" : header[field] || profile[field];
  return {
    ...profile,
    name: pick("name"),
    headline: pick("headline"),
    email: pick("email"),
    phone: pick("phone"),
    address: pick("address"),
    website: pick("website"),
    location: hidden.has("address") ? "" : profile.location,
  };
}
type ProfileInputFields = Pick<
  z.infer<typeof profileInputSchema>,
  "name" | "headline" | "email" | "phone" | "address" | "website" | "location"
>;

export const experienceProfileSchema = profileInputSchema.extend({
  /** Null until the freelancer saves the details for the first time. */
  updatedAt: z.string().datetime().nullable(),
});
export type ExperienceProfile = z.infer<typeof experienceProfileSchema>;

/** Trims, drops empty entries and keeps the first spelling of each skill (case-insensitive). */
export function uniqueSkills(skills: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of skills) {
    const skill = raw.trim().replace(/\s+/g, " ");
    const key = skill.toLowerCase();
    if (skill && !seen.has(key)) {
      seen.add(key);
      result.push(skill);
    }
  }
  return result;
}

/** Splits the comma or middle-dot separated skills a person types into one field. */
export function parseSkills(value: string): string[] {
  return uniqueSkills(value.split(/[,;·\n]/));
}

/**
 * How a skill on a reference was used. A skill without an entry is assumed to have been used
 * for the engagement, which never satisfies a formal duration requirement on its own.
 * "engagement" confirms the whole engagement; a period confirms only that period; "unknown"
 * confirms the skill was used without knowing when.
 */
export const skillUsagePeriodSchema = z.union([
  z.literal("engagement"),
  z.literal("unknown"),
  z
    .object({ start: yearMonthSchema, end: yearMonthSchema.nullable() })
    .refine((period) => period.end === null || period.end >= period.start, "end_before_start"),
]);
export type SkillUsagePeriod = z.infer<typeof skillUsagePeriodSchema>;

export const skillUsageSchema = z.object({
  skill: z.string().trim().min(1).max(EXPERIENCE_LIMITS.skill),
  period: skillUsagePeriodSchema,
});
export type SkillUsage = z.infer<typeof skillUsageSchema>;

/** Keeps one entry per listed skill (the last one wins) and drops skills no longer listed. */
export function cleanSkillUsage(
  usage: readonly SkillUsage[],
  skills: readonly string[],
): SkillUsage[] {
  const listed = new Map(skills.map((skill) => [skill.toLowerCase(), skill]));
  const bySkill = new Map<string, SkillUsage>();
  for (const entry of usage) {
    const skill = listed.get(entry.skill.trim().toLowerCase());
    if (skill) {
      bySkill.set(skill.toLowerCase(), { skill, period: entry.period });
    }
  }
  return skills
    .map((skill) => bySkill.get(skill.toLowerCase()))
    .filter((entry): entry is SkillUsage => Boolean(entry));
}

/**
 * Confirms several skills of one reference at once, by default for the whole engagement.
 * Other skills keep their usage.
 */
export function confirmUsage(
  reference: { skills: readonly string[]; skillUsage: readonly SkillUsage[] },
  skills: readonly string[],
  period: SkillUsagePeriod = "engagement",
): SkillUsage[] {
  const chosen = new Set(skills.map((skill) => skill.trim().toLowerCase()));
  const kept = reference.skillUsage.filter((entry) => !chosen.has(entry.skill.toLowerCase()));
  return cleanSkillUsage(
    [
      ...kept,
      ...reference.skills
        .filter((skill) => chosen.has(skill.toLowerCase()))
        .map((skill) => ({ skill, period })),
    ],
    reference.skills,
  );
}

/** Confirming several skills of one reference in one step. */
export const usageConfirmationSchema = z.object({
  skills: z
    .array(z.string().trim().min(1).max(EXPERIENCE_LIMITS.skill))
    .min(1)
    .max(EXPERIENCE_LIMITS.skillsPerReference),
  period: skillUsagePeriodSchema.default("engagement"),
});
export type UsageConfirmation = z.input<typeof usageConfirmationSchema>;

/**
 * What the person states about a skill across all engagements: "complete" means the
 * documented experience is all they have, "none" that they have no experience with it.
 */
export const SKILL_FACT_STATUSES = ["complete", "none"] as const;
export const skillFactSchema = z.object({
  skill: z.string().trim().min(1).max(EXPERIENCE_LIMITS.skill),
  status: z.enum(SKILL_FACT_STATUSES),
});
export type SkillFact = z.infer<typeof skillFactSchema>;

export const skillFactsInputSchema = z.object({
  facts: z
    .array(skillFactSchema)
    .max(200)
    .transform((facts) => {
      // One fact per skill, the last one wins.
      const bySkill = new Map(facts.map((fact) => [fact.skill.toLowerCase(), fact]));
      return [...bySkill.values()];
    }),
});
export type SkillFactsInput = z.input<typeof skillFactsInputSchema>;

export const referenceInputSchema = z
  .object({
    organization: required(EXPERIENCE_LIMITS.organization),
    role: required(EXPERIENCE_LIMITS.role),
    start: yearMonthSchema,
    /** Null while the engagement is ongoing. */
    end: yearMonthSchema.nullable().default(null),
    contribution: required(EXPERIENCE_LIMITS.contribution),
    skills: z
      .array(z.string().max(EXPERIENCE_LIMITS.skill))
      .max(EXPERIENCE_LIMITS.skillsPerReference * 2)
      .default([])
      .transform(uniqueSkills)
      .refine((skills) => skills.length <= EXPERIENCE_LIMITS.skillsPerReference, "too_many"),
    /** Links to the project (product, store page, repository, case study). Left out, the stored
        links are kept; given, they replace them. */
    links: referenceLinksSchema.optional(),
    /** Left out, the stored usage is kept; given, it replaces it. */
    skillUsage: z
      .array(skillUsageSchema)
      .max(EXPERIENCE_LIMITS.skillsPerReference * 2)
      .optional(),
  })
  .refine((reference) => reference.end === null || reference.end >= reference.start, {
    message: "end_before_start",
    path: ["end"],
  })
  .refine(
    (reference) =>
      (reference.skillUsage ?? []).every(
        (entry) =>
          typeof entry.period === "string" ||
          (entry.period.start >= reference.start &&
            (reference.end === null ||
              (entry.period.end !== null && entry.period.end <= reference.end))),
      ),
    { message: "usage_outside_engagement", path: ["skillUsage"] },
  )
  .transform((reference) =>
    reference.skillUsage === undefined
      ? reference
      : { ...reference, skillUsage: cleanSkillUsage(reference.skillUsage, reference.skills) },
  );
export type ReferenceInput = z.input<typeof referenceInputSchema>;

export const experienceReferenceSchema = z.object({
  id: identifier,
  organization: z.string(),
  role: z.string(),
  start: yearMonthSchema,
  end: yearMonthSchema.nullable(),
  contribution: z.string(),
  skills: z.array(z.string()),
  links: z.array(z.string()).default([]),
  skillUsage: z.array(skillUsageSchema).default([]),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type ExperienceReference = z.infer<typeof experienceReferenceSchema>;

export const profileImageSchema = z.object({
  id: identifier,
  /** "data:image/jpeg;base64,…", ready for an <img> and for the PDF. */
  dataUrl: z.string().startsWith("data:image/jpeg;base64,"),
  createdAt: z.string().datetime(),
});
export type ProfileImage = z.infer<typeof profileImageSchema>;

export const profileImageUploadSchema = z.object({
  data: z
    .string()
    .regex(/^[A-Za-z0-9+/]+={0,2}$/, "invalid_image")
    .max(Math.ceil((EXPERIENCE_LIMITS.imageBytes * 4) / 3) + 4, "too_large"),
});
export type ProfileImageUpload = z.infer<typeof profileImageUploadSchema>;

export const experienceSchema = z.object({
  profile: experienceProfileSchema,
  references: z.array(experienceReferenceSchema),
  images: z.array(profileImageSchema),
  skillFacts: z.array(skillFactSchema).default([]),
});
export type Experience = z.infer<typeof experienceSchema>;

/** Most recent first: ongoing engagements, then by end month, then by start month. */
export function sortReferences<T extends Pick<ExperienceReference, "start" | "end">>(
  references: readonly T[],
): T[] {
  return [...references].sort((a, b) => {
    const endA = a.end ?? "9999-99";
    const endB = b.end ?? "9999-99";
    if (endA !== endB) {
      return endA < endB ? 1 : -1;
    }
    return a.start < b.start ? 1 : a.start > b.start ? -1 : 0;
  });
}

/** The short label shown next to a reference, E01, E02, … in display order. */
export function referenceLabel(index: number): string {
  return `E${String(index + 1).padStart(2, "0")}`;
}

/** "2023–2025", "03/2023–today" style period; whole years when both ends are January–December. */
export function formatPeriod(
  start: YearMonth,
  end: YearMonth | null,
  locale: string,
  ongoing: string,
): string {
  const month = (value: YearMonth) =>
    new Intl.DateTimeFormat(locale, { month: "2-digit", year: "numeric", timeZone: "UTC" }).format(
      new Date(`${value}-01T00:00:00Z`),
    );
  const startYear = start.slice(0, 4);
  const startMonth = start.slice(5);
  if (end === null) {
    return `${month(start)}–${ongoing}`;
  }
  const endYear = end.slice(0, 4);
  const endMonth = end.slice(5);
  if (startMonth === "01" && endMonth === "12") {
    return startYear === endYear ? startYear : `${startYear}–${endYear}`;
  }
  return start === end ? month(start) : `${month(start)}–${month(end)}`;
}
