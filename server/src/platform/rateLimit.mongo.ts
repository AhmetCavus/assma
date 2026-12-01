import RateLimit from "../models/rateLimit.model.js";
import type { LimitStore } from "./rateLimit.js";

function duplicate(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}

/** Attempt counters in shared-mongo, so every API process counts into the same window. */
export class MongoLimitStore implements LimitStore {
  private indexes: Promise<unknown> | null = null;

  private get collection() {
    return RateLimit.model.collection;
  }

  private ready(): Promise<unknown> {
    this.indexes ??= Promise.all([
      this.collection.createIndex({ key: 1 }, { name: "key", unique: true }),
      this.collection.createIndex({ resetAt: 1 }, { name: "expiry", expireAfterSeconds: 0 }),
    ]).catch((error: unknown) => {
      this.indexes = null;
      throw error;
    });
    return this.indexes;
  }

  async hit(key: string, windowMs: number, now: number): Promise<number> {
    await this.ready();
    const at = new Date(now);
    // One atomic step: count on in a live window, or open a new one.
    const live = { $gt: ["$resetAt", at] };
    const update = [
      {
        $set: {
          count: { $cond: [live, { $add: ["$count", 1] }, 1] },
          resetAt: { $cond: [live, "$resetAt", new Date(now + windowMs)] },
        },
      },
    ];
    for (let attempt = 0; ; attempt += 1) {
      try {
        const record = await this.collection.findOneAndUpdate({ key }, update, {
          upsert: true,
          returnDocument: "after",
        });
        return Number(record?.count ?? 1);
      } catch (error) {
        // Two processes created the same counter at once; the second one counts on.
        if (!duplicate(error) || attempt > 0) {
          throw error;
        }
      }
    }
  }

  async clear(key: string): Promise<void> {
    await this.collection.deleteOne({ key });
  }
}
