import assert from "node:assert/strict";
import { test } from "node:test";
import { allowedOrigins, configurationProblems, oauthSettings } from "../src/config.ts";
import { MemoryLimitStore, RateLimiter } from "../src/platform/rateLimit.ts";

const valid = {
  DB_URI: "mongodb://user:secret@shared-mongo:27017/assma?authSource=assma",
  JWT_SECRET: "x".repeat(32),
  INITIAL_ADMIN_USER: "admin@example.test",
  INITIAL_ADMIN_PASS: "unit-test-password!#",
  AUTH_ISSUER: "https://auth.yappai.de",
  ASSMA_API_URL: "https://assma-api.yappai.de",
  NODE_ENV: "production",
};

test("a complete production configuration on the assma database is accepted", () => {
  assert.deepEqual(configurationProblems(valid), []);
});

test("missing or weak settings are named without their values", () => {
  const problems = configurationProblems({ JWT_SECRET: "short-secret-value" });
  assert.ok(problems.some((problem) => problem.startsWith("DB_URI")));
  assert.ok(problems.some((problem) => problem.startsWith("JWT_SECRET")));
  assert.ok(problems.some((problem) => problem.startsWith("INITIAL_ADMIN")));
  assert.ok(problems.some((problem) => problem.startsWith("AUTH_ISSUER")));
  assert.ok(problems.some((problem) => problem.startsWith("ASSMA_API_URL")));
  assert.ok(problems.every((problem) => !problem.includes("short-secret-value")));
});

test("production refuses any database other than assma", () => {
  const problems = configurationProblems({
    ...valid,
    DB_URI: "mongodb://user:secret@shared-mongo:27017/ellma?authSource=ellma",
  });
  assert.deepEqual(problems, ["Production must use the assma logical database on shared-mongo"]);
  assert.deepEqual(
    configurationProblems({
      ...valid,
      NODE_ENV: "development",
      DB_URI: valid.DB_URI.replace("/assma?", "/assma_dev?"),
    }),
    [],
  );
});

test("allowed origins are trimmed and lose trailing slashes", () => {
  assert.deepEqual(allowedOrigins(" https://assma.yappai.de/ , http://localhost:5182,"), [
    "https://assma.yappai.de",
    "http://localhost:5182",
  ]);
  assert.deepEqual(allowedOrigins(undefined), ["https://assma.yappai.de"]);
});

test("the API accepts yappio-auth tokens for its own address", () => {
  assert.deepEqual(oauthSettings({ ...valid, ASSMA_API_URL: "https://assma-api.yappai.de/" }), {
    issuer: "https://auth.yappai.de",
    audience: "https://assma-api.yappai.de",
  });
});

test("the attempt limiter blocks after the limit and resets after the window", async () => {
  const limiter = new RateLimiter(2, 1000, "test");
  assert.equal(await limiter.allow("k", 0), true);
  assert.equal(await limiter.allow("k", 1), true);
  assert.equal(await limiter.allow("k", 2), false);
  assert.equal(await limiter.allow("k", 1001), true);
});

test("limiters sharing a store count together, and only their own keys", async () => {
  const store = new MemoryLimitStore();
  // Two API processes, each with its own limiter object, counting into one store.
  const first = new RateLimiter(2, 1000, "login", store);
  const second = new RateLimiter(2, 1000, "login", store);
  const other = new RateLimiter(2, 1000, "import", store);
  assert.equal(await first.allow("k", 0), true);
  assert.equal(await second.allow("k", 1), true);
  assert.equal(await first.allow("k", 2), false);
  assert.equal(await other.allow("k", 3), true);
  await second.clear("k");
  assert.equal(await first.allow("k", 4), true);
});
