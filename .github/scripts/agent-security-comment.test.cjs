const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join, matchesGlob } = require("node:path");
const { test } = require("node:test");
const { publish, render } = require("./agent-security-comment.cjs");

process.env.GITHUB_SERVER_URL = "https://github.com";
const root = join(__dirname, "../..");
const workflowPath = ".github/workflows/agent-security.yml";
const repo = { owner: "owner", repo: "petalog" };
const sha = "a".repeat(40);
const unsafe = "@everyone [private](https://example.invalid)";
const passed = { version: 1, status: "passed", files: 5, skills: 2, findings: [] };

test("workflow targets agent inputs and scanner changes, including deleted paths", () => {
  const source = readFileSync(join(root, workflowPath), "utf8");
  assert.match(source, /pull_request:\s+branches: \[main\]/);
  assert.match(source, /--network none --read-only/);
  assert.match(source, /cisco-ai-skill-scanner==2\.3\.3/);
  assert.match(source, /uses: actions\/upload-artifact@[a-f0-9]{40}/);
  const patterns = [...source.matchAll(/^      - '([^']+)'$/gm)].map((match) => match[1]);
  function triggers(path) {
    return patterns.some((pattern) => matchesGlob(path, pattern));
  }
  for (const path of [
    "AGENTS.md",
    ".agents/skills/removed/SKILL.md",
    ".codex/config.toml",
    ".mcp.json",
    ".codex/hooks/lint.cjs",
    ".codex/rules/git.rules",
    ".github/scripts/agent-security.py",
  ])
    assert.equal(triggers(path), true, path);
  for (const path of ["backend/src/app.ts", "frontend/e2e/example.spec.ts", "docs/spec.md"])
    assert.equal(triggers(path), false, path);
  const publisher = readFileSync(join(root, ".github/workflows/pr-report-comment.yml"), "utf8");
  assert.match(publisher, /workflows: \[[^\n]*"Agent Security Scan"/);
  assert.match(publisher, /ref: \$\{\{ github.sha \}\}/);
  assert.match(publisher, /pull-requests: write/);
});

test("comments show counts only and distinguish invalid reports and scanner errors", () => {
  const state = {
    repo,
    attempt: 1,
    run: { id: 8, head_sha: sha, run_attempt: 1, run_number: 4, conclusion: "failure" },
  };
  const failed = {
    ...passed,
    status: "failed",
    findings: [{ source: "local", severity: "high", path: unsafe, rule: unsafe }],
  };
  const body = render(state, { summary: failed }, { id: 9 });
  assert.match(body, /❌ Neuspešno/);
  assert.match(body, /blokirajoče ugotovitve: \*\*1\*\*/);
  assert.match(body, /artifacts\/9/);
  assert.doesNotMatch(body, /@everyone|example\.invalid/);
  for (const reports of [{}, { summary: { ...failed, status: "passed" } }])
    assert.match(render(state, reports), /Izvid manjka ali ni veljaven/);
  assert.match(
    render(state, { summary: { version: 1, status: "scan_error", error: unsafe } }),
    /pregled se ni uspešno zaključil/,
  );
});

test("reruns update the original Agent Security comment using the verified job attempt", async () => {
  const run = {
    repository: { id: 1 },
    head_repository: { id: 2, owner: { login: "fork" } },
    path: workflowPath,
    name: "Agent Security Scan",
    event: "pull_request",
    head_branch: "feature",
    status: "completed",
    conclusion: "success",
    id: 70,
    run_number: 5,
    run_attempt: 1,
    head_sha: sha,
  };
  const pr = {
    state: "open",
    number: 6,
    head: { ref: "feature", sha, repo: { id: 2 } },
    base: { ref: "main", repo: { id: 1 } },
  };
  const job = {
    name: "agent-security",
    status: "completed",
    run_id: 70,
    run_attempt: 1,
    head_sha: sha,
  };
  const comments = [];
  const downloads = [];
  const github = {
    paginate: (fn, input) => fn(input),
    rest: {
      actions: {
        getWorkflowRun: () => ({ data: run }),
        listWorkflowRunArtifacts: () => [
          { id: 5, name: "agent-security-70-1", expired: false, size_in_bytes: 90 },
        ],
        downloadArtifact: ({ artifact_id }) => {
          downloads.push(artifact_id);
          return { data: Buffer.from("fixture") };
        },
        listJobsForWorkflowRun: () => [job],
      },
      issues: {
        listComments: () => comments,
        createComment: ({ body }) =>
          comments.push({
            id: 9,
            user: { login: "github-actions[bot]", type: "Bot" },
            body,
          }),
        updateComment: ({ comment_id, body }) => {
          assert.equal(comment_id, 9);
          comments[0].body = body;
        },
      },
      pulls: { get: () => ({ data: pr }), list: () => [pr] },
    },
  };
  const context = { repo, payload: { repository: run.repository, workflow_run: run } };
  const core = { notice: assert.fail, warning: assert.fail };
  const post = () => publish(github, context, core, () => ({ summary: passed }));
  await post();
  run.run_attempt = 2;
  await post();
  assert.deepEqual(downloads, [5, 5]);
  assert.equal(comments.length, 1);
  assert.match(comments[0].body, /<!-- run 5 attempt 2 -->/);
  assert.match(comments[0].body, /\/attempts\/1/);
  job.run_attempt = 2;
  await post();
  assert.deepEqual(downloads, [5, 5]);
  assert.match(comments[0].body, /Izvid manjka ali ni veljaven/);
});
