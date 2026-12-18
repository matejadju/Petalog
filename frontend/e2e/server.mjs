import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { createServer } from "vite";
import { validateTarget } from "./target.mjs";

const frontend = fileURLToPath(new URL("../", import.meta.url));
const backend = fileURLToPath(new URL("../../backend/", import.meta.url));
const requireBackend = createRequire(join(backend, "package.json"));

function migrationFailure(error) {
  // Only return known codes and fixed labels. CLI output can contain credentials.
  const output = String(error.stderr ?? "") + "\n" + String(error.stdout ?? "");
  const code = output.match(/\bP[1-5]\d{3}\b/)?.[0];
  if (code) {
    const sql = output.match(/Database error code:\s*([A-Z0-9]{5})\b/)?.[1];
    return sql ? `${code}, SQLSTATE ${sql}` : code;
  }
  for (const reason of ["ENOENT", "EACCES", "EPERM", "EBUSY", "ETIMEDOUT", "MODULE_NOT_FOUND"]) {
    if (error.code === reason || output.includes(reason)) return reason;
  }
  if (/schema engine error/i.test(output)) return "schema engine error";
  if (/schema.prisma/i.test(output) && /could not load|not found/i.test(output))
    return "schema unavailable";
  return Number.isInteger(error.status) ? `exit ${error.status}` : "unknown failure";
}

function migrate() {
  stage = "migrations (temporary directory)";
  const cwd = mkdtempSync(join(tmpdir(), "petalog-e2e-"));
  try {
    for (const name of ["schema.prisma", "migrations"]) {
      stage = `migrations (copy ${name})`;
      cpSync(join(backend, "prisma", name), join(cwd, name), { recursive: true });
    }
    stage = "migrations (prisma migrate deploy)";
    execFileSync(
      process.execPath,
      [
        join(backend, "node_modules/prisma/build/index.js"),
        "migrate",
        "deploy",
        "--schema",
        "schema.prisma",
      ],
      {
        cwd,
        timeout: 45000,
        stdio: "pipe",
      },
    );
    stage = "migrations (cleanup)";
  } finally {
    rmSync(cwd, { recursive: true, force: true, maxRetries: 3 });
  }
}

async function seed(prisma) {
  const passwordHash = await requireBackend("bcrypt").hash(process.env.PETALOG_E2E_PASSWORD, 10);
  const account = (name, role) =>
    prisma.user.create({
      data: {
        email: `${name}@example.test`,
        firstName: name,
        lastName: "Petalog",
        role,
        passwordHash,
      },
    });
  const vet = await account("vet", "VETERINARIAN");
  await account("empty", "OWNER");
  const owner = await account("owner", "OWNER");
  const patients = await account("patients", "OWNER");
  for (const name of ["Bela", "Luna", "Lunko", "Reks", "Pika"]) {
    const animal = await prisma.animal.create({
      data: {
        ownerId: ["Reks", "Pika"].includes(name) ? patients.id : owner.id,
        name,
        species: "DOG",
        sex: "UNKNOWN",
      },
    });
    if (name === "Luna") {
      await prisma.allergy.create({
        data: { animalId: animal.id, allergen: "Cvetni prah", recordedById: vet.id },
      });
    }
  }
  await prisma.vaccine.create({
    data: { name: "Testno cepivo", species: "DOG", intervalMonths: 12 },
  });
}

if (!process.send || process.env.NODE_ENV !== "test")
  throw new Error("Run via Playwright setup only");
process.on("disconnect", () => process.exit(0));
let stage = "database identity";
try {
  const target = validateTarget(process.env.DATABASE_URL);
  const { prisma } = await import("../../backend/dist/src/lib/prisma.js");
  const [identity] = await prisma.$queryRaw`SELECT current_database() AS db, current_user AS usr`;
  if (identity.db !== target.pathname.slice(1) || identity.usr !== target.username)
    throw new Error();

  stage = "migrations";
  migrate();
  stage = "synthetic data";
  await seed(prisma);

  stage = "Express";
  const { app } = await import("../../backend/dist/src/app.js");
  const api = app.listen(0, "127.0.0.1");
  await once(api, "listening");
  process.env.API_PROXY_TARGET = `http://127.0.0.1:${api.address().port}`;
  stage = "Vite";
  const vite = await createServer({
    root: frontend,
    envFile: false,
    server: { host: "127.0.0.1", port: 15173, strictPort: true },
  });
  await vite.listen();
  stage = "health";
  const base = "http://127.0.0.1:15173";
  // Test-only loopback GET without credentials or redirects.
  // nosemgrep: typescript.react.security.react-insecure-request.react-insecure-request
  const health = await fetch(base + "/api/health", {
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
  if (!health.ok || (await health.json()).database !== "ok") throw new Error();
  // Test-only loopback GET without credentials or redirects.
  // nosemgrep: typescript.react.security.react-insecure-request.react-insecure-request
  const page = await fetch(base, { redirect: "error", signal: AbortSignal.timeout(5000) });
  if (!page.ok || !(await page.text()).includes('id="root"')) throw new Error();
  process.send("ready");
} catch (error) {
  if (stage.startsWith("migrations")) stage += `: ${migrationFailure(error)}`;
  process.send(stage, () => process.exit(1));
}
