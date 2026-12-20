const { publishArchive } = require("./pr-report-comment.cjs");
const { readArchive } = require("./report-archive.cjs");

const marker = "<!-- petalog-agent-security-summary -->";
const archiveLimit = 256 * 1024;
const severities = ["critical", "high", "medium", "low", "info"];

function counts(report) {
  if (
    report?.version !== 1 ||
    !["passed", "failed"].includes(report.status) ||
    ![report.files, report.skills].every((count) => Number.isSafeInteger(count) && count >= 0) ||
    report.skills > report.files ||
    !Array.isArray(report.findings)
  )
    return;
  const total = { cisco: 0, local: 0, blocking: 0 };
  for (const finding of report.findings) {
    if (!["cisco", "local"].includes(finding?.source) || !severities.includes(finding.severity))
      return;
    if (finding.source === "local" && finding.severity !== "high") return;
    total[finding.source]++;
    if (["critical", "high"].includes(finding.severity)) total.blocking++;
  }
  if ((report.status === "failed") !== total.blocking > 0) return;
  return total;
}

function render(publication, reports, artifact) {
  const { run, repo, attempt } = publication;
  const report = reports.summary;
  const total = counts(report);
  const outcome =
    run.conclusion === "success"
      ? "✅ Uspešno"
      : run.conclusion === "cancelled"
        ? "Prekinjeno"
        : "❌ Neuspešno";
  const url = `${process.env.GITHUB_SERVER_URL}/${repo.owner}/${repo.repo}/actions/runs/${run.id}`;
  const details = total
    ? [
        `Pregledane datoteke: **${report.files}** · veščine: **${report.skills}**`,
        `Cisco Skill Scanner: **${total.cisco}** · lokalna pravila: **${total.local}** · blokirajoče ugotovitve: **${total.blocking}**`,
      ]
    : [
        report?.version === 1 && report?.status === "scan_error"
          ? "Statični pregled se ni uspešno zaključil."
          : "Izvid manjka ali ni veljaven. Ugotovitev ni mogoče potrditi.",
      ];
  return [
    marker,
    `<!-- run ${run.run_number} attempt ${run.run_attempt} -->`,
    `## Agent Security Scan · ${outcome}`,
    `Commit \`${run.head_sha.slice(0, 12)}\` · Poskus ${run.run_attempt}`,
    "",
    ...details,
    "",
    `[Izvedba](${url}/attempts/${attempt}) · ` +
      (artifact ? `[Artefakt](${url}/artifacts/${artifact.id})` : `[Artefakti](${url}#artifacts)`),
  ].join("\n");
}

function publish(
  github,
  context,
  core,
  decode = (archive) => readArchive(archive, { summary: "summary.json" }, archiveLimit),
) {
  return publishArchive(github, context, core, {
    workflow: "Agent Security Scan",
    workflowPath: ".github/workflows/agent-security.yml",
    job: "agent-security",
    prefix: "agent-security",
    archiveLimit,
    marker,
    render,
    decode,
  });
}

module.exports = { publish, render };
