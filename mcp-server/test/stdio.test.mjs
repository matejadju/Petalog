import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";

const entryPoint = fileURLToPath(new URL("../dist/index.js", import.meta.url));
const resourceUri = "petalog://model/weight-measurements";
const searchTool = "petalog_search_animals";
const latestTool = "petalog_get_latest_weight";
const writeTool = "petalog_record_weight";

test("the built server negotiates MCP over stdio", { timeout: 15_000 }, async () => {
  for (const exported of [McpServer, serveStdio, Client, StdioClientTransport]) {
    assert.equal(typeof exported, "function");
  }

  const client = new Client({ name: "petalog-stdio-test", version: "0.1.0" });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [entryPoint],
  });
  const protocolErrors = [];
  client.onerror = (error) => protocolErrors.push(error);

  try {
    await client.connect(transport);
    const server = client.getServerVersion();
    assert.equal(server?.name, "petalog-mcp-server");
    assert.equal(server?.version, "0.1.0");
    const protocolVersion = client.getNegotiatedProtocolVersion();
    assert.equal(protocolVersion, "2025-11-25");
    await client.ping();
    const { tools } = await client.listTools();
    const expected = [
      [searchTool, /Poišče živali/, true, { query: "string" }],
      [latestTool, /zadnjo meritev teže/, true, { animalId: "integer" }],
      [writeTool, /spremeni podatke/, false, {
        animalId: "integer", weightKg: "string", measuredOn: "string",
      }],
    ];
    assert.equal(tools.length, expected.length);
    for (const [name, description, readOnly, fields] of expected) {
      const tool = tools.find((entry) => entry.name === name);
      assert.ok(tool, name);
      assert.match(tool.description, description);
      assert.equal(tool.annotations.readOnlyHint, readOnly);
      assert.equal(tool.inputSchema.type, "object");
      assert.deepEqual(tool.inputSchema.required.toSorted(), Object.keys(fields).sort());
      assert.deepEqual(Object.fromEntries(
        Object.entries(tool.inputSchema.properties).map(([field, schema]) => [field, schema.type]),
      ), fields);
    }

    const { resources } = await client.listResources();
    assert.deepEqual(resources.map(({ uri, mimeType }) => [uri, mimeType]), [[resourceUri, "text/markdown"]]);
    const { contents } = await client.readResource({ uri: resourceUri });
    assert.equal(contents.length, 1);
    assert.equal(contents[0].uri, resourceUri);
    assert.equal(contents[0].mimeType, "text/markdown");
    assert.match(contents[0].text, /^# Petalog.*meritve teže/m);
    console.log(`Connected to ${server.name} ${server.version} using MCP ${protocolVersion}`);
  } finally {
    await client.close();
  }

  assert.deepEqual(protocolErrors, [], "stdout must contain only valid MCP messages");
});

test("the built stdio server calls only the synthetic REST API", { timeout: 15_000 }, async () => {
  const email = `stdio-${randomUUID()}@example.invalid`;
  const password = randomUUID();
  const token = randomUUID();
  const secrets = [email, password, token];
  const requests = [];
  const animal = { id: 42, name: "Sintetična žival", species: "DOG", breed: null };
  const measurement = { id: 71, weightKg: "12.30", measuredOn: "2024-01-01" };
  const weightsPath = "/api/animals/42/weight-measurements";
  const searchPath = "/api/animals/search?q=Sinteti%C4%8Dna+%C5%BEival";
  const http = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    requests.push(`${req.method} ${req.url}`);
    res.setHeader("Content-Type", "application/json");
    let data;
    if (req.method === "POST" && req.url === "/api/auth/login" &&
        body === JSON.stringify({ email, password }) && !req.headers.cookie) {
      res.setHeader("Set-Cookie", `token=${token}; HttpOnly; Path=/`);
      data = { user: { id: 8, role: "VETERINARIAN" } };
    } else if (req.headers.cookie !== `token=${token}`) {
      res.statusCode = 401;
      data = { message: secrets.join(" ") };
    } else if (req.method === "GET" && req.url === searchPath) {
      data = { animals: [{ ...animal, owner: { email }, microchipNumber: "123" }] };
    } else if (req.method === "GET" && req.url === `${weightsPath}/latest`) {
      data = { measurement, isOlderThan30Days: true };
    } else if (req.method === "POST" && req.url === weightsPath &&
        body === JSON.stringify({ weightKg: measurement.weightKg, measuredOn: measurement.measuredOn })) {
      res.statusCode = 201;
      data = { measurement };
    } else {
      res.statusCode = 404;
      data = { message: secrets.join(" ") };
    }
    res.end(JSON.stringify(data));
  });

  // The production entry point allows this exact origin. Never spawn the
  // server if binding fails, so a service already on port 3000 is untouched.
  await new Promise((resolve, reject) => {
    http.once("error", reject);
    http.listen({ host: "127.0.0.1", port: 3000, exclusive: true }, resolve);
  });
  const client = new Client({ name: "petalog-stdio-integration", version: "0.1.0" });
  const protocolErrors = [];
  client.onerror = (error) => protocolErrors.push(error);
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [entryPoint],
    env: {
      PETALOG_API_URL: "http://127.0.0.1:3000",
      PETALOG_MCP_EMAIL: email,
      PETALOG_MCP_PASSWORD: password,
      PETALOG_DEMO_ANIMAL_ID: "42",
    },
  });

  async function call(name, args) {
    const result = await client.callTool({ name, arguments: args });
    const serialized = JSON.stringify(result);
    assert.ok(secrets.every((secret) => !serialized.includes(secret)), "MCP result exposed test credentials");
    assert.ok(!serialized.includes("token="), "MCP result exposed a session cookie");
    return result;
  }

  try {
    await client.connect(transport);
    const input = { animalId: 42, weightKg: measurement.weightKg, measuredOn: measurement.measuredOn };
    for (const [name, args] of [[searchTool, { query: " x " }], [writeTool, { ...input, animalId: 41 }]]) {
      const result = await call(name, args).catch((error) => {
        assert.match(error.message, /valid|argument/i);
        assert.ok(secrets.every((secret) => !error.message.includes(secret)));
        return { isError: true };
      });
      assert.equal(result.isError, true);
    }
    assert.deepEqual(requests, []);

    for (const [name, args, expected] of [
      [searchTool, { query: "  Sintetična žival  " }, { animals: [animal] }],
      [latestTool, { animalId: 42 }, { measurement, isOlderThan30Days: true }],
      [writeTool, input, { measurement }],
      [writeTool, input, { measurement }],
    ]) {
      const result = await call(name, args);
      assert.ok(!result.isError, result.content[0]?.text);
      assert.deepEqual(result.structuredContent, expected);
    }
    const error = await call(latestTool, { animalId: 404 });
    assert.equal(error.isError, true);
    assert.match(error.content[0].text, /ni bila najdena/);
    assert.deepEqual(requests, [
      "POST /api/auth/login", `GET ${searchPath}`, `GET ${weightsPath}/latest`,
      `POST ${weightsPath}`, "GET /api/animals/404/weight-measurements/latest",
    ]);
  } finally {
    try {
      await client.close();
    } finally {
      await new Promise((resolve, reject) => {
        http.close((error) => error ? reject(error) : resolve());
        http.closeAllConnections();
      });
    }
  }
  assert.deepEqual(protocolErrors, [], "stdout must contain only valid MCP messages");
});
