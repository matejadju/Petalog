import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

const name = "petalog_record_weight";
const input = { animalId: 42, weightKg: "12.30", measuredOn: "2024-01-01" };
const measurement = { id: 7, weightKg: "12.30", measuredOn: input.measuredOn };
const cwd = fileURLToPath(new URL("../", import.meta.url));

async function connect(t, args) {
  const client = new Client({ name: "petalog-write-test", version: "0.1.0" });
  t.after(() => client.close());
  await client.connect(new StdioClientTransport({ command: process.execPath, cwd, args }));
  return client;
}

async function mockApi(t) {
  const posts = [];
  let status = 201;
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    res.setHeader("Content-Type", "application/json");
    if (req.method === "POST" && req.url === "/api/auth/login") {
      res.setHeader("Set-Cookie", "token=synthetic-cookie; HttpOnly");
      res.end(JSON.stringify({ user: { id: 8, role: "VETERINARIAN" } }));
      return;
    }
    if (req.method !== "POST" || req.url !== "/api/animals/42/weight-measurements") {
      res.writeHead(404).end();
      return;
    }
    posts.push(JSON.parse(body));
    const responseStatus = status;
    // Keep requests in flight long enough for concurrent tool calls to overlap.
    setTimeout(() => {
      if (responseStatus === 0) {
        res.destroy();
        return;
      }
      res.writeHead(responseStatus).end(JSON.stringify(responseStatus === 201
        ? { measurement }
        : { message: "synthetic-password token=synthetic-cookie" }));
    }, 40);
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
  const client = await connect(t, ["--input-type=module", "-e", `
    import { serveStdio } from '@modelcontextprotocol/server/stdio';
    import { createServer } from './dist/server.js';
    import { parseConfig } from './dist/config.js';
    const origin = process.argv[1];
    serveStdio(() => createServer(() => parseConfig({
      PETALOG_API_URL: origin,
      PETALOG_MCP_EMAIL: 'veterinarian@example.invalid',
      PETALOG_MCP_PASSWORD: 'synthetic-password',
      PETALOG_DEMO_ANIMAL_ID: '42',
    }, { testApiOrigin: origin })));
  `, origin]);
  return {
    posts,
    setStatus(value) { status = value; },
    call: (args) => client.callTool({ name, arguments: args }),
  };
}

test("advertises a write tool with the measurement arguments and no confirmation argument", async (t) => {
  const client = await connect(t, ["dist/index.js"]);
  const { tools } = await client.listTools();
  const tool = tools.find((entry) => entry.name === name);
  assert.match(tool.description, /eno meritev.*spremeni podatke/);
  assert.equal(tool.annotations.readOnlyHint, false);
  assert.deepEqual(Object.keys(tool.inputSchema.properties).sort(), ["animalId", "measuredOn", "weightKg"]);
});

test("rejects invalid writes and additional routing or confirmation arguments before POST", async (t) => {
  const api = await mockApi(t);
  for (const change of [
    { animalId: 0 }, { animalId: 41 }, { weightKg: "0.00" }, { weightKg: "12.345" },
    { measuredOn: "2024-02-30" }, { measuredOn: "9999-12-31" },
    { apiOrigin: "http://127.0.0.1:1" }, { confirmed: true },
  ]) {
    const result = await api.call({ ...input, ...change }).catch((error) => {
      assert.match(error.message, /valid|argument/i);
      return { isError: true };
    });
    assert.equal(result.isError, true);
  }
  assert.deepEqual(api.posts, []);
});

test("coalesces concurrent equivalent writes and returns the cached measurement on repeat", async (t) => {
  const api = await mockApi(t);
  const firstResults = await Promise.all([
    api.call(input),
    api.call({ ...input, weightKg: "00012.3" }),
  ]);
  for (const result of [...firstResults, await api.call(input)]) {
    assert.ok(!result.isError, result.content[0]?.text);
    assert.deepEqual(result.structuredContent, { measurement });
    assert.deepEqual(JSON.parse(result.content[0].text), { measurement });
  }
  assert.equal(api.posts.length, 1);
  assert.deepEqual(Object.keys(api.posts[0]).sort(), ["measuredOn", "weightKg"]);
});

test("retains the reservation after an uncertain result and releases it after a known rejection", async (t) => {
  const api = await mockApi(t);
  api.setStatus(0);
  for (const args of [input, { ...input, weightKg: "12.3" }]) {
    const result = await api.call(args);
    assert.equal(result.isError, true);
    assert.match(result.content[0].text, /Izid zapisa ni znan/);
    assert.doesNotMatch(JSON.stringify(result), /synthetic-|token=/);
  }
  assert.equal(api.posts.length, 1);

  const differentInput = { ...input, measuredOn: "2024-01-02" };
  api.setStatus(409);
  const rejected = await api.call(differentInput);
  assert.equal(rejected.isError, true);
  assert.match(rejected.content[0].text, /konflikt/);
  assert.doesNotMatch(JSON.stringify(rejected), /synthetic-|token=/);
  api.setStatus(201);
  const accepted = await api.call(differentInput);
  assert.ok(!accepted.isError, accepted.content[0]?.text);
  assert.deepEqual(accepted.structuredContent, { measurement });
  assert.equal(api.posts.length, 3);
});
