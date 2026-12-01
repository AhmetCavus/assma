import { createCollection, Provider } from "yappio";

/** One model task (CV import, listing suggestions, fit, assistant answer); see jobStore.ts. */
export type ModelJobRecord = {
  ownerId: string;
  kind: string;
  subject: string | null;
  state: string;
  input: unknown;
  progress: unknown;
  result: unknown;
  error: string | null;
  createdAt: Date;
  startedAt: Date | null;
  finishedAt: Date | null;
  worker: string | null;
  slot: number | null;
  leaseUntil: Date | null;
  attempts: number;
  notify: boolean;
  seen: boolean;
  expiresAt: Date;
};

export default createCollection<ModelJobRecord>("AssmaModelJob").withSchema({
  ownerId: { ...Provider.String, required: true, index: true },
  kind: { ...Provider.String, required: true },
  subject: { ...Provider.String, default: null },
  state: { ...Provider.String, required: true, index: true },
  input: { ...Provider.Mixed, default: null },
  progress: { ...Provider.Mixed, default: null },
  result: { ...Provider.Mixed, default: null },
  error: { ...Provider.String, default: null },
  createdAt: { ...Provider.Date, required: true },
  startedAt: { ...Provider.Date, default: null },
  finishedAt: { ...Provider.Date, default: null },
  worker: { ...Provider.String, default: null },
  slot: { ...Provider.Number, default: null },
  leaseUntil: { ...Provider.Date, default: null },
  attempts: { ...Provider.Number, default: 0 },
  notify: { ...Provider.Boolean, default: false },
  seen: { ...Provider.Boolean, default: false },
  expiresAt: { ...Provider.Date, required: true },
});
