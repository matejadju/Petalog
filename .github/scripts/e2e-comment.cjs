const { execFileSync } = require("node:child_process");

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
  const links = [
    `[Izvedba](${url}/attempts/${attempt})`,
    `[Artefakti](${url}#artifacts)`,
  ];
  for (const [label, artifact] of artifacts) {
    if (artifact) links.push(`[${label}](${url}/artifacts/${artifact.id})`);
  }
  return [...lines, "", links.join(" · ")].join("\n");
}

async function publish(github, context, core) {
  const run = context.payload.workflow_run;
  const repo = context.repo;
  const { actions, pulls, issues } = github.rest;
  if (
    run.event !== "pull_request" ||
    run.path !== ".github/workflows/ci-cd.yml" ||
    run.repository.id !== context.payload.repository.id ||
    !run.head_repository ||
    !/^[a-f0-9]{40}$/.test(run.head_sha)
  )
    return;

  // Fork runs can have an empty pull_requests array. Never take the PR number from an artifact.
  const matches = (pr) =>
    pr.state === "open" &&
    pr.base.ref === "main" &&
    pr.base.repo.id === run.repository.id &&
    pr.head.repo?.id === run.head_repository.id &&
    pr.head.ref === run.head_branch &&
    pr.head.sha === run.head_sha;
  const candidates = await github.paginate(pulls.list, {
    ...repo,
    state: "open",
    base: "main",
    head: `${run.head_repository.owner.login}:${run.head_branch}`,
    per_page: 100,
  });
  const targets = candidates.filter(matches);
  if (targets.length !== 1) return core.notice("No unique current PR for this run.");
  const number = targets[0].number;
  if (run.pull_requests?.length && !run.pull_requests.some((pr) => pr.number === number)) return;

  const runParams = { ...repo, run_id: run.id };
  const jobs = await github.paginate(actions.listJobsForWorkflowRun, {
    ...runParams,
    filter: "all",
    per_page: 100,
  });
  const e2e = jobs.filter((job) => job.name === "e2e");
  if (
    e2e.some(
      (job) =>
        job.run_id !== run.id ||
        job.head_sha !== run.head_sha ||
        !Number.isSafeInteger(job.run_attempt) ||
        job.run_attempt < 1,
    )
  )
    return core.notice("Could not verify E2E job attempt.");
  // Partial reruns can retain an E2E job from an earlier workflow attempt.
  const eligible = e2e.filter((job) => job.run_attempt <= run.run_attempt);
  const attempt = Math.max(0, ...eligible.map((job) => job.run_attempt));
  const latest = eligible.filter((job) => job.run_attempt === attempt);
  if (latest.length !== 1) return core.notice("No unique E2E job for this attempt.");
  const [job] = latest;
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

  const comments = await github.paginate(issues.listComments, {
    ...repo,
    issue_number: number,
    per_page: 100,
  });
  const previous = comments.find(
    (comment) =>
      comment.user?.login === "github-actions[bot]" &&
      comment.user.type === "Bot" &&
      comment.body?.startsWith(marker),
  );
  const orderPattern = new RegExp("<!-- run (\\d+) attempt (\\d+) -->");
  const order = previous ? previous.body.match(orderPattern) : undefined;
  if (
    order &&
    (+order[1] > run.run_number || (+order[1] === run.run_number && +order[2] > run.run_attempt))
  )
    return;

  const current = await actions.getWorkflowRun(runParams);
  if (
    current.data.path !== run.path ||
    current.data.head_sha !== run.head_sha ||
    current.data.run_attempt !== run.run_attempt ||
    !matches((await pulls.get({ ...repo, pull_number: number })).data)
  )
    return;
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
  if (previous) await issues.updateComment({ ...repo, comment_id: previous.id, body });
  else await issues.createComment({ ...repo, issue_number: number, body });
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
