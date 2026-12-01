import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { test } from "node:test";

const modelsDir = new URL("../src/models/", import.meta.url);

test("every collection with ownerId is removed when its person leaves assma", async () => {
  const registry = await readFile(new URL("owned.ts", modelsDir), "utf8");
  const files = (await readdir(modelsDir)).filter((file) => file.endsWith(".model.ts"));
  let owned = 0;
  for (const file of files) {
    const source = await readFile(new URL(file, modelsDir), "utf8");
    if (!/ownerId:/.test(source)) {
      continue;
    }
    owned += 1;
    assert.ok(
      registry.includes(`./${file.replace(/\.ts$/, ".js")}`),
      `${file} has ownerId but is missing from OWNED_COLLECTIONS in models/owned.ts`,
    );
  }
  assert.equal(owned, 10);
});
