import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";
import { parseConfig } from "../dist/config.js";
import { createPetalogClient } from "../dist/petalog-client.js";

const email = "veterinarian@example.invalid";
const password = "synthetic-password";
const cookie = "token=synthetic-session";
const user = { user: { id: 8, role: "VETERINARIAN" } };
const measurement = { id: 71, weightKg: "12.30", measuredOn: "2024-01-01" };
const input = { animalId: 42, weightKg: "12.30", measuredOn: "2024-01-01" };
const weightsPath = "/api/animals/42/weight-measurements";

function json(response, status, body, headers = {}) {
  response.writeHead(status, { "Content-Type": "application/json", ...headers });
  response.end(JSON.stringify(body));
}

async function mockApi(t, handler, { loginUser = user, cookies, timeoutMs } = {}) {
  const requests = [];
  const server = createServer(async (req, res) => {
    try {
      let body = "";
      for await (const chunk of req) body += chunk;
      const request = { method: req.method, url: req.url, cookie: req.headers.cookie, body };
      requests.push(request);
      if (request.url === "/api/auth/login") {
        json(res, 200, loginUser, {
          "Set-Cookie": cookies ?? ["other=ignore; Path=/", `${cookie}; HttpOnly; Path=/`],
        });
      } else {
        handler(request, res);
      }
    } catch {
      res.destroy();
    }
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  t.after(() => new Promise((resolve) => {
    server.close(resolve);
    server.closeAllConnections();
  }));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const config = parseConfig({
    PETALOG_API_URL: origin,
    PETALOG_MCP_EMAIL: email,
    PETALOG_MCP_PASSWORD: password,
    PETALOG_DEMO_ANIMAL_ID: "42",
  }, { testApiOrigin: origin });
  return { client: createPetalogClient(config, { timeoutMs }), requests };
}

test("logs in with synthetic credentials and reuses only the token cookie", async (t) => {
  const { client, requests } = await mockApi(t, (req, res) => {
    json(res, 200, req.url === "/api/auth/me" ? user : { animals: [] });
  });
  assert.deepEqual(await client.getCurrentUser(), user);
  assert.deepEqual(await client.searchAnimals(" Žuža & #%+ "), { animals: [] });
  assert.deepEqual(requests.map(({ method, url, cookie }) => ({ method, url, cookie })), [
    { method: "POST", url: "/api/auth/login", cookie: undefined },
    { method: "GET", url: "/api/auth/me", cookie },
    { method: "GET", url: "/api/animals/search?q=%C5%BDu%C5%BEa+%26+%23%25%2B", cookie },
  ]);
  assert.deepEqual(JSON.parse(requests[0].body), { email, password });
});

test("rejects a non-veterinarian at login and rechecks the role on /me", async (t) => {
  const receptionist = { user: { id: 8, role: "RECEPTIONIST" } };
  const first = await mockApi(t, () => {}, { loginUser: receptionist });
  await assert.rejects(first.client.searchAnimals("Mu"), { code: "authorization" });
  assert.equal(first.requests.length, 1);
  const second = await mockApi(t, (_req, res) => json(res, 200, receptionist));
  await assert.rejects(second.client.getCurrentUser(), { code: "authorization" });
});

test("requires exactly one nonempty token from Set-Cookie", async (t) => {
  for (const cookies of [["other=ignore"], ["token="], [cookie, "token=second"]]) {
    const { client, requests } = await mockApi(t, () => {}, { cookies });
    await assert.rejects(client.getCurrentUser(), { code: "unexpected_response" });
    assert.equal(requests.length, 1);
  }
});

test("reads the latest measurement and an empty measurement history", async (t) => {
  let latest = measurement;
  const { client, requests } = await mockApi(t, (_req, res) => {
    json(res, 200, { measurement: latest, isOlderThan30Days: false });
  });
  assert.deepEqual(await client.getLatestWeight(42), { measurement, isOlderThan30Days: false });
  latest = null;
  assert.deepEqual(await client.getLatestWeight(42), { measurement: null, isOlderThan30Days: false });
  assert.equal(requests[1].url, `${weightsPath}/latest`);
});

test("validates the demonstration ID before sending a single measurement POST", async (t) => {
  const { client, requests } = await mockApi(t, (_req, res) => json(res, 201, { measurement }));
  await assert.rejects(client.recordWeight({ ...input, animalId: 41 }), { code: "validation" });
  assert.equal(requests.length, 0);
  assert.deepEqual(await client.recordWeight(input), { measurement });
  assert.deepEqual(requests.slice(1).map(({ method, url, body }) => [method, url, JSON.parse(body)]), [
    ["POST", weightsPath, { weightKg: input.weightKg, measuredOn: input.measuredOn }],
  ]);
});

test("maps 400, 401, 403, 404 and 409 without disclosing response or session data", async (t) => {
  let status;
  const { client, requests } = await mockApi(t, (_req, res) => {
    json(res, status, { message: `${email} ${password} ${cookie} raw-response-secret` });
  });
  const codes = { 400: "validation", 401: "authentication", 403: "authorization",
    404: "not_found", 409: "conflict" };
  for (const [value, code] of Object.entries(codes)) {
    status = Number(value);
    await assert.rejects(client.recordWeight(input), (error) => {
      assert.equal(error.code, code);
      assert.equal(error.status, status);
      assert.doesNotMatch(error.stack, /example\.invalid|synthetic-|raw-response-secret/);
      assert.equal(error.cause, undefined);
      return true;
    });
  }
  assert.deepEqual(requests.map(({ url }) => url), [
    "/api/auth/login", weightsPath, weightsPath, "/api/auth/login", weightsPath, weightsPath, weightsPath,
  ]);
});

test("rejects redirects without sending cookies to the target or replaying a POST", async (t) => {
  const { client, requests } = await mockApi(t, (_req, res) => {
    res.writeHead(307, { Location: "/redirect-target" });
    res.end();
  });
  await assert.rejects(client.getLatestWeight(42), { code: "network" });
  await assert.rejects(client.recordWeight(input), { code: "write_outcome_unknown" });
  assert.deepEqual(requests.map(({ url }) => url), [
    "/api/auth/login", `${weightsPath}/latest`, weightsPath,
  ]);
});

test("distinguishes timeout and connection loss and never retries a write", async (t) => {
  let disconnect = false;
  const { client, requests } = await mockApi(t, (_req, res) => {
    if (disconnect) res.destroy();
  }, { timeoutMs: 250 });
  await assert.rejects(client.getLatestWeight(42), { code: "timeout" });
  await assert.rejects(client.recordWeight(input), { code: "write_outcome_unknown", reason: "timeout" });
  disconnect = true;
  await assert.rejects(client.getLatestWeight(42), { code: "network" });
  await assert.rejects(client.recordWeight(input), { code: "write_outcome_unknown", reason: "network" });
  assert.equal(requests.filter(({ method, url }) => method === "POST" && url === weightsPath).length, 2);
});

test("rejects invalid response contracts and treats a malformed write response as uncertain", async (t) => {
  const { client, requests } = await mockApi(t, (req, res) => {
    json(res, req.method === "POST" ? 201 : 200, { measurement: "bad-shape" });
  });
  await assert.rejects(client.getLatestWeight(42), { code: "unexpected_response" });
  await assert.rejects(client.recordWeight(input), {
    code: "write_outcome_unknown", reason: "unexpected_response",
  });
  assert.equal(requests.filter(({ url }) => url === weightsPath).length, 1);
});
