import { randomBytes } from "node:crypto";
import { hostname } from "node:os";
import { notFound } from "./errors.js";
import { ModelError } from "./inference/provider.js";
import type { JobProgress, JobState, JobStore, StoredJob } from "./jobStore.js";
import { MongoJobStore } from "./jobStore.mongo.js";

export type { JobProgress, JobState } from "./jobStore.js";

/** One model task. Reports progress as it goes and stops when `signal` aborts. */
export type ModelTask<T> = (
  signal: AbortSignal,
  progress: (update: JobProgress) => void,
) => Promise<T>;

/** What a kind of job does with its stored input, and how its result is kept. */
export type JobKind<I, T> = {
  run: (
    input: I,
    ownerId: string,
    signal: AbortSignal,
    progress: (update: JobProgress) => void,
  ) => Promise<T>;
  /** Tell the person in the assistant when it finishes (they may have left the page). */
  notify: boolean;
  /** Keep the input after a successful run, for a review that shows it next to the result. */
  keepInput: boolean;
  /** How long a finished job stays readable. */
  keepFor: number;
};

export type JobView<T, I = unknown> = {
  id: string;
  kind: string;
  subject: string | null;
  state: JobState;
  /** Jobs ahead of this one while queued. */
  position: number;
  progress: JobProgress;
  startedAt: string;
  finishedAt: string | null;
  result: T | null;
  input: I | null;
  error: string | null;
  notify: boolean;
  seen: boolean;
};

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

type Limits = {
  /** Safety net; tasks limit their own steps. */
  timeoutMs: number;
  /** A running job whose process stops renewing its lease is taken over after this. */
  leaseMs: number;
  heartbeatMs: number;
  /** Progress (and streamed text) is written at most this often; 0 writes every update. */
  flushMs: number;
  /** Model tasks that may run at once, across all processes. */
  slots: number;
  /** A job interrupted this often (its process died each time) fails instead of retrying. */
  maxAttempts: number;
  /** An unfinished job is forgotten after this, whatever happened to it. */
  unfinishedFor: number;
  /** A job that failed after its process stopped stays readable this long. */
  failedFor: number;
};

const DEFAULT_LIMITS: Limits = {
  timeoutMs: 60 * MINUTE,
  leaseMs: 45_000,
  heartbeatMs: 10_000,
  flushMs: 400,
  slots: 1,
  maxAttempts: 2,
  unfinishedFor: DAY,
  failedFor: 7 * DAY,
};

/**
 * The queue for everything the model does, kept in the job store so any number of API
 * processes share it. Every process is also a worker: it claims a free model slot and runs
 * the oldest queued job. The person does not need to wait on the page; a job finishes and
 * keeps its result whether anyone polls or not.
 */
export class ModelJobs {
  private readonly kinds = new Map<string, JobKind<never, unknown>>();
  private readonly running = new Map<
    number,
    { id: string; controller: AbortController; done: Promise<void> }
  >();
  private ticking: Promise<void> | null = null;
  private timer: NodeJS.Timeout | null = null;
  private readonly limits: Limits;
  readonly worker = `${hostname()}:${process.pid}:${randomBytes(4).toString("hex")}`;

  constructor(
    private readonly store: JobStore,
    limits: Partial<Limits> = {},
    private readonly now = () => Date.now(),
  ) {
    this.limits = { ...DEFAULT_LIMITS, ...limits };
  }

  /** Each service names its kinds at load time; every process loads them all. */
  define<I, T>(kind: string, spec: JobKind<I, T>): void {
    this.kinds.set(kind, spec as unknown as JobKind<never, unknown>);
  }

  /** Queues a task; an earlier unfinished job of the same person, kind and subject is cancelled. */
  async start<T, I>(
    ownerId: string,
    kind: string,
    input: I,
    subject: string | null = null,
  ): Promise<JobView<T, I>> {
    const spec = this.kinds.get(kind);
    if (!spec) {
      throw new Error(`Unknown model job kind ${kind}`);
    }
    await this.store.removeUnfinished(ownerId, kind, subject);
    this.abortMissing();
    const now = this.now();
    const job = await this.store.insert({
      ownerId,
      kind,
      subject,
      state: "queued",
      input,
      progress: { found: 0, part: 0, parts: 1 },
      result: null,
      error: null,
      createdAt: new Date(now),
      startedAt: null,
      finishedAt: null,
      worker: null,
      slot: null,
      leaseUntil: null,
      attempts: 0,
      notify: spec.notify,
      seen: false,
      expiresAt: new Date(now + this.limits.unfinishedFor),
    });
    await this.tick();
    return this.view<T, I>((await this.store.get(job.id)) ?? job);
  }

  /** Another person's job, or one of another kind or subject, behaves like an unknown one. */
  async get<T, I = unknown>(
    ownerId: string,
    kind: string,
    id: string,
    subject?: string | null,
  ): Promise<JobView<T, I>> {
    return this.view<T, I>(await this.owned(ownerId, kind, id, subject));
  }

  /** `kind` null cancels a job of any kind (the generic jobs endpoint). */
  async cancel(ownerId: string, kind: string | null, id: string, subject?: string | null) {
    await this.owned(ownerId, kind, id, subject);
    await this.store.remove(id);
    this.abortMissing();
    return { id };
  }

  /** The person's jobs, without inputs and results; for notifications and running badges. */
  async list(ownerId: string): Promise<JobView<never, never>[]> {
    const now = this.now();
    const jobs = (await this.store.list(ownerId)).filter((job) => job.expiresAt.getTime() > now);
    return Promise.all(
      jobs.map((job) => this.view<never, never>({ ...job, input: null, result: null })),
    );
  }

  async markSeen(ownerId: string, id: string): Promise<{ id: string }> {
    if (!(await this.store.markSeen(ownerId, id))) {
      throw notFound();
    }
    return { id };
  }

  /** Forgets a finished job once its result was used (for example a reviewed CV import). */
  async consume(ownerId: string, kind: string, id: string): Promise<void> {
    const job = await this.store.get(id);
    if (job && job.ownerId === ownerId && job.kind === kind) {
      await this.store.remove(id);
    }
  }

  /** Recovers jobs of stopped processes and starts queued ones on free slots. */
  tick(): Promise<void> {
    this.ticking ??= this.step().finally(() => {
      this.ticking = null;
    });
    return this.ticking;
  }

  startWorker(intervalMs = 1500): void {
    this.timer ??= setInterval(() => {
      void this.tick().catch((error: unknown) =>
        console.warn(`assma model queue: ${error instanceof Error ? error.message : error}`),
      );
    }, intervalMs);
    this.timer.unref();
  }

  /** Waits for the jobs this process is running now, and the claim that follows them. */
  async idle(): Promise<void> {
    await Promise.all([...this.running.values()].map((entry) => entry.done));
    await this.ticking;
  }

  private async step(): Promise<void> {
    const now = this.now();
    await this.store.recover(
      new Date(now),
      this.limits.maxAttempts,
      new Date(now + this.limits.failedFor),
    );
    await this.store.purge(new Date(now));
    for (let slot = 0; slot < this.limits.slots; slot += 1) {
      if (this.running.has(slot)) {
        continue;
      }
      const job = await this.store.claim(
        this.worker,
        slot,
        new Date(this.now() + this.limits.leaseMs),
        new Date(this.now()),
      );
      if (!job) {
        continue;
      }
      const controller = new AbortController();
      const entry = { id: job.id, controller, done: Promise.resolve() };
      this.running.set(slot, entry);
      entry.done = this.run(job, controller).finally(() => {
        this.running.delete(slot);
        void this.tick();
      });
    }
  }

  /** Aborts local runs whose job was cancelled; other processes notice on their next beat. */
  private abortMissing(): void {
    for (const entry of this.running.values()) {
      void this.store.get(entry.id).then((job) => {
        if (!job || job.worker !== this.worker) {
          entry.controller.abort("cancelled");
        }
      });
    }
  }

  private async owned(
    ownerId: string,
    kind: string | null,
    id: string,
    subject?: string | null,
  ): Promise<StoredJob> {
    const job = await this.store.get(id);
    if (
      !job ||
      job.ownerId !== ownerId ||
      (kind !== null && job.kind !== kind) ||
      (subject !== undefined && job.subject !== subject) ||
      job.expiresAt.getTime() <= this.now()
    ) {
      throw notFound();
    }
    return job;
  }

  private async view<T, I>(job: StoredJob): Promise<JobView<T, I>> {
    return {
      id: job.id,
      kind: job.kind,
      subject: job.subject,
      state: job.state,
      position: job.state === "queued" ? await this.store.ahead(job) : 0,
      progress: { ...job.progress },
      startedAt: job.createdAt.toISOString(),
      finishedAt: job.finishedAt?.toISOString() ?? null,
      result: job.result as T | null,
      input: job.input as I | null,
      error: job.error,
      notify: job.notify,
      seen: job.seen,
    };
  }

  private async run(job: StoredJob, controller: AbortController): Promise<void> {
    const spec = this.kinds.get(job.kind);
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(this.limits.timeoutMs)]);
    let latest: JobProgress | null = null;
    let lastBeat = this.now();
    let beating: Promise<void> | null = null;
    const beat = (force: boolean) => {
      if (beating || (!force && !latest && this.now() - lastBeat < this.limits.heartbeatMs)) {
        return beating ?? Promise.resolve();
      }
      const progress = latest;
      latest = null;
      lastBeat = this.now();
      beating = this.store
        .heartbeat(job.id, this.worker, new Date(this.now() + this.limits.leaseMs), progress)
        .then((mine) => {
          if (!mine) {
            controller.abort("cancelled");
          }
        })
        .catch(() => {
          // A missed beat is retried; the lease covers several.
        })
        .finally(() => {
          beating = null;
        });
      return beating;
    };
    const timer = setInterval(() => void beat(false), Math.max(this.limits.flushMs, 50));
    timer.unref();

    let state: JobState = "done";
    let result: unknown = null;
    let error: string | null = null;
    try {
      if (!spec) {
        throw new Error("unreadable");
      }
      result = await spec.run(job.input as never, job.ownerId, signal, (update) => {
        latest = update;
        if (this.limits.flushMs === 0) {
          void beat(true);
        }
      });
    } catch (failure) {
      if (failure instanceof ModelError && !controller.signal.aborted) {
        // The operator's view: what failed and what to check, never the request's content.
        console.warn(`assma model task ${job.kind} failed: ${failure.describe()}`);
      }
      state = "failed";
      result = null;
      error = controller.signal.aborted
        ? "cancelled"
        : signal.aborted || (failure instanceof Error && failure.name === "TimeoutError")
          ? "timeout"
          : failure instanceof Error && failure.message.startsWith("model_unavailable")
            ? "model_unavailable"
            : "unreadable";
    } finally {
      clearInterval(timer);
      await beating;
      // The last update may still wait for its flush; notices read the stored progress.
      if (latest && !controller.signal.aborted) {
        await beat(true);
      }
    }
    if (controller.signal.aborted) {
      // Cancelled or replaced: the job is already gone from the store.
      return;
    }
    const finishedAt = this.now();
    await this.store
      .finish(job.id, this.worker, {
        state,
        result,
        error,
        finishedAt: new Date(finishedAt),
        expiresAt: new Date(finishedAt + (spec?.keepFor ?? this.limits.failedFor)),
        releaseInput: !(spec?.keepInput && state === "done"),
      })
      .catch((failure: unknown) =>
        console.warn(
          `assma model queue: could not store a finished job: ${failure instanceof Error ? failure.message : failure}`,
        ),
      );
  }
}

/** The process-wide queue in shared-mongo; index.ts starts its worker. */
export const modelJobs = new ModelJobs(new MongoJobStore());
