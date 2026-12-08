import assert from "node:assert/strict";
import test from "node:test";
import { parseConfig } from "../dist/config.js";
import { getLatestWeightInput, recordWeightInput, searchAnimalsInput } from "../dist/tool-inputs.js";

const env = {
  PETALOG_API_URL: "http://127.0.0.1:3000",
  PETALOG_MCP_EMAIL: "demo@example.invalid",
  PETALOG_MCP_PASSWORD: "synthetic-password-sentinel",
  PETALOG_DEMO_ANIMAL_ID: "42",
};

test("configuration parses the explicitly allowed default origin and preserves the password", () => {
  assert.deepEqual(parseConfig({ ...env, PETALOG_API_URL: `${env.PETALOG_API_URL}/` }), {
    apiOrigin: env.PETALOG_API_URL,
    email: env.PETALOG_MCP_EMAIL,
    password: env.PETALOG_MCP_PASSWORD,
    demoAnimalId: 42,
  });
});

test("configuration requires all four variables and reports only their names", () => {
  for (const key of Object.keys(env)) {
    assert.throws(() => parseConfig({ ...env, [key]: undefined }), {
      message: `Manjkajoča ali neveljavna konfiguracija MCP: ${key}.`,
    });
  }
  assert.throws(() => parseConfig({
    ...env,
    PETALOG_API_URL: "http://user:url-secret@127.0.0.1:3000",
    PETALOG_MCP_EMAIL: "invalid-email-sentinel",
  }), (error) => {
    assert.match(error.message, /PETALOG_API_URL.*PETALOG_MCP_EMAIL/);
    assert.doesNotMatch(error.stack, /url-secret|invalid-email-sentinel|synthetic-password-sentinel/);
    assert.equal(error.cause, undefined);
    return true;
  });
  assert.throws(() => parseConfig({ ...env, PETALOG_MCP_PASSWORD: "" }), /PETALOG_MCP_PASSWORD/);
});

test("configuration rejects disallowed and ambiguous URLs before normalization", () => {
  for (const url of [
    "https://127.0.0.1:3000", "http://localhost:3000", "http://127.0.0.1:3001",
    "http://localhost.example.invalid:3000", "http://127.0.0.1:3000@external.invalid",
    "http://user@127.0.0.1:3000", "http://127.0.0.1:3000/api",
    "http://127.0.0.1:3000/.", "http://127.0.0.1:3000/%2e",
    "http://127.0.0.1:3000?", "http://127.0.0.1:3000#",
    "http://2130706433:3000", "http://127.0.0.1:3000\\", "http://127.0.0.1:3000\n",
  ]) {
    assert.throws(() => parseConfig({ ...env, PETALOG_API_URL: url }), /PETALOG_API_URL/);
  }
});

test("only explicit loopback test origins can replace the default origin", () => {
  const testApiOrigin = "http://127.0.0.1:49152";
  assert.equal(parseConfig({ ...env, PETALOG_API_URL: testApiOrigin }, { testApiOrigin }).apiOrigin,
    testApiOrigin);
  assert.throws(() => parseConfig(env, { testApiOrigin }), /PETALOG_API_URL/);
  for (const origin of ["http://external.invalid", "http://127.0.0.1:65536", "http://localhost/path"]) {
    assert.throws(() => parseConfig(env, { testApiOrigin: origin }), /Testni izvor/);
  }
});

test("configuration and tool inputs reject invalid IDs without coercing MCP arguments", () => {
  for (const id of ["", "0", "-1", "1.5", "1e2", "0x2a", "9007199254740992"]) {
    assert.throws(() => parseConfig({ ...env, PETALOG_DEMO_ANIMAL_ID: id }), /PETALOG_DEMO_ANIMAL_ID/);
  }
  for (const id of [0, -1, 1.5, "42", Infinity, 9007199254740992]) {
    assert.equal(getLatestWeightInput.safeParse({ animalId: id }).success, false);
  }
  assert.deepEqual(getLatestWeightInput.parse({ animalId: 42 }), { animalId: 42 });
});

test("search trims text and requires at least two characters", () => {
  assert.deepEqual(searchAnimalsInput.parse({ query: "  Mu  " }), { query: "Mu" });
  for (const query of ["", " x ", 42, null]) {
    assert.equal(searchAnimalsInput.safeParse({ query }).success, false);
  }
});

const measurement = { animalId: 42, weightKg: "1.00", measuredOn: "2024-02-29" };
const record = recordWeightInput(42, () => new Date("2024-12-01T10:00:00Z"));

test("recording accepts only the demonstrative animal and preserves valid decimal strings", () => {
  for (const weightKg of ["0.01", "1", "1.2", "9999999999.99"]) {
    assert.equal(record.parse({ ...measurement, weightKg }).weightKg, weightKg);
  }
  for (const weightKg of ["0", "000.00", "-1", "1e1", "1,23", "1.234", "10000000000", 1]) {
    assert.equal(record.safeParse({ ...measurement, weightKg }).success, false);
  }
  assert.throws(() => record.parse({ ...measurement, animalId: 43 }), /demonstracijsko žival/);
});

test("recording distinguishes date format, calendar validity and future dates", () => {
  assert.equal(record.parse(measurement).measuredOn, "2024-02-29");
  assert.throws(() => record.parse({ ...measurement, measuredOn: "2024-2-29" }), /obliko YYYY-MM-DD/);
  for (const measuredOn of ["2023-02-29", "2024-02-30", "2024-04-31", "2024-13-01"]) {
    assert.throws(() => record.parse({ ...measurement, measuredOn }), /veljaven koledarski dan/);
  }
  assert.throws(() => record.parse({ ...measurement, measuredOn: "2024-12-02" }), /v prihodnosti/);
});

test("recording reevaluates the Ljubljana calendar day at winter and summer midnight", () => {
  for (const [before, after, measuredOn] of [
    ["2024-12-31T22:59:59Z", "2024-12-31T23:00:00Z", "2025-01-01"],
    ["2024-06-30T21:59:59Z", "2024-06-30T22:00:00Z", "2024-07-01"],
  ]) {
    let instant = new Date(before);
    const schema = recordWeightInput(42, () => instant);
    const input = { ...measurement, measuredOn };
    assert.throws(() => schema.parse(input), /v prihodnosti/);
    instant = new Date(after);
    assert.deepEqual(schema.parse(input), input);
  }
});
