import { z } from "zod";

/** Contracts for the signed-in account and the admin overview; signing in is yappio-auth's. */

export const identifier = z.string().regex(/^[a-f0-9]{24}$/i, "invalid_id");

export const ROLES = ["user", "admin", "root"] as const;
export const roleSchema = z.enum(ROLES);
export type Role = z.infer<typeof roleSchema>;

/** Administrators and root may open the admin panel; users may not. */
export function isAdministrator(role: unknown): boolean {
  return role === "admin" || role === "root";
}

export const accountSchema = z.object({
  // The person's `sub` at yappio-auth: an imported profile id or a UUID, never parsed.
  id: z.string().min(1).max(64),
  name: z.string(),
  email: z.string(),
  role: roleSchema,
});
export type AccountInfo = z.infer<typeof accountSchema>;

export const adminOverviewSchema = z.object({
  /** People with records in assma; accounts themselves live in yappio-auth. */
  users: z.number().int().min(0),
  /** People whose first record is from the last seven days. */
  newUsersThisWeek: z.number().int().min(0),
  system: z.object({
    version: z.string(),
    database: z.string(),
  }),
});
export type AdminOverview = z.infer<typeof adminOverviewSchema>;
