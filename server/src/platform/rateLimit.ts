import { createHash } from "node:crypto";
import type { Request } from "express";
import { AssmaError } from "./errors.js";

type Bucket = { count: number; resetAt: number };

/** Where attempts are counted; shared between API processes in production. */
export interface LimitStore {
  /** Counts one attempt for `key` and returns the attempts in the current window. */
  hit(key: string, windowMs: number, now: number): Promise<number>;
  clear(key: string): Promise<void>;
}

/** Counts in this process only: for tests and development without a database. */
export class MemoryLimitStore implements LimitStore {
  private readonly buckets = new Map<string, Bucket>();

  async hit(key: string, windowMs: number, now: number): Promise<number> {
    if (this.buckets.size > 20_000) {
      for (const [stored, bucket] of this.buckets) {
        if (bucket.resetAt <= now) {
          this.buckets.delete(stored);
        }
      }
    }
    const bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + windowMs });
      return 1;
    }
    bucket.count += 1;
    return bucket.count;
  }

  async clear(key: string): Promise<void> {
    this.buckets.delete(key);
  }
}

let defaultStore: LimitStore = new MemoryLimitStore();

/** index.ts switches every limiter to the shared store before the server starts. */
export function useLimitStore(store: LimitStore): void {
  defaultStore = store;
}

/**
 * Fixed-window attempt counter, to slow down password, code and reset-token guessing and
 * to cap model work per person. The window is counted in the shared store, so several API
 * processes together allow no more than one would.
 */
export class RateLimiter {
  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    /** Separates this limiter's keys from other limiters' in the shared store. */
    private readonly name: string,
    private readonly store?: LimitStore,
  ) {}

  private get counter(): LimitStore {
    return this.store ?? defaultStore;
  }

  /** Addresses and email addresses are never stored as they are, only as a hash. */
  private keyOf(key: string): string {
    return `${this.name}:${createHash("sha256").update(key).digest("base64url").slice(0, 32)}`;
  }

  /** Counts one attempt and reports whether it is still within the limit. */
  async allow(key: string, now = Date.now()): Promise<boolean> {
    return (await this.counter.hit(this.keyOf(key), this.windowMs, now)) <= this.limit;
  }

  async attempt(key: string): Promise<void> {
    if (!(await this.allow(key))) {
      throw new AssmaError(429, "too_many_attempts");
    }
  }

  async clear(key: string): Promise<void> {
    await this.counter.clear(this.keyOf(key));
  }
}

/** The caller's address as reported by Cloudflare or the proxy in front of the API. */
export function clientAddress(request: Request): string {
  const forwarded = request.headers["cf-connecting-ip"] ?? request.headers["x-forwarded-for"];
  const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(",")[0]?.trim();
  return first || request.socket.remoteAddress || "unknown";
}
