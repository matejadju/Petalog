import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { validateTarget } from "./target.mjs";
import setup, { databaseUrl } from "./setup.mjs";

const id = "a".repeat(24);
for (const binding of ["localhost:5432", "0.0.0.0:5432", "127.0.0.1:0", "127.0.0.1:5432/dev"]) {
  assert.throws(() => databaseUrl(binding, id, ""));
}
assert.throws(() => databaseUrl("127.0.0.1:5432", "development", ""));
const url = databaseUrl("127.0.0.1:49152", id, randomBytes(32).toString("hex"));
assert.equal(validateTarget(url).pathname, `/petalog_e2e_${id}`);
assert.throws(() => validateTarget(url.replace(`petalog_e2e_${id}`, "development")));
assert.throws(() => validateTarget(url.replace("127.0.0.1", "external.invalid")));
assert.throws(() => validateTarget(url.replace(`e2e_${id}:`, "other:")));
assert.throws(() => validateTarget(url + "?schema=other"));
console.log("Database target checks passed");
if (!process.argv.includes("--guards-only")) {
  const cleanup = await setup();
  cleanup();
  console.log("E2E environment ready and stopped");
}
