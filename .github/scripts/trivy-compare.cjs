const { readFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");

const severityOrder = ["UNKNOWN", "LOW", "MEDIUM", "HIGH", "CRITICAL"];
const npmTargets = ["frontend", "backend", "mcp-server"].map((dir) => `${dir}/package-lock.json`);
const dockerTargets = ["frontend/Dockerfile", "backend/Dockerfile"];

function readFindings(report) {
  if (
    report?.SchemaVersion !== 2 ||
    report.ArtifactType !== "filesystem" ||
    !Array.isArray(report.Results)
  ) {
    throw new Error("Invalid Trivy filesystem report.");
  }

  const npmScanned = new Set();
  const dockerScanned = new Set();
  const vulnerabilities = new Map();
  const misconfigurations = [];
  for (const result of report.Results) {
    const target = result?.Target;
    if (typeof target !== "string" || !target) throw new Error("Invalid Trivy target.");
    if (
      [result.Vulnerabilities, result.Misconfigurations].some(
        (items) => items !== undefined && !Array.isArray(items),
      )
    ) {
      throw new Error("Invalid Trivy findings list.");
    }
    if (result.Type === "npm" && Array.isArray(result.Packages) && result.Packages.length > 0) {
      npmScanned.add(target);
    }

    for (const item of result.Vulnerabilities ?? []) {
      const {
        VulnerabilityID: id,
        PkgName: pkg,
        InstalledVersion: version,
        Severity: severity,
      } = item;
      if (![id, pkg, version].every((value) => typeof value === "string" && value)) {
        throw new Error("Incomplete Trivy vulnerability.");
      }
      const rank = severityOrder.indexOf(severity);
      if (rank < 0) throw new Error("Unknown Trivy severity value.");
      const key = JSON.stringify([target, pkg, version, id]);
      const previous = vulnerabilities.get(key);
      if (!previous || rank > severityOrder.indexOf(previous.severity)) {
        vulnerabilities.set(key, { target, pkg, version, id, severity });
      }
    }

    for (const item of result.Misconfigurations ?? []) {
      if (!["PASS", "FAIL", "EXCEPTION"].includes(item.Status) || !item.ID) {
        throw new Error("Invalid Trivy misconfiguration result.");
      }
      dockerScanned.add(target);
      if (item.Status === "FAIL") {
        misconfigurations.push({ target, id: item.ID, severity: item.Severity });
      }
    }
  }
  const missing = [
    ...npmTargets.filter((target) => !npmScanned.has(target)),
    ...dockerTargets.filter((target) => !dockerScanned.has(target)),
  ];
  if (missing.length) throw new Error(`Missing Trivy coverage for ${missing.join(", ")}.`);
  return { vulnerabilities, misconfigurations };
}

function compareReports(baseReport, headReport, scanOutcome) {
  if (scanOutcome !== "success") throw new Error("Trivy scanning did not complete successfully.");
  const base = readFindings(baseReport);
  const head = readFindings(headReport);
  const added = [];
  const existing = [];
  const resolved = [];
  const worsened = [];
  for (const [key, finding] of head.vulnerabilities) {
    const previous = base.vulnerabilities.get(key);
    if (!previous) added.push(finding);
    else if (severityOrder.indexOf(finding.severity) > severityOrder.indexOf(previous.severity)) {
      worsened.push({ ...finding, previousSeverity: previous.severity });
    } else existing.push(finding);
  }
  for (const [key, finding] of base.vulnerabilities) {
    if (!head.vulnerabilities.has(key)) resolved.push(finding);
  }
  // Keep the existing policy: every PR misconfiguration is blocking.
  const misconfigurations = head.misconfigurations;
  const status = added.length || worsened.length || misconfigurations.length ? "failed" : "passed";
  return { status, added, existing, resolved, worsened, misconfigurations };
}

if (require.main === module) {
  const [directory, scanOutcome] = process.argv.slice(2);
  const read = (file) => JSON.parse(readFileSync(join(directory, file), "utf8"));
  let comparison;
  try {
    if (scanOutcome !== "success") throw new Error("Trivy scanning did not complete successfully.");
    comparison = compareReports(read("base.json"), read("head.json"), scanOutcome);
    console.log(
      `Trivy: ${comparison.added.length} new, ${comparison.existing.length} existing, ` +
        `${comparison.resolved.length} resolved, ${comparison.worsened.length} worsened; ` +
        `${comparison.misconfigurations.length} blocking misconfigurations.`,
    );
  } catch (error) {
    comparison = { status: "scan_error", error: error.message };
    console.error("Trivy comparison failed. See comparison.json and the scan step.");
  }
  writeFileSync(join(directory, "comparison.json"), JSON.stringify(comparison, null, 2) + "\n");
  if (comparison.status !== "passed") process.exitCode = 1;
}

module.exports = { compareReports };
