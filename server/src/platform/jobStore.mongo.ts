import ModelJob, { type ModelJobRecord } from "../models/modelJob.model.js";
import type { FinishPatch, JobProgress, JobStore, NewJob, StoredJob } from "./jobStore.js";

type Stored = ModelJobRecord & { _id: { toString(): string } };

const UNFINISHED = { $in: ["queued", "reading"] };

function toJob(record: Stored): StoredJob {
  const { _id, ...rest } = record;
  return {
    ...rest,
    id: String(_id),
    subject: rest.subject ?? null,
    state: rest.state as StoredJob["state"],
    progress: (rest.progress as JobProgress | null) ?? { found: 0, part: 0, parts: 1 },
    error: rest.error ?? null,
    attempts: rest.attempts ?? 0,
  };
}

function duplicate(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}

/**
 * The jobs of every API process in shared-mongo. One job per model slot runs at a time:
 * a unique index on `slot` over running jobs makes a second claim of the same slot fail,
 * whichever process tries it.
 */
export class MongoJobStore implements JobStore {
  private indexes: Promise<unknown> | null = null;

  private get model() {
    return ModelJob.model;
  }

  private ready(): Promise<unknown> {
    this.indexes ??= Promise.all([
      this.model.collection.createIndex(
        { slot: 1 },
        { name: "one_job_per_slot", unique: true, partialFilterExpression: { state: "reading" } },
      ),
      this.model.collection.createIndex(
        { expiresAt: 1 },
        { name: "expiry", expireAfterSeconds: 0 },
      ),
      this.model.collection.createIndex({ state: 1, createdAt: 1 }, { name: "queue" }),
    ]).catch((error: unknown) => {
      this.indexes = null;
      throw error;
    });
    return this.indexes;
  }

  async insert(job: NewJob): Promise<StoredJob> {
    await this.ready();
    const created = await this.model.create(job);
    return toJob(created.toObject() as Stored);
  }

  async get(id: string): Promise<StoredJob | null> {
    const record = await this.model.findById(id).lean<Stored | null>();
    return record ? toJob(record) : null;
  }

  async list(ownerId: string): Promise<StoredJob[]> {
    const records = await this.model
      .find({ ownerId }, { input: 0, result: 0 })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean<Stored[]>();
    return records.map(toJob);
  }

  async removeUnfinished(ownerId: string, kind: string, subject: string | null) {
    await this.model.deleteMany({ ownerId, kind, subject, state: UNFINISHED });
  }

  async remove(id: string): Promise<boolean> {
    return (await this.model.deleteOne({ _id: id })).deletedCount > 0;
  }

  async ahead(job: StoredJob): Promise<number> {
    return this.model.countDocuments({
      $or: [{ state: "reading" }, { state: "queued", createdAt: { $lt: job.createdAt } }],
    });
  }

  async claim(worker: string, slot: number, leaseUntil: Date, now: Date) {
    await this.ready();
    try {
      const record = await this.model
        .findOneAndUpdate(
          { state: "queued" },
          {
            $set: { state: "reading", worker, slot, leaseUntil, startedAt: now },
            $inc: { attempts: 1 },
          },
          { sort: { createdAt: 1, _id: 1 }, new: true },
        )
        .lean<Stored | null>();
      return record ? toJob(record) : null;
    } catch (error) {
      if (duplicate(error)) {
        return null;
      }
      throw error;
    }
  }

  async heartbeat(id: string, worker: string, leaseUntil: Date, progress: JobProgress | null) {
    const result = await this.model.updateOne(
      { _id: id, worker, state: "reading" },
      { $set: progress ? { leaseUntil, progress } : { leaseUntil } },
    );
    return result.matchedCount > 0;
  }

  async finish(id: string, worker: string, patch: FinishPatch) {
    const { releaseInput, ...rest } = patch;
    const result = await this.model.updateOne(
      { _id: id, worker, state: "reading" },
      {
        $set: {
          ...rest,
          worker: null,
          slot: null,
          leaseUntil: null,
          ...(releaseInput ? { input: null } : {}),
        },
      },
    );
    return result.matchedCount > 0;
  }

  async recover(now: Date, maxAttempts: number, expiresAt: Date) {
    const expired = { state: "reading", leaseUntil: { $lt: now } };
    const released = { worker: null, slot: null, leaseUntil: null };
    await this.model.updateMany(
      { ...expired, attempts: { $gte: maxAttempts } },
      {
        $set: {
          ...released,
          state: "failed",
          error: "interrupted",
          input: null,
          finishedAt: now,
          expiresAt,
        },
      },
    );
    await this.model.updateMany(
      { ...expired, attempts: { $lt: maxAttempts } },
      { $set: { ...released, state: "queued" } },
    );
  }

  async markSeen(ownerId: string, id: string): Promise<boolean> {
    const result = await this.model.updateOne({ _id: id, ownerId }, { $set: { seen: true } });
    return result.matchedCount > 0;
  }

  async purge(now: Date): Promise<void> {
    // The TTL index removes expired jobs within a minute; this keeps reads exact meanwhile.
    await this.model.deleteMany({ expiresAt: { $lte: now } });
  }
}
