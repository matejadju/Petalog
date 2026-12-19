const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { test } = require("node:test");
const { publish, readReports } = require("./megalinter-comment.cjs");

process.env.GITHUB_SERVER_URL = "https://github.com";
const sha = "a".repeat(40);
const injected = "@everyone [private](https://example.invalid)";
const success = { status: "success", number_errors: 0, return_code: 0 };

function reports() {
  const keys = [
    "JAVASCRIPT_PRETTIER",
    "TYPESCRIPT_PRETTIER",
    "JSON_JSONLINT",
    "YAML_YAMLLINT",
    "MARKDOWN_MARKDOWNLINT",
    "ACTION_ACTIONLINT",
  ];
  return {
    changed: { linters: keys.map((name) => ({ name, ...success, message: injected })) },
    repository: { linters: { COPYPASTE_JSCPD: success, REPOSITORY_SEMGREP: success } },
    semgrep: { results: [], errors: [], paths: { scanned: [injected] } },
    agent: { scanned: 3, findings: [] },
    trivy: {
      status: "passed",
      added: [],
      existing: [{ id: injected }, { id: "GHSA-known" }],
      resolved: [{ id: "GHSA-resolved" }],
      worsened: [],
      misconfigurations: [],
    },
  };
}

function fixture() {
  const run = {
    id: 100,
    name: "MegaLinter",
    path: ".github/workflows/megalinter.yml",
    event: "pull_request",
    status: "completed",
    conclusion: "success",
    run_number: 7,
    run_attempt: 1,
    head_branch: "feature",
    head_sha: sha,
    repository: { id: 1 },
    head_repository: { id: 2, owner: { login: "fork" } },
    pull_requests: [],
  };
  const context = {
    repo: { owner: "owner", repo: "petalog" },
    payload: { workflow_run: run, repository: { id: 1 } },
  };
  const pr = {
    number: 6,
    state: "open",
    base: { ref: "main", repo: { id: 1 } },
    head: { ref: run.head_branch, sha, repo: { id: 2 } },
  };
  const jobs = [
    { name: "megalinter", run_id: 100, head_sha: sha, run_attempt: 1, status: "completed" },
  ];
  const files = [{ name: "megalinter-100-1", id: 11, expired: false, size_in_bytes: 4096 }];
  const writes = [];
  const downloads = [];
  const comments = [];
  const warnings = [];
  const core = {
    notice() {},
    warning: (message) => warnings.push(message),
    setFailed: assert.fail,
  };
  const github = {
    paginate: (method, params) => method(params),
    rest: {
      actions: {
        listJobsForWorkflowRun: ({ run_id, filter }) => {
          assert.equal(run_id, 100);
          assert.equal(filter, "all");
          return jobs;
        },
        getWorkflowRun: () => ({ data: run }),
        listWorkflowRunArtifacts: ({ run_id }) => {
          assert.equal(run_id, 100);
          return files;
        },
        downloadArtifact: ({ artifact_id }) => {
          downloads.push(artifact_id);
          return { data: Buffer.from("archive") };
        },
      },
      pulls: { list: () => [pr], get: () => ({ data: pr }) },
      issues: {
        listComments: () => comments,
        createComment: (params) => writes.push(params),
        updateComment: (params) => writes.push(params),
      },
    },
  };
  return {
    run,
    pr,
    github,
    jobs,
    files,
    comments,
    writes,
    downloads,
    warnings,
    publish: (decode = reports) => publish(github, context, core, decode),
  };
}

test("publishes nine checks and three agent rows for a successful fork PR without raw data", async () => {
  const { publish, writes } = fixture();
  await publish();
  assert.equal(writes[0].issue_number, 6);
  const { body } = writes[0];
  assert.match(body, /MegaLinter · ✅ Uspešno/);
  assert.equal(body.match(/\| ✅ Uspešno \|/g).length, 12);
  assert.match(body, /Nove 0 · Obstoječe 2 · Odpravljene 1 · Poslabšane 0/);
  assert.match(body, /Obstoječe ranljivosti so lahko še vedno prisotne/);
  assert.match(body, /runs\/100\/attempts\/1/);
  assert.match(body, /runs\/100\/artifacts\/11/);
  assert.doesNotMatch(body, /@everyone|example\.invalid|GHSA-/);
});

test("reads MegaLinter 10.2.0 rows even when project linters report zero files", async () => {
  const setup = fixture();
  setup.run.conclusion = "failure";
  await setup.publish(() => ({
    ...reports(),
    changed: {
      status: "error",
      return_code: 1,
      linters: [
        {
          descriptor_id: "ACTION",
          name: "ACTION_ACTIONLINT",
          linter_name: "actionlint",
          files_number: 3,
          is_active: true,
          ...success,
        },
        {
          descriptor_id: "JAVASCRIPT",
          name: "JAVASCRIPT_PRETTIER",
          linter_name: "prettier",
          files_number: 10,
          is_active: true,
          status: "error",
          return_code: 1,
          number_errors: 1,
          total_number_errors: 1,
          files: [injected],
          files_lint_results: [{ message: injected }],
        },
      ],
    },
    repository: {
      status: "success",
      return_code: 0,
      linters: [
        { descriptor_id: "COPYPASTE", name: "COPYPASTE_JSCPD", linter_name: "jscpd" },
        { descriptor_id: "REPOSITORY", name: "REPOSITORY_SEMGREP", linter_name: "semgrep" },
      ].map((row) => ({ ...row, ...success, files_number: 0, is_active: true })),
    },
  }));
  const { body } = setup.writes[0];
  assert.match(body, /MegaLinter · ❌ Neuspešno/);
  assert.match(body, /Actionlint \| ✅ Uspešno/);
  assert.match(body, /Prettier \(JavaScript\) \| ❌ Neuspešno/);
  assert.match(body, /JSCPD \(podvajanje kode\) \| ✅ Uspešno/);
  assert.match(body, /Semgrep \| ✅ Uspešno/);
  assert.doesNotMatch(body, /@everyone|example\.invalid/);
});

test("a failed run stays failed and reports safe failure details", async () => {
  const setup = fixture();
  setup.run.conclusion = "failure";
  await setup.publish(() => {
    const data = reports();
    data.semgrep.errors.push({ message: injected });
    data.agent.findings.push({ rule: "A2", file: injected, line: 42 });
    data.trivy.status = "failed";
    data.trivy.worsened.push({ id: injected });
    return data;
  });
  const { body } = setup.writes[0];
  assert.match(body, /MegaLinter · ❌ Neuspešno/);
  assert.match(body, /Semgrep \| ❌ Neuspešno/);
  assert.match(body, /Trivy baseline \| ❌ Neuspešno/);
  assert.match(body, /A2 .* \| ❌ Neuspešno \| 1/);
  assert.match(body, /Poslabšane 1/);
  assert.doesNotMatch(body, /@everyone|example\.invalid/);
});

test("partial rerun uses the verified job attempt and updates only the bot's comment", async () => {
  const setup = fixture();
  await setup.publish();
  const { body } = setup.writes[0];
  setup.comments.push(
    { id: 3, user: { login: "author", type: "User" }, body },
    { id: 9, user: { login: "github-actions[bot]", type: "Bot" }, body },
  );
  setup.run.run_attempt = 3;
  await setup.publish();
  assert.deepEqual(setup.downloads, [11, 11]);
  assert.equal(setup.writes[1].comment_id, 9);
  assert.match(setup.writes[1].body, /<!-- run 7 attempt 3 -->/);
  assert.match(setup.writes[1].body, /MegaLinter je bil izveden v poskusu 1/);

  setup.jobs.push({ ...setup.jobs[0], run_attempt: 3 });
  await setup.publish();
  assert.deepEqual(setup.downloads, [11, 11]);
  assert.match(setup.writes[2].body, /izvidi manjkajo/);
  assert.match(setup.writes[2].body, /attempts\/3/);
  setup.files.push({ ...setup.files[0], name: "megalinter-100-3", id: 13 });
  await setup.publish();
  assert.equal(setup.downloads.at(-1), 13);
});

test("invalid and oversized artifacts produce an unconfirmed summary", async () => {
  const setup = fixture();
  await setup.publish(() => {
    throw new Error(injected);
  });
  assert.match(setup.writes[0].body, /Ni potrjeno/);
  assert.doesNotMatch(setup.writes[0].body, /@everyone|example\.invalid/);
  assert.deepEqual(setup.warnings, ["Could not read the MegaLinter report."]);
  setup.files[0].size_in_bytes = 16 * 1024 * 1024 + 1;
  await setup.publish();
  assert.deepEqual(setup.downloads, [11]);
  setup.files[0].size_in_bytes = 4096;
  await setup.publish(() => ({
    agent: { scanned: 1, findings: [{ rule: injected }] },
    trivy: { ...reports().trivy, added: [{ id: injected }] },
  }));
  assert.deepEqual(setup.downloads, [11, 11]);
  assert.match(setup.writes[2].body, /Števcev ranljivosti ni mogoče potrditi/);
  assert.match(setup.writes[2].body, /A1 .* \| ⚠️ Ni potrjeno/);
});

test("ignores another workflow or repository, stale attempts and a changed PR head", async () => {
  const setup = fixture();
  setup.run.path = ".github/workflows/other.yml";
  await setup.publish();
  setup.run.path = ".github/workflows/megalinter.yml";
  setup.run.repository.id = 3;
  await setup.publish();
  setup.run.repository.id = 1;
  setup.pr.head.sha = "b".repeat(40);
  await setup.publish();
  setup.pr.head.sha = sha;
  setup.github.rest.actions.getWorkflowRun = () => ({ data: { ...setup.run, run_attempt: 2 } });
  await setup.publish();
  setup.github.rest.actions.getWorkflowRun = () => ({ data: setup.run });
  setup.comments.push({
    id: 9,
    user: { login: "github-actions[bot]", type: "Bot" },
    body: "<!-- petalog-megalinter-summary -->\n<!-- run 8 attempt 1 -->",
  });
  await setup.publish();
  assert.deepEqual(setup.writes, []);
});

const python = process.platform === "win32" ? "python" : "python3";
const pythonAvailable = spawnSync(python, ["--version"]).status === 0;
test("archive reader rejects invalid types and oversized downloads before decoding", () => {
  assert.throws(() => readReports("not bytes"), /size or type/);
  assert.throws(() => readReports(Buffer.alloc(16 * 1024 * 1024 + 1)), /size or type/);
});

test(
  "archive reader ignores other entries and rejects duplicate report paths",
  { skip: !pythonAvailable },
  () => {
    function zip(duplicate) {
      const result = spawnSync(python, [
        "-I",
        "-c",
        `
import io, sys, zipfile
buffer = io.BytesIO()
with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
    archive.writestr("agent/findings.json", '{"scanned": 1, "findings": []}')
    archive.writestr("../ignored.py", "ignored")
    if sys.argv[1] == "true":
        archive.writestr("agent/findings.json", "{}")
sys.stdout.buffer.write(buffer.getvalue())
`,
        String(duplicate),
      ]);
      assert.equal(result.status, 0);
      return result.stdout;
    }
    assert.deepEqual(readReports(zip(false)), { agent: { scanned: 1, findings: [] } });
    assert.throws(() => readReports(zip(true)));
  },
);
