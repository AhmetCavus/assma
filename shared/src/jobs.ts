import { z } from "zod";

/** Model tasks that run in the background; the assistant reports the finished ones. */
export const JOB_KINDS = ["cv", "listing", "fit", "translation", "assistant"] as const;
export type JobKind = (typeof JOB_KINDS)[number];

/** One background job as the browser sees it, without its input or result. */
export const jobSummarySchema = z.object({
  id: z.string(),
  kind: z.enum(JOB_KINDS),
  /** The project a listing or fit job is about, the language of a translation; null otherwise. */
  subject: z.string().nullable(),
  /** A readable name of the subject (the project title), when there is one. */
  title: z.string(),
  state: z.enum(["queued", "reading", "done", "failed"]),
  position: z.number().int().min(0),
  /** References recognised so far, for a CV import. */
  found: z.number().int().min(0),
  startedAt: z.string().datetime(),
  finishedAt: z.string().datetime().nullable(),
  error: z.string().nullable(),
  /** Whether the person is told when it finishes, and whether they have seen that. */
  notify: z.boolean(),
  seen: z.boolean(),
});
export type JobSummary = z.infer<typeof jobSummarySchema>;

export const isRunning = (job: Pick<JobSummary, "state">) =>
  job.state === "queued" || job.state === "reading";
