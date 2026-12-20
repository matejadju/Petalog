async function findPublication(github, context, core, workflowPath, jobName) {
  const run = context.payload.workflow_run;
  const repo = context.repo;
  const { actions, pulls } = github.rest;
  if (
    run?.event !== "pull_request" ||
    run.path !== workflowPath ||
    !Number.isSafeInteger(run.repository?.id) ||
    run.repository?.id !== context.payload.repository?.id ||
    !Number.isSafeInteger(run.head_repository?.id) ||
    !/^[a-f0-9]{40}$/.test(run.head_sha) ||
    ![run.id, run.run_number, run.run_attempt].every((id) => Number.isSafeInteger(id) && id > 0)
  )
    return;

  // Fork events can omit pull_requests. Resolve the current PR using GitHub data.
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
  const named = jobs.filter((job) => job.name === jobName);
  if (
    named.some(
      (job) =>
        job.run_id !== run.id ||
        job.head_sha !== run.head_sha ||
        !Number.isSafeInteger(job.run_attempt) ||
        job.run_attempt < 1,
    )
  )
    return core.notice("Could not verify job attempt.");
  // A partial rerun may retain a job. Resolve its attempt before looking for artefacts.
  const eligible = named.filter((job) => job.run_attempt <= run.run_attempt);
  const attempt = eligible.reduce((latest, job) => Math.max(latest, job.run_attempt), 0);
  const latest = eligible.filter((job) => job.run_attempt === attempt);
  if (latest.length !== 1) return core.notice("No unique job for this attempt.");
  return { run, repo, number, runParams, matches, job: latest[0], attempt };
}

async function writePublication(github, publication, marker, body) {
  const { actions, pulls, issues } = github.rest;
  const { run, repo, number, runParams, matches } = publication;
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
  const order = previous?.body.match(/<!-- run (\d+) attempt (\d+) -->/);
  if (
    order &&
    (+order[1] > run.run_number || (+order[1] === run.run_number && +order[2] > run.run_attempt))
  )
    return false;

  const { data: current } = await actions.getWorkflowRun(runParams);
  if (
    current.id !== run.id ||
    current.path !== run.path ||
    current.name !== run.name ||
    current.event !== run.event ||
    current.repository?.id !== run.repository.id ||
    current.head_repository?.id !== run.head_repository.id ||
    current.head_branch !== run.head_branch ||
    current.head_sha !== run.head_sha ||
    current.run_attempt !== run.run_attempt ||
    current.status !== run.status ||
    current.conclusion !== run.conclusion ||
    !matches((await pulls.get({ ...repo, pull_number: number })).data)
  )
    return false;
  if (previous) await issues.updateComment({ ...repo, comment_id: previous.id, body });
  else await issues.createComment({ ...repo, issue_number: number, body });
  return true;
}

async function publishArchive(github, context, core, options) {
  const { workflow, workflowPath, job, prefix, archiveLimit, marker, render, decode } = options;
  const run = context.payload.workflow_run;
  if (run?.name !== workflow || run.status !== "completed") return;
  const publication = await findPublication(github, context, core, workflowPath, job);
  if (!publication) return;
  if (publication.job.status !== "completed") return;
  const { repo, runParams, attempt } = publication;
  const { actions } = github.rest;
  const files = await github.paginate(actions.listWorkflowRunArtifacts, {
    ...runParams,
    per_page: 100,
  });
  const candidates = files.filter((file) => file.name === `${prefix}-${run.id}-${attempt}`);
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
      core.warning(`Could not read the ${workflow} report.`);
    }
  }
  await writePublication(github, publication, marker, render(publication, reports, artifact));
}

module.exports = { findPublication, writePublication, publishArchive };
