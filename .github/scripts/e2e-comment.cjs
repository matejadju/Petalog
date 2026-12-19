const { execFileSync } = require("node:child_process");
const { findPublication, writePublication } = require("./pr-report-comment.cjs");

const marker = "<!-- petalog-ci-summary -->";
const tests = [
  ["E1", "Registracija in prijava", "e1-owner-session.spec.ts"],
  ["E2", "Dodajanje živali", "e2-add-animal.spec.ts"],
  ["E3", "Iskanje in alergije", "e3-search-allergies.spec.ts"],
  ["E4", "Zdravstveni zapis", "e4-medical-record.spec.ts"],
  ["E5", "Cepljenje", "e5-vaccination.spec.ts"],
];
const labels = new Map(
  Object.entries({
    passed: "✅ Uspešen",
    failed: "❌ Neuspešen",
    skipped: "Preskočen",
    timedOut: "Čas je potekel",
    interrupted: "Prekinjen",
    missing: "Manjka",
    duplicate: "Podvojen",
    "multiple-attempts": "Več poskusov",
    "not-run": "Ni izveden",
    "unexpected-pass": "Nepričakovan uspeh",
  }),
);

// Never extract files into the workspace. Bound both the archive and the decoded entry.
function readSummary(archive) {
  const input = Buffer.from(archive);
  if (input.length > 65536) throw new Error("Oversized report archive");
  const python = process.platform === "win32" ? "python" : "python3";
  const json = execFileSync(
    python,
    [
      "-I",
      "-c",
      `
import io, sys, zipfile
with zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())) as z:
    if z.namelist() != ["summary.json"]:
        raise ValueError()
    entry = z.getinfo("summary.json")
    if entry.file_size > 16384 or entry.compress_type not in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED):
        raise ValueError()
    sys.stdout.buffer.write(z.read("summary.json"))
`,
    ],
    {
      input,
      env: { PATH: process.env.PATH },
      stdio: ["pipe", "pipe", "ignore"],
      timeout: 5000,
      maxBuffer: 16384,
    },
  );
  return JSON.parse(json.toString("utf8"));
}

function validate(report) {
  if (report?.phase === "no-report" && report.status === "failed") return "no-report";
  if (
    !["tests", "before-tests"].includes(report?.phase) ||
    !["passed", "failed", "timedout", "interrupted"].includes(report.status) ||
    !Array.isArray(report.cases) ||
    report.cases.length !== tests.length
  )
    return "invalid";

  for (const [id, , file] of tests) {
    const item = report.cases.find((entry) => entry?.id === id);
    if (item?.file !== file || !labels.has(item.status)) return "invalid";
    if (
      item.durationMs !== undefined &&
      (!Number.isSafeInteger(item.durationMs) || item.durationMs < 0 || item.durationMs > 1200000)
    )
      return "invalid";
  }
  const passed = report.cases.filter((entry) => entry.status === "passed").length;
  if (report.passed !== passed || !Number.isSafeInteger(report.discovered) || report.discovered < 0)
    return "invalid";
  if (
    report.status === "passed" &&
    (report.phase !== "tests" || passed !== tests.length || report.discovered !== tests.length)
  )
    return "invalid";
  return report.phase;
}

function render(run, job, report, artifacts, repo) {
  const phase = validate(report);
  const attempt = job.run_attempt ?? run.run_attempt;
  const started = job.steps?.find((step) => step.name === "Run and verify E1–E5");
  const setupFailed =
    phase === "before-tests" ||
    started?.conclusion === "skipped" ||
    (phase === "no-report" && !started);
  const valid = phase === "tests" && !setupFailed;
  const success = job.conclusion === "success" && valid && report.status === "passed";
  const outcome = success
    ? "✅ Uspešno"
    : job.conclusion === "cancelled"
      ? "Prekinjeno"
      : job.conclusion === "success"
        ? "⚠️ Nepotrjeno"
        : "❌ Neuspešno";
  const url = `${process.env.GITHUB_SERVER_URL}/${repo.owner}/${repo.repo}/actions/runs/${run.id}`;
  const lines = [
    marker,
    `<!-- run ${run.run_number} attempt ${run.run_attempt} -->`,
    `## Playwright E2E · ${outcome}`,
    `Commit \`${run.head_sha.slice(0, 12)}\` · Poskus ${run.run_attempt}`,
    "",
  ];
  if (attempt !== run.run_attempt) lines.push(`E2E opravljeno v poskusu ${attempt}.`, "");
  if (setupFailed) lines.push("Priprava okolja se ni uspešno zaključila. Testi se niso začeli.");
  else if (!valid)
    lines.push("Poročilo manjka ali ni veljavno. Posameznih izidov ni mogoče potrditi.");
  else lines.push(`Uspešnih testov: **${report.passed}/5**`);
  lines.push("", "| Test | Rezultat | Trajanje |", "| --- | --- | ---: |");
  for (const [id, title] of tests) {
    const item = valid && report.cases.find((entry) => entry.id === id);
    const status = item ? labels.get(item.status) : setupFailed ? "Ni izveden" : "Ni podatka";
    const time = item && item.durationMs !== undefined ? `${item.durationMs} ms` : "—";
    lines.push(`| ${id} – ${title} | ${status} | ${time} |`);
  }
  const links = [`[Izvedba](${url}/attempts/${attempt})`, `[Artefakti](${url}#artifacts)`];
  for (const [label, artifact] of artifacts) {
    if (artifact) links.push(`[${label}](${url}/artifacts/${artifact.id})`);
  }
  return [...lines, "", links.join(" · ")].join("\n");
}

async function publish(github, context, core) {
  const publication = await findPublication(
    github,
    context,
    core,
    ".github/workflows/ci-cd.yml",
    "e2e",
  );
  if (!publication) return;
  const { run, repo, runParams, job, attempt } = publication;
  const { actions } = github.rest;
  const files = await github.paginate(actions.listWorkflowRunArtifacts, {
    ...runParams,
    per_page: 100,
  });
  const artifact = (type) =>
    files.find((file) => !file.expired && file.name === `e2e-${type}-${run.id}-${attempt}`);
  const summary = artifact("report");
  let report;
  if (summary && summary.size_in_bytes <= 65536) {
    try {
      const archive = await actions.downloadArtifact({
        ...repo,
        artifact_id: summary.id,
        archive_format: "zip",
      });
      report = readSummary(archive.data);
    } catch {
      core.warning("Could not read the E2E summary.");
    }
  }

  const body = render(
    run,
    job,
    report,
    [
      ["Poročilo JSON", summary],
      ["Videi", artifact("videos")],
    ],
    repo,
  );
  if (!(await writePublication(github, publication, marker, body))) return;
  if (validate(report) === "invalid") {
    const source = `run ${run.id} attempt ${attempt}`;
    core.setFailed(
      summary
        ? `Invalid E2E summary for ${source} (artifact ${summary.id}).`
        : `Missing E2E summary artifact for ${source}.`,
    );
  }
}

module.exports = { publish, render, validate, readSummary };
