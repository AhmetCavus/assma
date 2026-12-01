import { randomBytes } from "node:crypto";

export type JobProgress = {
  found: number;
  part: number;
  parts: number;
  /** Text the task has produced so far, for tasks that show it while they work. */
  text?: string;
};

/** "reading" is a running job; the name is the one the browser already knows. */
export type JobState = "queued" | "reading" | "done" | "failed";

/** One model task as it is stored, so every API process sees the same queue. */
export type StoredJob = {
  id: string;
  ownerId: string;
  kind: string;
  /** What the job is about, for example a project id; null when it is about the account. */
  subject: string | null;
  state: JobState;
  /** What the task reads. Released when it finishes unless the result needs it for review. */
  input: unknown;
  progress: JobProgress;
  result: unknown;
  error: string | null;
  createdAt: Date;
  startedAt: Date | null;
  finishedAt: Date | null;
  /** The process running it and the model slot it holds. */
  worker: string | null;
  slot: number | null;
  /** A running job whose lease runs out belonged to a process that stopped. */
  leaseUntil: Date | null;
  attempts: number;
  /** Whether the person is told in the assistant when it finishes. */
  notify: boolean;
  seen: boolean;
  /** The store forgets the job after this moment. */
  expiresAt: Date;
};

export type NewJob = Omit<StoredJob, "id">;

export type FinishPatch = Pick<
  StoredJob,
  "state" | "result" | "error" | "finishedAt" | "expiresAt"
> & {
  releaseInput: boolean;
};

/**
 * Where jobs live. Every operation that more than one process can race on is a single
 * atomic step in the store: claiming a slot, renewing a lease, finishing.
 */
export interface JobStore {
  insert(job: NewJob): Promise<StoredJob>;
  get(id: string): Promise<StoredJob | null>;
  list(ownerId: string): Promise<StoredJob[]>;
  /** Deletes the person's unfinished jobs of this kind and subject (a new one replaces them). */
  removeUnfinished(ownerId: string, kind: string, subject: string | null): Promise<void>;
  remove(id: string): Promise<boolean>;
  /** Queued jobs created before this one, plus the running ones. */
  ahead(job: StoredJob): Promise<number>;
  /** Takes the oldest queued job into `slot`; null when nothing waits or the slot is taken. */
  claim(worker: string, slot: number, leaseUntil: Date, now: Date): Promise<StoredJob | null>;
  /** Renews the lease (and stores progress); false once the job is no longer this worker's. */
  heartbeat(
    id: string,
    worker: string,
    leaseUntil: Date,
    progress: JobProgress | null,
  ): Promise<boolean>;
  finish(id: string, worker: string, patch: FinishPatch): Promise<boolean>;
  /** Running jobs whose lease ran out go back to the queue, or fail after `maxAttempts`. */
  recover(now: Date, maxAttempts: number, expiresAt: Date): Promise<void>;
  markSeen(ownerId: string, id: string): Promise<boolean>;
  /** Drops expired jobs; MongoDB also does this on its own through a TTL index. */
  purge(now: Date): Promise<void>;
}

/** The store for tests and single-process development without a database. */
export class MemoryJobStore implements JobStore {
  private readonly jobs = new Map<string, StoredJob>();

  async insert(job: NewJob): Promise<StoredJob> {
    const stored = { ...job, id: randomBytes(12).toString("hex") };
    this.jobs.set(stored.id, stored);
    return { ...stored };
  }

  async get(id: string): Promise<StoredJob | null> {
    const job = this.jobs.get(id);
    return job ? { ...job } : null;
  }

  async list(ownerId: string): Promise<StoredJob[]> {
    return [...this.jobs.values()]
      .filter((job) => job.ownerId === ownerId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((job) => ({ ...job }));
  }

  async removeUnfinished(ownerId: string, kind: string, subject: string | null): Promise<void> {
    for (const job of [...this.jobs.values()]) {
      if (
        job.ownerId === ownerId &&
        job.kind === kind &&
        job.subject === subject &&
        (job.state === "queued" || job.state === "reading")
      ) {
        this.jobs.delete(job.id);
      }
    }
  }

  async remove(id: string): Promise<boolean> {
    return this.jobs.delete(id);
  }

  async ahead(job: StoredJob): Promise<number> {
    let count = 0;
    for (const other of this.jobs.values()) {
      if (
        other.state === "reading" ||
        (other.state === "queued" && other.createdAt.getTime() < job.createdAt.getTime())
      ) {
        count += 1;
      }
    }
    return count;
  }

  async claim(worker: string, slot: number, leaseUntil: Date, now: Date) {
    const all = [...this.jobs.values()];
    if (all.some((job) => job.state === "reading" && job.slot === slot)) {
      return null;
    }
    const next = all
      .filter((job) => job.state === "queued")
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())[0];
    if (!next) {
      return null;
    }
    Object.assign(next, {
      state: "reading",
      worker,
      slot,
      leaseUntil,
      startedAt: now,
      attempts: next.attempts + 1,
    });
    return { ...next };
  }

  async heartbeat(id: string, worker: string, leaseUntil: Date, progress: JobProgress | null) {
    const job = this.jobs.get(id);
    if (!job || job.state !== "reading" || job.worker !== worker) {
      return false;
    }
    job.leaseUntil = leaseUntil;
    if (progress) {
      job.progress = progress;
    }
    return true;
  }

  async finish(id: string, worker: string, patch: FinishPatch) {
    const job = this.jobs.get(id);
    if (!job || job.state !== "reading" || job.worker !== worker) {
      return false;
    }
    const { releaseInput, ...rest } = patch;
    Object.assign(job, rest, { worker: null, slot: null, leaseUntil: null });
    if (releaseInput) {
      job.input = null;
    }
    return true;
  }

  async recover(now: Date, maxAttempts: number, expiresAt: Date) {
    for (const job of this.jobs.values()) {
      if (job.state === "reading" && job.leaseUntil && job.leaseUntil < now) {
        Object.assign(
          job,
          { worker: null, slot: null, leaseUntil: null },
          job.attempts >= maxAttempts
            ? { state: "failed", error: "interrupted", input: null, finishedAt: now, expiresAt }
            : { state: "queued" },
        );
      }
    }
  }

  async markSeen(ownerId: string, id: string) {
    const job = this.jobs.get(id);
    if (!job || job.ownerId !== ownerId) {
      return false;
    }
    job.seen = true;
    return true;
  }

  async purge(now: Date) {
    for (const job of [...this.jobs.values()]) {
      if (job.expiresAt <= now) {
        this.jobs.delete(job.id);
      }
    }
  }
}
