const { test } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { publish, render, validate, readSummary } = require("./e2e-comment.cjs");

process.env.GITHUB_SERVER_URL = "https://github.com";
const repo = { owner: "example", repo: "petalog" };
const run = {
  id: 100,
  event: "pull_request",
  path: ".github/workflows/ci-cd.yml",
  run_number: 7,
  run_attempt: 2,
  head_branch: "feature",
  head_sha: "a".repeat(40),
  repository: { id: 1 },
  head_repository: { id: 2, owner: { login: "fork" } },
  pull_requests: [],
};
const report = {
  phase: "tests",
  status: "passed",
  discovered: 5,
  passed: 5,
  cases: ["owner-session", "add-animal", "search-allergies", "medical-record", "vaccination"].map(
    (name, i) => ({
      id: "E" + (i + 1),
      file: `e${i + 1}-${name}.spec.ts`,
      status: "passed",
      durationMs: 42,
    }),
  ),
};

function archive(data, name = "summary.json") {
  return execFileSync(
    process.platform === "win32" ? "python" : "python3",
    [
      "-I",
      "-c",
      `
import sys, io, zipfile
buffer = io.BytesIO()
with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as z:
    z.writestr(sys.argv[1], sys.stdin.buffer.read())
sys.stdout.buffer.write(buffer.getvalue())
`,
      name,
    ],
    { input: JSON.stringify(data) },
  );
}

test("five rows, durations, trusted links and no raw data", () => {
  const body = render(
    run,
    { conclusion: "success" },
    { ...report, error: "PRIVATE" },
    [["Videi", { id: 98 }]],
    repo,
  );
  assert.match(body, /Uspešno/);
  assert.match(body, /5\/5/);
  assert.equal(body.match(/42 ms/g).length, 5);
  assert.match(body, /runs\/100\/attempts\/2/);
  assert.match(body, /artifacts\/98/);
  assert.doesNotMatch(body, /PRIVATE/);
  assert.match(render(run, { conclusion: "failure" }, report, [], repo), /Neuspešno/);
});

test("setup failure, invalid report and unknown fields cannot inject text", () => {
  const job = { conclusion: "failure" };
  const before = render(
    run,
    job,
    {
      ...report,
      phase: "before-tests",
      status: "failed",
      passed: 0,
      cases: report.cases.map((item) => ({ ...item, status: "missing" })),
    },
    [],
    repo,
  );
  assert.match(before, /Priprava okolja/);
  assert.equal(before.match(/Ni izveden/g).length, 5);
  assert.match(
    render(
      run,
      { ...job, steps: [{ name: "Run and verify E1–E5", conclusion: "skipped" }] },
      undefined,
      [],
      repo,
    ),
    /Priprava okolja/,
  );
  for (const field of [
    { id: "E2" },
    { status: "PRIVATE" },
    { file: "PRIVATE" },
    { durationMs: "PRIVATE" },
  ]) {
    const bad = structuredClone(report);
    Object.assign(bad.cases[0], field);
    assert.equal(validate(bad), "invalid");
    assert.doesNotMatch(render(run, job, bad, [], repo), /PRIVATE|Uspešno/);
  }
});

test("archive must contain only a bounded summary.json", () => {
  assert.deepEqual(readSummary(archive(report)), report);
  assert.throws(() => readSummary(archive(report, "../summary.json")));
  assert.throws(() => readSummary(archive("x".repeat(17000))));
  assert.throws(() => readSummary(Buffer.from("not a zip")));
});

test("fork fallback, create, update on failure, ignore stale and unrelated runs", async () => {
  const pr = {
    number: 6,
    state: "open",
    base: { ref: "main", repo: { id: 1 } },
    head: { ref: run.head_branch, sha: run.head_sha, repo: { id: 2 } },
  };
  const context = { repo, payload: { workflow_run: run, repository: run.repository } };
  const job = { name: "e2e", conclusion: "success" };
  const comments = [
    { user: { login: "someone", type: "User" }, body: "<!-- petalog-ci-summary -->" },
  ];
  const writes = [];
  const data = structuredClone(report);
  const github = {
    paginate: async (method, params) => method(params),
    rest: {
      actions: {
        getWorkflowRun: async () => ({ data: run }),
        listJobsForWorkflowRunAttempt: () => [job],
        listWorkflowRunArtifacts: () => [{ name: "e2e-report-100-2", id: 12, size_in_bytes: 512 }],
        downloadArtifact: () => ({ data: archive(data) }),
      },
      pulls: { list: () => [pr], get: () => ({ data: pr }) },
      issues: {
        listComments: () => comments,
        createComment: (p) => writes.push(p),
        updateComment: (p) => writes.push(p),
      },
    },
  };
  const publishRun = () => publish(github, context, { notice: () => {} });
  await publishRun();
  assert.equal(writes[0].issue_number, 6);
  assert.match(writes[0].body, /5\/5/);
  comments.push({
    id: 9,
    user: { login: "github-actions[bot]", type: "Bot" },
    body: writes[0].body,
  });
  job.conclusion = "failure";
  data.status = "failed";
  data.passed = 4;
  data.cases[2].status = "failed";
  await publishRun();
  assert.equal(writes[1].comment_id, 9);
  assert.match(writes[1].body, /E3 .*❌ Neuspešen/);
  assert.match(writes[1].body, /4\/5/);
  comments[1].body = comments[1].body.replace("run 7", "run 8");
  await publishRun();
  comments[1].body = writes[0].body;
  pr.head.sha = "b".repeat(40);
  await publishRun();
  pr.head.sha = run.head_sha;
  context.payload.workflow_run = { ...run, event: "push" };
  await publishRun();
  assert.equal(writes.length, 2);
});
