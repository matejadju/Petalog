const { execFileSync } = require("node:child_process");
const { findPublication, writePublication } = require("./pr-report-comment.cjs");

const marker = "<!-- petalog-megalinter-summary -->";
const archiveLimit = 16 * 1024 * 1024;
const entries = {
  changed: "changed/mega-linter-report.json",
  repository: "repository/mega-linter-report.json",
  semgrep: "repository/semgrep.json",
  agent: "agent/findings.json",
  trivy: "trivy/comparison.json",
};
const changedLinters = [
  ["JAVASCRIPT_PRETTIER", "Prettier (JavaScript)"],
  ["TYPESCRIPT_PRETTIER", "Prettier (TypeScript)"],
  ["JSON_JSONLINT", "JSONLint"],
  ["YAML_YAMLLINT", "YAMLLint"],
  ["MARKDOWN_MARKDOWNLINT", "Markdownlint"],
  ["ACTION_ACTIONLINT", "Actionlint"],
];
const agentRules = {
  A1: "Prazni bloki catch",
  A2: "Nedokončane funkcije",
  A3: "Preskočeni ali izključni testi",
};
const labels = {
  passed: "✅ Uspešno",
  failed: "❌ Neuspešno",
  skipped: "Preskočeno",
  unknown: "⚠️ Ni potrjeno",
};

function readReports(archive) {
  if (
    !(Buffer.isBuffer(archive) || archive instanceof ArrayBuffer) ||
    archive.byteLength > archiveLimit
  )
    throw new Error("Invalid report archive size or type.");
  // Read only allowed entries in memory, with no extraction or import of artefact code.
  const json = execFileSync(
    process.platform === "win32" ? "python" : "python3",
    [
      "-I",
      "-c",
      `
import io, json, stat, sys, zipfile
with zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())) as archive:
    entries = archive.infolist()
    if len(entries) > 4096:
        raise ValueError()
    output = {}
    total = 0
    for key, name in json.loads(sys.argv[1]).items():
        matches = [entry for entry in entries if entry.filename == name]
        if not matches:
            continue
        if len(matches) != 1:
            raise ValueError()
        entry = matches[0]
        total += entry.file_size
        if (entry.file_size > 4194304 or total > 8388608
                or stat.S_ISLNK(entry.external_attr >> 16)
                or entry.compress_type not in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED)):
            raise ValueError()
        try:
            output[key] = archive.read(entry).decode("utf-8")
        except UnicodeDecodeError:
            continue
    sys.stdout.buffer.write(json.dumps(output, ensure_ascii=False).encode("utf-8"))
`,
      JSON.stringify(entries),
    ],
    {
      input: Buffer.from(archive),
      env: { PATH: process.env.PATH },
      stdio: ["pipe", "pipe", "ignore"],
      timeout: 5000,
      maxBuffer: archiveLimit,
    },
  );
  const reports = {};
  for (const [key, value] of Object.entries(JSON.parse(json.toString("utf8")))) {
    try {
      reports[key] = JSON.parse(value);
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
    }
  }
  return reports;
}

function linterStatus(report, key) {
  const rows = report?.linters;
  const identifier = (entry) =>
    entry?.linter_key ?? entry?.key ?? entry?.name ?? entry?.linter_name;
  const matches = Array.isArray(rows)
    ? rows.filter((entry) => identifier(entry) === key)
    : rows && Object.hasOwn(rows, key)
      ? [rows[key]]
      : [];
  if (
    matches.length === 0 &&
    Array.isArray(report?.skipped_linters) &&
    report.skipped_linters.some((item) => item === key || identifier(item) === key)
  )
    return "skipped";
  if (matches.length !== 1) return "unknown";
  const item = matches[0];
  if (item?.status === "skipped") return "skipped";
  if (
    !Number.isSafeInteger(item?.return_code) ||
    !Number.isSafeInteger(item?.number_errors) ||
    item.number_errors < 0
  )
    return "unknown";
  if (item.status === "error" || item.return_code !== 0 || item.number_errors > 0) return "failed";
  return item.status === "success" && item.number_errors === 0 ? "passed" : "unknown";
}

function semgrepStatus(report, repository, job) {
  const linter = linterStatus(repository, "REPOSITORY_SEMGREP");
  const step = job.steps?.find(({ name }) => name === "Require complete Semgrep results");
  if (linter === "failed" || step?.conclusion === "failure") return "failed";
  if (linter === "skipped" || step?.conclusion === "skipped") return "skipped";
  if (
    !Array.isArray(report?.results) ||
    !Array.isArray(report.errors) ||
    !Array.isArray(report.paths?.scanned) ||
    (Object.hasOwn(report, "skipped_rules") && !Array.isArray(report.skipped_rules))
  )
    return "unknown";
  if (report.results.length || report.errors.length || report.skipped_rules?.length)
    return "failed";
  return linter === "passed" && report.paths.scanned.length ? "passed" : "unknown";
}

function agentCounts(report) {
  if (
    !Number.isSafeInteger(report?.scanned) ||
    report.scanned < 0 ||
    !Array.isArray(report.findings)
  )
    return;
  const counts = { A1: 0, A2: 0, A3: 0 };
  for (const item of report.findings) {
    if (
      typeof item?.rule !== "string" ||
      !Object.hasOwn(counts, item.rule) ||
      typeof item.file !== "string" ||
      !item.file ||
      !Number.isSafeInteger(item.line) ||
      item.line < 1 ||
      report.scanned === 0
    )
      return;
    counts[item.rule]++;
  }
  return { counts, scanned: report.scanned };
}

function trivyCounts(report) {
  if (!["passed", "failed"].includes(report?.status)) return;
  const keys = ["added", "existing", "resolved", "worsened", "misconfigurations"];
  if (
    !keys.every(
      (key) =>
        Array.isArray(report[key]) &&
        report[key].every((item) => typeof item?.id === "string" && item.id),
    )
  )
    return;
  const counts = Object.fromEntries(keys.map((key) => [key, report[key].length]));
  const failed = counts.added + counts.worsened + counts.misconfigurations > 0;
  if ((report.status === "failed") !== failed) return;
  return counts;
}

function render(publication, reports, artifact) {
  const { run, repo, job, attempt } = publication;
  const trivy = trivyCounts(reports.trivy);
  const agent = agentCounts(reports.agent);
  const status =
    run.conclusion === "success"
      ? labels.passed
      : run.conclusion === "cancelled"
        ? "Prekinjeno"
        : labels.failed;
  const trivyStatus = trivy
    ? reports.trivy.status
    : reports.trivy?.status === "scan_error"
      ? "failed"
      : "unknown";
  const checks = [
    ...changedLinters.map(([key, title]) => [title, linterStatus(reports.changed, key)]),
    ["JSCPD (podvajanje kode)", linterStatus(reports.repository, "COPYPASTE_JSCPD")],
    ["Semgrep", semgrepStatus(reports.semgrep, reports.repository, job)],
    ["Trivy baseline", trivyStatus],
  ];
  const url = `${process.env.GITHUB_SERVER_URL}/${repo.owner}/${repo.repo}/actions/runs/${run.id}`;
  const links = [
    `[Izvedba](${url}/attempts/${attempt})`,
    artifact
      ? `[Celotni artefakti](${url}/artifacts/${artifact.id})`
      : `[Artefakti](${url}#artifacts)`,
  ];
  const lines = [
    marker,
    `<!-- run ${run.run_number} attempt ${run.run_attempt} -->`,
    `## MegaLinter · ${status}`,
    `Commit \`${run.head_sha.slice(0, 12)}\` · Poskus ${run.run_attempt}`,
    "",
  ];
  if (attempt !== run.run_attempt)
    lines.push(`MegaLinter je bil izveden v poskusu ${attempt}.`, "");
  if (checks.some(([, result]) => result === "unknown") || !agent)
    lines.push("Nekateri izvidi manjkajo ali niso veljavni. Prikazani so potrjeni podatki.", "");
  lines.push("| Preverjanje | Rezultat |", "| --- | --- |");
  for (const [title, result] of checks) lines.push(`| ${title} | ${labels[result]} |`);
  lines.push("", "| Agentno preverjanje | Rezultat | Ugotovitve |", "| --- | --- | ---: |");
  for (const [id, title] of Object.entries(agentRules)) {
    const count = agent?.counts[id];
    const result = !agent ? "unknown" : !agent.scanned ? "skipped" : count ? "failed" : "passed";
    lines.push(`| ${id} – ${title} | ${labels[result]} | ${count ?? "—"} |`);
  }
  lines.push(
    "",
    trivy
      ? `**Ranljivosti** · Nove ${trivy.added} · Obstoječe ${trivy.existing} · Odpravljene ${trivy.resolved} · ` +
          `Poslabšane ${trivy.worsened}`
      : "Števcev ranljivosti ni mogoče potrditi.",
    "Uspešen Trivy baseline potrjuje odsotnost novih ali poslabšanih ranljivosti. " +
      "Obstoječe ranljivosti so lahko še vedno prisotne.",
    "",
    links.join(" · "),
  );
  return lines.join("\n");
}

async function publish(github, context, core, decode = readReports) {
  const run = context.payload.workflow_run;
  if (run?.name !== "MegaLinter" || run.status !== "completed") return;
  const publication = await findPublication(
    github,
    context,
    core,
    ".github/workflows/megalinter.yml",
    "megalinter",
  );
  if (!publication) return;
  if (publication.job.status !== "completed") return;
  const { repo, runParams, attempt } = publication;
  const { actions } = github.rest;
  const files = await github.paginate(actions.listWorkflowRunArtifacts, {
    ...runParams,
    per_page: 100,
  });
  const candidates = files.filter((file) => file.name === `megalinter-${run.id}-${attempt}`);
  const candidate = candidates.length === 1 ? candidates[0] : undefined;
  const artifact =
    candidate?.expired === false && Number.isSafeInteger(candidate.id) && candidate.id > 0
      ? candidate
      : undefined;
  let reports = {};
  if (
    artifact &&
    Number.isSafeInteger(artifact.size_in_bytes) &&
    artifact.size_in_bytes > 0 &&
    artifact.size_in_bytes <= archiveLimit
  ) {
    try {
      const { data } = await actions.downloadArtifact({
        ...repo,
        artifact_id: artifact.id,
        archive_format: "zip",
      });
      reports = decode(data);
    } catch {
      core.warning("Could not read the MegaLinter report.");
    }
  }
  await writePublication(github, publication, marker, render(publication, reports, artifact));
}

module.exports = { publish, render, readReports };
