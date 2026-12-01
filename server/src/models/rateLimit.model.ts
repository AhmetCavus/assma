import { createCollection, Provider } from "yappio";

/** One fixed-window attempt counter (see platform/rateLimit.ts); expires with its window. */
export type RateLimitRecord = {
  key: string;
  count: number;
  resetAt: Date;
};

export default createCollection<RateLimitRecord>("AssmaRateLimit").withSchema({
  key: { ...Provider.String, required: true },
  count: { ...Provider.Number, default: 0 },
  resetAt: { ...Provider.Date, required: true },
});
