import { JOB_KINDS, type JobKind, type JobSummary } from "@assma/shared";
import type { Account } from "../platform/account.js";
import { modelJobs } from "../platform/modelJobs.js";
import * as projects from "../projects/project.repository.js";

const listed = (kind: string): kind is JobKind => (JOB_KINDS as readonly string[]).includes(kind);

/**
 * The person's background model work: what is running (for badges on the pages) and what
 * finished while they were elsewhere (for the assistant to report). Assistant answers are
 * shown in the dock while they arrive, so they are left out.
 */
export async function listJobs(account: Account): Promise<JobSummary[]> {
  const jobs = (await modelJobs.list(account.id)).filter(
    (job) => listed(job.kind) && job.kind !== "assistant",
  );
  const subjects = new Set(jobs.map((job) => job.subject).filter(Boolean));
  const titles = new Map<string, string>();
  if (subjects.size > 0) {
    for (const project of await projects.listProjects(account.id)) {
      if (subjects.has(project.id)) {
        titles.set(project.id, project.title);
      }
    }
  }
  return jobs.map((job) => ({
    id: job.id,
    kind: job.kind as JobKind,
    subject: job.subject,
    title: (job.subject && titles.get(job.subject)) || "",
    state: job.state,
    position: job.position,
    found: job.progress.found,
    startedAt: job.startedAt,
    finishedAt: job.finishedAt,
    error: job.error,
    notify: job.notify,
    seen: job.seen,
  }));
}

export const markSeen = (account: Account, id: string) => modelJobs.markSeen(account.id, id);

export const cancelJob = (account: Account, id: string) => modelJobs.cancel(account.id, null, id);
