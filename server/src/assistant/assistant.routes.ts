import { Router } from "express";
import { identifier } from "@assma/shared";
import { accountOf } from "../platform/account.js";
import { endpoint } from "../platform/endpoint.js";
import * as service from "./assistant.service.js";

const jobId = identifier;

/** The assma assistant: one question at a time per person, answered on the model queue. */
export const assistantRoutes = Router();

assistantRoutes.post(
  "/",
  endpoint((request, response) => service.ask(accountOf(response), request.body)),
);
assistantRoutes.get(
  "/:id",
  endpoint((request, response) => service.job(accountOf(response), jobId.parse(request.params.id))),
);
assistantRoutes.delete(
  "/:id",
  endpoint((request, response) =>
    service.cancel(accountOf(response), jobId.parse(request.params.id)),
  ),
);
