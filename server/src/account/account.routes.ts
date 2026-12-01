import { Router } from "express";
import type { AccountInfo } from "@assma/shared";
import { accountOf } from "../platform/account.js";
import { endpoint } from "../platform/endpoint.js";

/** The signed-in person's own account; the sites read the role from here. */
export const accountRoutes = Router();

accountRoutes.get(
  "/",
  endpoint(async (_request, response): Promise<AccountInfo> => {
    const { id, name, email, role } = accountOf(response);
    return { id, name, email, role };
  }),
);
