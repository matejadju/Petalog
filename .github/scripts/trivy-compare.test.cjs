const assert = require("node:assert/strict");
const { test } = require("node:test");
const { compareReports } = require("./trivy-compare.cjs");

function finding(id, severity = "HIGH") {
  return { VulnerabilityID: id, Severity: severity, InstalledVersion: "1.0.0", PkgName: "example" };
}

function report(vulnerabilities = []) {
  return {
    SchemaVersion: 2,
    ArtifactType: "filesystem",
    Results: [
      ...["backend", "frontend", "mcp-server"].map((project) => ({
        Target: `${project}/package-lock.json`,
        Type: "npm",
        Packages: [{ Name: "example", Version: "1.0.0" }],
        ...(project === "backend" && { Vulnerabilities: vulnerabilities }),
      })),
      ...["backend", "frontend"].map((project) => ({
        Target: `${project}/Dockerfile`,
        Type: "dockerfile",
        Misconfigurations: [{ ID: "DS-0001", Status: "PASS", Severity: "HIGH" }],
      })),
    ],
  };
}

test("classifies new, known, resolved and worsened vulnerabilities", () => {
  const base = report([finding("known"), finding("resolved"), finding("worsened", "LOW")]);
  const head = report([finding("known"), finding("new", "LOW"), finding("worsened", "MEDIUM")]);
  const result = compareReports(base, head, "success");
  assert.equal(result.status, "failed");
  assert.deepEqual(
    result.added.map(({ id }) => id),
    ["new"],
  );
  assert.deepEqual(
    result.existing.map(({ id }) => id),
    ["known"],
  );
  assert.deepEqual(
    result.resolved.map(({ id }) => id),
    ["resolved"],
  );
  assert.deepEqual(
    result.worsened.map(({ id, severity, previousSeverity }) => [id, severity, previousSeverity]),
    [["worsened", "MEDIUM", "LOW"]],
  );
});

test("known and resolved vulnerabilities alone pass", () => {
  const base = report([finding("known"), finding("resolved")]);
  const result = compareReports(base, report([finding("known", "LOW")]), "success");
  assert.equal(result.status, "passed");
  assert.equal(result.existing.length, 1);
  assert.equal(result.resolved.length, 1);
});

test("a severity increase alone fails the gate", () => {
  const base = report([finding("known", "MEDIUM")]);
  const head = report([finding("known", "HIGH")]);
  assert.equal(compareReports(base, head, "success").status, "failed");
});

test("a vulnerability in another lockfile is new and duplicates keep maximum severity", () => {
  const base = report([finding("shared", "LOW")]);
  const head = report([finding("shared", "LOW"), finding("shared", "HIGH")]);
  head.Results[1].Vulnerabilities = [finding("shared")];
  const result = compareReports(base, head, "success");
  assert.equal(result.status, "failed");
  assert.deepEqual(
    result.added.map(({ target }) => target),
    ["frontend/package-lock.json"],
  );
  assert.deepEqual(
    result.worsened.map(({ severity }) => severity),
    ["HIGH"],
  );
});

test("a failed, skipped or incomplete scan cannot report success", () => {
  for (const outcome of ["failure", "skipped", undefined]) {
    assert.throws(() => compareReports(report(), report(), outcome), /did not complete/);
  }
  assert.throws(() => compareReports({}, report(), "success"), /Invalid Trivy filesystem report/);
  const partial = report();
  partial.Results[0].Packages = [];
  partial.Results.pop();
  assert.throws(
    () => compareReports(report(), partial, "success"),
    /backend\/package-lock\.json, frontend\/Dockerfile/,
  );
  assert.throws(
    () => compareReports(report(), report([finding("invalid", "TYPO")]), "success"),
    /Unknown Trivy severity/,
  );
});

test("misconfigurations stay blocking even if already present in the base", () => {
  const input = report();
  input.Results[3].Misconfigurations[0].Status = "FAIL";
  const result = compareReports(input, input, "success");
  assert.equal(result.status, "failed");
  assert.deepEqual(result.misconfigurations, [
    { target: "backend/Dockerfile", id: "DS-0001", severity: "HIGH" },
  ]);
});
