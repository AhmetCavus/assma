import type { RequestHandler, Response } from "express";
import { accountOf as verifiedAccountOf, requireAccessToken } from "yappio";
import { roleSchema, type Role } from "@assma/shared";

/** The signed-in person, from the access token yappio-auth issued. */
export type Account = { id: string; role: Role; name: string; email: string };

/** Signed-in people only; `adminOnly` admits admin and root. */
export function requireAccount(adminOnly = false): RequestHandler {
  return requireAccessToken(adminOnly ? { roles: ["admin", "root"] } : {});
}

/** The account of a request behind `requireAccount()`. `id` is the person's `sub`. */
export function accountOf(response: Response): Account {
  const account = verifiedAccountOf(response);
  return {
    id: account.sub,
    role: roleSchema.parse(account.role),
    name: (account.name ?? "").slice(0, 60),
    email: account.email ?? "",
  };
}
