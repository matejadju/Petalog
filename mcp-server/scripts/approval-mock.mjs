import { randomUUID } from "node:crypto";
import { createServer } from "node:http";

const origin = "http://127.0.0.1:3000";
const { PETALOG_API_URL: apiUrl, PETALOG_MCP_EMAIL: email, PETALOG_MCP_PASSWORD: password,
  PETALOG_DEMO_ANIMAL_ID: demoAnimalId } = process.env;
if (apiUrl !== origin || !/^approval-[a-f0-9]{32}@example\.invalid$/.test(email ?? "") ||
    !/^[a-f0-9]{32}$/.test(password ?? "") || demoAnimalId !== "42") {
  throw new Error("Nadomestek zahteva sintetično okolje za preizkus potrjevanja.");
}

const cookie = `token=${randomUUID()}`;
const user = { user: { id: 8, role: "VETERINARIAN" } };
const animal = { id: 42, name: "Sintetična žival", species: "DOG", breed: null };
const weightsPath = "/api/animals/42/weight-measurements";
let postCount = 0;
let measurement = null;

function respond(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(data));
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, origin);
  const login = req.method === "POST" && url.pathname === "/api/auth/login";
  const write = req.method === "POST" && url.pathname === weightsPath;
  if (write) console.log(`POST_COUNT=${++postCount}`);
  try {
    if (login || write) {
      let raw = "";
      for await (const chunk of req) raw += chunk;
      const body = JSON.parse(raw);
      if (login && body.email === email && body.password === password) {
        res.setHeader("Set-Cookie", `${cookie}; HttpOnly; Path=/`);
        console.log("SYNTHETIC_LOGIN=OK");
        return respond(res, 200, user);
      }
      if (write && req.headers.cookie === cookie &&
          body.weightKg === "12.30" && body.measuredOn === "2024-01-01") {
        measurement = { id: 71, weightKg: body.weightKg, measuredOn: body.measuredOn };
        return respond(res, 201, { measurement });
      }
      return respond(res, login ? 401 : 400, {});
    }

    if (req.headers.cookie !== cookie) return respond(res, 401, {});
    if (req.method === "GET" && url.pathname === "/api/auth/me") return respond(res, 200, user);
    if (req.method === "GET" && url.pathname === "/api/animals/search") {
      return respond(res, 200, { animals: [animal] });
    }
    if (req.method === "GET" && url.pathname === `${weightsPath}/latest`) {
      return respond(res, 200, { measurement, isOlderThan30Days: measurement !== null });
    }
    return respond(res, 404, {});
  } catch {
    if (!res.headersSent) respond(res, 400, {});
    else res.destroy();
  }
});

server.listen({ host: "127.0.0.1", port: 3000, exclusive: true }, () => {
  console.log("APPROVAL_MOCK_READY POST_COUNT=0");
});
