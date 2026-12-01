import assert from "node:assert/strict";
import { test } from "node:test";
import {
  AssmaApiError,
  isAdministrator,
  LOCALES,
  accountSchema,
  preferredLocale,
  toApiError,
} from "../src/index.ts";

function keyPaths(value: unknown, prefix = ""): string[] {
  if (!value || typeof value !== "object") {
    return [prefix];
  }
  return Object.entries(value).flatMap(([key, child]) =>
    keyPaths(child, prefix ? `${prefix}.${key}` : key),
  );
}

test("English and German copy have the same keys", () => {
  assert.deepEqual(keyPaths(LOCALES.de).sort(), keyPaths(LOCALES.en).sort());
});

test("the preferred locale follows the browser and falls back to English", () => {
  assert.equal(preferredLocale(["de-DE", "en"]), "de");
  assert.equal(preferredLocale(["fr-FR"]), "en");
});

test("only admin and root count as administrators", () => {
  assert.equal(isAdministrator("admin"), true);
  assert.equal(isAdministrator("root"), true);
  assert.equal(isAdministrator("user"), false);
  assert.equal(isAdministrator(undefined), false);
});

test("the account id is the yappio-auth sub, an imported profile id or a UUID", () => {
  const account = { name: "Ana", email: "ana@example.org", role: "user" };
  for (const id of ["6b095e245b6ae6fe63bd4ed5", "0f8c7a52-6a51-4c7e-9d3f-2b1f9c1d6e10"]) {
    assert.equal(accountSchema.safeParse({ ...account, id }).success, true, id);
  }
  assert.equal(accountSchema.safeParse({ ...account, id: "" }).success, false);
});

test("API errors keep the HTTP status and server code", () => {
  const error = toApiError({ response: { status: 401, data: { error: "access_denied" } } });
  assert.ok(error instanceof AssmaApiError);
  assert.equal(error.isUnauthorized, true);
  assert.equal(error.code, "access_denied");
  assert.equal(toApiError(new Error("offline")).isNetwork, true);
  // yappio-client's SignedOutError: no tokens left, as an expired session.
  const signedOut = Object.assign(new Error("Not signed in."), { code: "signed_out" });
  assert.equal(toApiError(signedOut).isUnauthorized, true);
});
