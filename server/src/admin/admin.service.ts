import type { AdminOverview } from "@assma/shared";
import { DATABASE_NAME } from "../config.js";
import { OWNED_COLLECTIONS } from "../models/owned.js";
import { APP_VERSION } from "../platform/version.js";

const WEEK = 7 * 24 * 60 * 60 * 1000;

type FirstRecord = { _id: string; first: { getTimestamp(): Date } };

/**
 * Totals only; the admin panel never sees content. Accounts live in yappio-auth, so assma
 * counts the people who have records here, and as new those whose first record is from the
 * last seven days.
 */
export async function overview(now = new Date()): Promise<AdminOverview> {
  const firstRecords = await Promise.all(
    OWNED_COLLECTIONS.map(({ model }) =>
      model.aggregate<FirstRecord>([{ $group: { _id: "$ownerId", first: { $min: "$_id" } } }]),
    ),
  );
  const firstSeen = new Map<string, number>();
  for (const { _id: owner, first } of firstRecords.flat()) {
    const at = first.getTimestamp().getTime();
    firstSeen.set(owner, Math.min(at, firstSeen.get(owner) ?? at));
  }
  const weekAgo = now.getTime() - WEEK;
  return {
    users: firstSeen.size,
    newUsersThisWeek: [...firstSeen.values()].filter((at) => at >= weekAgo).length,
    system: { version: APP_VERSION, database: DATABASE_NAME },
  };
}
