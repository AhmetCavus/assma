import { Router } from "express";
import { identifier } from "@assma/shared";
import { accountOf } from "../platform/account.js";
import { endpoint } from "../platform/endpoint.js";
import * as service from "./jobs.service.js";

/** The signed-in person's background model jobs, across every kind. */
export const jobRoutes = Router();

jobRoutes.get(
  "/",
  endpoint((_request, response) => service.listJobs(accountOf(response))),
);
jobRoutes.post(
  "/:id/seen",
  endpoint((request, response) =>
    service.markSeen(accountOf(response), identifier.parse(request.params.id)),
  ),
);
jobRoutes.delete(
  "/:id",
  endpoint((request, response) =>
    service.cancelJob(accountOf(response), identifier.parse(request.params.id)),
  ),
);
