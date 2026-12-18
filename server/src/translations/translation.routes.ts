import { Router } from "express";
import { identifier } from "@assma/shared";
import { accountOf } from "../platform/account.js";
import { endpoint } from "../platform/endpoint.js";
import * as service from "./translation.service.js";

/** Translated CV content of the signed-in person, per target language. */
export const translationRoutes = Router();

translationRoutes.get(
  "/jobs/:id",
  endpoint((request, response) =>
    service.job(accountOf(response), identifier.parse(request.params.id)),
  ),
);
translationRoutes.delete(
  "/jobs/:id",
  endpoint((request, response) =>
    service.cancel(accountOf(response), identifier.parse(request.params.id)),
  ),
);
translationRoutes.get(
  "/:language",
  endpoint((request, response) =>
    service.list(accountOf(response), service.languageOf(request.params.language)),
  ),
);
translationRoutes.post(
  "/:language/jobs",
  endpoint(async (request, response) => ({
    job: await service.start(
      accountOf(response),
      service.languageOf(request.params.language),
      request.body,
    ),
  })),
);
translationRoutes.put(
  "/:language",
  endpoint((request, response) =>
    service.edit(accountOf(response), service.languageOf(request.params.language), request.body),
  ),
);
translationRoutes.post(
  "/:language/reset",
  endpoint((request, response) =>
    service.reset(accountOf(response), service.languageOf(request.params.language), request.body),
  ),
);
