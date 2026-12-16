import { execFileSync, fork } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";

function localEnvironment() {
  const env = {};
  for (const key of [
    "PATH",
    "SystemRoot",
    "TEMP",
    "TMP",
    "HOME",
    "USERPROFILE",
    "LOCALAPPDATA",
    "APPDATA",
  ]) {
    if (process.env[key]) env[key] = process.env[key];
  }
  return env;
}

function docker(args, env = localEnvironment()) {
  const host =
    process.platform === "win32" ? "npipe:////./pipe/docker_engine" : "unix:///var/run/docker.sock";
  try {
    return execFileSync("docker", ["--host", host, ...args], {
      env,
      encoding: "utf8",
      timeout: 30000,
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
  } catch {
    // Child process errors include raw stderr. Only propagate a fixed summary.
    throw new Error(
      `Docker ${args[0]} failed. Check Docker CLI, local engine permissions and postgres:16 image.`,
    );
  }
}

export function databaseUrl(binding, id, password) {
  const match = /^127\.0\.0\.1:(\d{1,5})$/.exec(binding);
  if (!match || Number(match[1]) < 1 || Number(match[1]) > 65535 || !/^[a-f0-9]{24}$/.test(id)) {
    throw new Error("Invalid isolated PostgreSQL target");
  }
  return `postgresql://e2e_${id}:${password}@${binding}/petalog_e2e_${id}`;
}

export default async function setup() {
  const id = randomBytes(12).toString("hex");
  const password = randomBytes(32).toString("hex");
  const user = `e2e_${id}`;
  const db = `petalog_e2e_${id}`;
  const container = docker(
    [
      "run",
      "--pull=never",
      "--rm",
      "-d",
      "--name",
      db,
      "--tmpfs",
      "/var/lib/postgresql/data",
      "-p",
      "127.0.0.1::5432",
      "-e",
      "POSTGRES_PASSWORD",
      "-e",
      `POSTGRES_USER=${user}`,
      "-e",
      `POSTGRES_DB=${db}`,
      "postgres:16",
    ],
    { ...localEnvironment(), POSTGRES_PASSWORD: password },
  );
  if (!/^[a-f0-9]{64}$/.test(container)) throw new Error("Invalid Docker container ID");

  let server;
  function cleanup() {
    server?.kill();
    delete process.env.PETALOG_E2E_PASSWORD;
    docker(["stop", "-t", "3", container]);
  }

  try {
    for (let attempt = 0; ; attempt++) {
      try {
        docker(["exec", container, "pg_isready", "-h", "127.0.0.1", "-U", user, "-d", db]);
        break;
      } catch {
        if (attempt >= 45) throw new Error("Isolated PostgreSQL did not become ready");
        await delay(1000);
      }
    }
    const binding = docker(["port", container, "5432/tcp"]);
    const login = randomBytes(20).toString("hex");
    server = fork(new URL("./server.mjs", import.meta.url), [], {
      execArgv: [],
      env: {
        ...localEnvironment(),
        NODE_ENV: "test",
        DATABASE_URL: databaseUrl(binding, id, password),
        JWT_SECRET: randomBytes(32).toString("hex"),
        PETALOG_E2E_PASSWORD: login,
      },
      silent: true,
    });
    // Do not forward database errors or connection details to CI logs.
    server.stdout.resume();
    server.stderr.resume();
    const [result] = await Promise.race([
      once(server, "message", { signal: AbortSignal.timeout(90000) }),
      once(server, "exit"),
    ]);
    if (result !== "ready")
      throw new Error(
        `E2E setup failed at stage: ${typeof result === "string" ? result : "server startup"}`,
      );
    process.env.PETALOG_E2E_PASSWORD = login;
    return cleanup;
  } catch (error) {
    cleanup();
    throw error;
  }
}
