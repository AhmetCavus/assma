import assert from "node:assert/strict";
import { test } from "node:test";
import { MemoryJobStore } from "../src/platform/jobStore.ts";
import { ModelJobs, type JobProgress } from "../src/platform/modelJobs.ts";
import { contextFor } from "../src/platform/inference/ollama.ts";

type Call = {
  label: string;
  ownerId: string;
  signal: AbortSignal;
  progress: (update: JobProgress) => void;
  finish: () => void;
  fail: () => void;
};

/**
 * Processes sharing one store, with tasks the test finishes by hand. Progress is written on
 * every update, so a progress call is also a heartbeat.
 */
function cluster(processes = 1, limits: ConstructorParameters<typeof ModelJobs>[1] = {}) {
  const clock = { now: 0 };
  const store = new MemoryJobStore();
  const calls: Call[] = [];
  const workers = Array.from({ length: processes }, () => {
    const jobs = new ModelJobs(
      store,
      { flushMs: 0, heartbeatMs: 1_000_000, leaseMs: 1000, ...limits },
      () => clock.now,
    );
    for (const kind of ["cv", "listing", "fit"]) {
      jobs.define<{ label: string }, string>(kind, {
        run: (input, ownerId, signal, progress) =>
          new Promise((resolve, reject) => {
            progress({ found: 1, part: 1, parts: 2 });
            signal.addEventListener("abort", () => reject(new Error("aborted")));
            calls.push({
              label: input.label,
              ownerId,
              signal,
              progress,
              finish: () => resolve(`result ${input.label}`),
              fail: () => reject(new Error("unreadable")),
            });
          }),
        notify: kind !== "listing",
        keepInput: kind === "cv",
        keepFor: 5000,
      });
    }
    return jobs;
  });
  return { clock, store, calls, workers, jobs: workers[0]! };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

test("jobs run one at a time and report their queue position", async () => {
  const { jobs, calls } = cluster();
  const first = await jobs.start("a", "cv", { label: "a" });
  const second = await jobs.start("b", "listing", { label: "b" });
  await settle();
  assert.equal(calls.length, 1);
  const running = await jobs.get("a", "cv", first.id);
  assert.equal(running.state, "reading");
  assert.deepEqual(running.progress, { found: 1, part: 1, parts: 2 });
  assert.equal((await jobs.get("b", "listing", second.id)).state, "queued");
  assert.equal((await jobs.get("b", "listing", second.id)).position, 1);
  calls[0]!.finish();
  await jobs.idle();
  await settle();
  const done = await jobs.get<string>("a", "cv", first.id);
  assert.equal(done.state, "done");
  assert.equal(done.result, "result a");
  assert.equal(calls.length, 2);
  assert.equal(calls[1]!.label, "b");
});

test("several processes share one queue and still run one job at a time", async () => {
  const { workers, calls } = cluster(3);
  const [one, two, three] = workers as [ModelJobs, ModelJobs, ModelJobs];
  const a = await one.start("a", "cv", { label: "a" });
  const b = await two.start("b", "cv", { label: "b" });
  await Promise.all(workers.map((worker) => worker.tick()));
  assert.equal(calls.length, 1, "the model slot is shared");
  // Any process answers for any job.
  assert.equal((await three.get("a", "cv", a.id)).state, "reading");
  assert.equal((await three.get("b", "cv", b.id)).position, 1);
  calls[0]!.finish();
  await one.idle();
  await Promise.all(workers.map((worker) => worker.tick()));
  await settle();
  assert.equal(calls.length, 2);
  assert.equal((await two.get("a", "cv", a.id)).state, "done");
});

test("more slots run more jobs at once", async () => {
  const { workers, calls } = cluster(2, { slots: 2 });
  await workers[0]!.start("a", "cv", { label: "a" });
  await workers[1]!.start("b", "cv", { label: "b" });
  await workers[0]!.start("c", "cv", { label: "c" });
  await Promise.all(workers.map((worker) => worker.tick()));
  assert.equal(calls.length, 2);
});

test("a job belongs to the person, kind and subject it was started for", async () => {
  const { jobs } = cluster();
  const job = await jobs.start("a", "fit", { label: "a" }, "project-1");
  await assert.rejects(jobs.get("b", "fit", job.id), /not_found/);
  await assert.rejects(jobs.get("a", "cv", job.id), /not_found/);
  await assert.rejects(jobs.get("a", "fit", job.id, "project-2"), /not_found/);
  await assert.rejects(jobs.cancel("b", "fit", job.id), /not_found/);
  await assert.rejects(jobs.markSeen("b", job.id), /not_found/);
  assert.equal((await jobs.get("a", "fit", job.id, "project-1")).state, "reading");
});

test("starting the same kind and subject replaces the earlier job; others stay", async () => {
  const { jobs, calls } = cluster();
  const cv = await jobs.start("a", "cv", { label: "cv" });
  const fit1 = await jobs.start("a", "fit", { label: "fit 1" }, "p1");
  const fit2 = await jobs.start("a", "fit", { label: "fit 2" }, "p2");
  const again = await jobs.start("a", "fit", { label: "fit 1 again" }, "p1");
  await assert.rejects(jobs.get("a", "fit", fit1.id), /not_found/);
  assert.equal((await jobs.get("a", "fit", fit2.id)).state, "queued");
  assert.equal((await jobs.get("a", "cv", cv.id)).state, "reading");
  await jobs.cancel("a", "cv", cv.id);
  await settle();
  assert.equal(calls[0]!.signal.aborted, true);
  await settle();
  assert.equal(calls.at(-1)!.label, "fit 2");
  assert.equal((await jobs.get("a", "fit", again.id)).state, "queued");
});

test("cancelling in one process stops the run in another at its next heartbeat", async () => {
  const { workers, calls } = cluster(2);
  const job = await workers[0]!.start("a", "cv", { label: "a" });
  await workers[1]!.cancel("a", "cv", job.id);
  assert.equal(calls[0]!.signal.aborted, false);
  calls[0]!.progress({ found: 2, part: 1, parts: 2 });
  await settle();
  assert.equal(calls[0]!.signal.aborted, true);
  await workers[0]!.idle();
  await assert.rejects(workers[0]!.get("a", "cv", job.id), /not_found/);
});

test("a job of a stopped process is taken over, and fails after repeated interruptions", async () => {
  const { workers, calls, clock } = cluster(2, { maxAttempts: 2 });
  const [crashed, survivor] = workers as [ModelJobs, ModelJobs];
  const job = await crashed.start("a", "cv", { label: "a" });
  assert.equal(calls.length, 1);
  // The first process stops beating; its lease runs out and the survivor picks the job up.
  clock.now = 2000;
  await survivor.tick();
  assert.equal(calls.length, 2);
  assert.equal(calls[1]!.label, "a");
  // The stopped process can no longer store a result for it.
  calls[0]!.finish();
  await crashed.idle();
  assert.equal((await survivor.get("a", "cv", job.id)).state, "reading");
  // The survivor stops too: two interruptions are enough.
  clock.now = 4000;
  await crashed.tick();
  const failed = await crashed.get("a", "cv", job.id);
  assert.equal(failed.state, "failed");
  assert.equal(failed.error, "interrupted");
  assert.equal(failed.input, null);
});

test("results are kept for their kind's time; only reviews keep the input", async () => {
  const { jobs, calls, clock } = cluster();
  const cv = await jobs.start("a", "cv", { label: "cv" });
  calls[0]!.finish();
  await jobs.idle();
  const listing = await jobs.start("a", "listing", { label: "listing" });
  await settle();
  calls[1]!.finish();
  await jobs.idle();
  assert.deepEqual((await jobs.get("a", "cv", cv.id)).input, { label: "cv" });
  assert.equal((await jobs.get("a", "listing", listing.id)).input, null);
  clock.now = 6000;
  await assert.rejects(jobs.get("a", "cv", cv.id), /not_found/);
});

test("finished jobs are listed for the assistant until they are seen", async () => {
  const { jobs, calls } = cluster();
  const job = await jobs.start("a", "cv", { label: "cv" });
  calls[0]!.finish();
  await jobs.idle();
  const [listed] = await jobs.list("a");
  assert.equal(listed!.id, job.id);
  assert.equal(listed!.state, "done");
  assert.equal(listed!.notify, true);
  assert.equal(listed!.seen, false);
  assert.equal(listed!.result, null, "the list carries no results");
  await jobs.markSeen("a", job.id);
  assert.equal((await jobs.list("a"))[0]!.seen, true);
  assert.deepEqual(await jobs.list("b"), []);
});

test("a failed task reports a code, not the error", async () => {
  const { jobs, calls } = cluster();
  const job = await jobs.start("a", "cv", { label: "a" });
  calls[0]!.fail();
  await jobs.idle();
  const failed = await jobs.get("a", "cv", job.id);
  assert.equal(failed.state, "failed");
  assert.equal(failed.error, "unreadable");
  assert.equal(failed.input, null);
});

test("the model context always fits one part, so Ollama never cuts the prompt", () => {
  const ask = (text: string) => [
    { role: "system" as const, content: "instructions ".repeat(400) },
    { role: "user" as const, content: text },
  ];
  // The instructions are covered by the fixed margin, so short requests share one size.
  assert.equal(contextFor(ask("x".repeat(100))), 6144);
  assert.ok(contextFor(ask("x".repeat(12_000))) >= 12_000 / 3 + 4500);
});

test("the last progress of a finished job is stored, however recently the one before was", async () => {
  // Writes are throttled: only the heartbeat after a long pause would store the update.
  const { jobs, calls } = cluster(1, { flushMs: 60_000 });
  const started = await jobs.start("a", "cv", { label: "a" });
  await settle();
  calls[0]!.progress({ found: 7, part: 2, parts: 2 });
  calls[0]!.finish();
  await jobs.idle();
  const [listed] = await jobs.list("a");
  assert.equal(listed?.id, started.id);
  assert.equal(listed?.state, "done");
  assert.deepEqual(listed?.progress, { found: 7, part: 2, parts: 2 });
});
