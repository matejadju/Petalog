import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

const cwd = new URL("../", import.meta.url);
const resourceUri = "petalog://model/weight-measurements";
const search = "petalog_search_animals";
const latest = "petalog_get_latest_weight";

async function connect(t, args) {
  const client = new Client({ name: "petalog-read-test", version: "0.1.0" });
  t.after(() => client.close());
  await client.connect(new StdioClientTransport({
    command: process.execPath, cwd: fileURLToPath(cwd), args,
  }));
  return client;
}

async function mockApi(t) {
  const requests = [];
  let reply = { status: 500, body: {} };
  const server = createServer((req, res) => {
    requests.push(req.url);
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/api/auth/login") {
      req.resume();
      res.setHeader("Set-Cookie", "token=synthetic-secret; HttpOnly");
      res.end(JSON.stringify({ user: { id: 8, role: "VETERINARIAN" } }));
      return;
    }
    res.statusCode = reply.status;
    res.end(JSON.stringify(reply.body));
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  t.after(() => new Promise((resolve) => {
    server.close(resolve);
    server.closeAllConnections();
  }));
  return {
    requests,
    origin: `http://127.0.0.1:${server.address().port}`,
    setReply(status, body) { reply = { status, body }; },
  };
}

test("lists the two read tools and exposes the static Markdown resource without configuration", async (t) => {
  const client = await connect(t, ["dist/index.js"]);
  const { tools: allTools } = await client.listTools();
  const tools = allTools.filter(({ annotations }) => annotations?.readOnlyHint === true);
  assert.deepEqual(tools.map(({ name }) => name).sort(), [latest, search]);
  for (const tool of tools) assert.equal(tool.annotations.readOnlyHint, true);
  const searchTool = tools.find(({ name }) => name === search);
  assert.match(searchTool.description, /Poišče živali/);
  assert.match(searchTool.inputSchema.properties.query.description, /najmanj dvema znakoma/);
  const latestTool = tools.find(({ name }) => name === latest);
  assert.match(latestTool.description, /po datumu meritve/);
  assert.match(latestTool.inputSchema.properties.animalId.description, /ID živali/);

  const { resources } = await client.listResources();
  assert.deepEqual(resources.map(({ uri, mimeType }) => [uri, mimeType]), [[resourceUri, "text/markdown"]]);
  const { contents } = await client.readResource({ uri: resourceUri });
  assert.equal(contents.length, 1);
  assert.equal(contents[0].uri, resourceUri);
  assert.equal(contents[0].mimeType, "text/markdown");
  for (const term of ["recordedById", "ownerId", "animalId", "Decimal(12,2)", "measurement: null",
    "isOlderThan30Days", "VETERINARIAN", "RECEPTIONIST", "createdAt"]) {
    assert.ok(contents[0].text.includes(term));
  }
});

test("search failures return safe categories and retain stderr diagnostics", { timeout: 15_000 }, async () => {
  const client = new Client({ name: "petalog-diagnostics-test", version: "0.1.0" });
  const transport = new StdioClientTransport({
    command: process.execPath,
    cwd: fileURLToPath(cwd),
    stderr: "pipe",
    args: ["--input-type=module", "-e", `
      import { serveStdio } from '@modelcontextprotocol/server/stdio';
      import { createServer } from './dist/server.js';
      import { parseConfig } from './dist/config.js';
      const env = {
        PETALOG_API_URL: 'http://127.0.0.1:3000',
        PETALOG_MCP_EMAIL: 'veterinarian@example.invalid',
        PETALOG_MCP_PASSWORD: 'synthetic-password',
        PETALOG_DEMO_ANIMAL_ID: '42',
      };
      const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiI4In0.synthetic-signature';
      let configCalls = 0;
      let fetchCalls = 0;
      globalThis.fetch = async (url, options) => {
        const privateData = [options.body, options.headers.get('Cookie'), jwt].join(' ');
        switch (++fetchCalls) {
          case 1:
            throw new TypeError(privateData, {
              cause: Object.assign(new Error(privateData), { code: 'EACCES' }),
            });
          case 2:
            throw Object.assign(new Error(privateData), { code: privateData });
          case 3:
            return new Response(privateData, { status: 401 });
          case 4:
            return Response.json({ user: { id: 8, role: 'VETERINARIAN' } }, {
              headers: { 'Set-Cookie': 'token=' + jwt + '; HttpOnly' },
            });
          case 5:
            return new Response(privateData);
          default:
            return new Promise((resolve, reject) => {
              options.signal.addEventListener('abort', () => reject(new Error(privateData)), { once: true });
            });
        }
      };
      serveStdio(() => createServer(() => {
        switch (++configCalls) {
          case 1: return parseConfig({ ...env, PETALOG_API_URL: jwt, PETALOG_MCP_PASSWORD: undefined, PETALOG_DEMO_ANIMAL_ID: '' });
          case 2: return parseConfig({ ...env, PETALOG_MCP_EMAIL: jwt });
          case 3: return parseConfig({ ...env, PETALOG_API_URL: jwt });
          case 4: return parseConfig({ ...env, PETALOG_DEMO_ANIMAL_ID: jwt });
          default: return parseConfig(env);
        }
      }));
    `],
  });
  let stderr = "";
  transport.stderr.on("data", (chunk) => { stderr += chunk.toString(); });
  const expected = [
    "configuration PETALOG_MCP_PASSWORD PETALOG_DEMO_ANIMAL_ID",
    "configuration invalid_email",
    "configuration invalid_api_origin",
    "configuration invalid_animal_id",
    "network EACCES",
    "network",
    "authentication",
    "response_contract",
    "timeout",
  ];
  const messages = {
    configuration: "Podatkov iz Petaloga trenutno ni mogoče prebrati.",
    network: "Povezava z lokalnim Petalog API-jem ni uspela.",
    authentication: "Prijava v Petalog ni uspela ali je seja potekla.",
    response_contract: "Lokalni Petalog API je vrnil nepričakovan odgovor.",
    timeout: "Lokalni Petalog API se ni odzval v predvidenem času.",
  };
  try {
    await client.connect(transport);
    for (const diagnostic of expected) {
      const result = await client.callTool({ name: search, arguments: { query: "Žuža" } });
      const [category, ...details] = diagnostic.split(" ");
      assert.deepEqual(result, {
        isError: true,
        content: [
          { type: "text", text: messages[category] },
          { type: "text", text: `category: ${category}` },
          ...(category === "configuration" ? [{ type: "text", text: details.join(" ") }] : []),
        ],
      });
    }
  } finally {
    await client.close();
  }
  assert.deepEqual(stderr.trimEnd().split(/\r?\n/), expected);
});

test("routes valid MCP reads through the local API and sanitizes their results", { timeout: 15_000 }, async (t) => {
  const api = await mockApi(t);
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
  `, api.origin]);

  await client.readResource({ uri: resourceUri });
  for (const [name, args] of [[search, { query: " x " }], [latest, { animalId: 0 }]]) {
    const rejected = await client.callTool({ name, arguments: args }).catch((error) => {
      assert.match(error.message, /valid|argument/i);
      return { isError: true };
    });
    assert.equal(rejected.isError, true);
  }
  assert.deepEqual(api.requests, []);

  const animal = { id: 42, name: "Žuža", species: "DOG", breed: null };
  api.setReply(200, { animals: [{ ...animal, owner: { email: "private@example.invalid" }, microchipNumber: "123" }] });
  const found = await client.callTool({ name: search, arguments: { query: "  Žuža  " } });
  assert.ok(!found.isError, found.content[0]?.text);
  assert.deepEqual(found.structuredContent, { animals: [animal] });
  assert.deepEqual(JSON.parse(found.content[0].text), found.structuredContent);
  assert.equal(new URL(api.requests.at(-1), api.origin).searchParams.get("q"), "Žuža");
  api.setReply(200, { animals: [] });
  assert.deepEqual((await client.callTool({ name: search, arguments: { query: "Mu" } })).structuredContent,
    { animals: [] });

  for (const measurement of [{ id: 7, weightKg: "12.30", measuredOn: "2024-01-01" }, null]) {
    const body = { measurement, isOlderThan30Days: measurement !== null };
    api.setReply(200, body);
    assert.deepEqual((await client.callTool({ name: latest, arguments: { animalId: 42 } })).structuredContent, body);
  }

  const errors = [[401, /Prijava/], [403, /veterinarja/], [404, /ni bila najdena/]];
  for (const [status, message] of errors) {
    api.setReply(status, { message: "synthetic-password token=synthetic-secret private-internal-details" });
    const result = await client.callTool({ name: latest, arguments: { animalId: 42 } });
    assert.equal(result.isError, true);
    assert.match(result.content[0].text, message);
    assert.doesNotMatch(JSON.stringify(result), /synthetic-|private-internal/);
  }
});
