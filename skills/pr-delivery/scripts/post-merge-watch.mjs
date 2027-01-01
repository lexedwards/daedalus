#!/usr/bin/env node
// Report how named GitHub Actions workflows ended for one merged revision.
// Uses the authenticated `gh` CLI as the forge client; Node standard library only.
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { EXIT, WatchError, ghFailure, parseSeconds, resolveRepo, runGh } from './pr-watch.mjs';

export const USAGE = `Usage: node post-merge-watch.mjs --sha <sha> --branch <name> [--repo <owner/name>] [--wait] [--appear-within <seconds>] [--interval <seconds>] [--timeout <seconds>] <workflow>[@<event>]...

Report how each named workflow ended for a merged revision.
Requires an authenticated GitHub CLI (gh) on PATH. Read-only: never writes to the forge.

Arguments:
  <workflow>[@<event>]  Workflow file name, such as release.yml, and the event expected to
                        start it. Required; repeat for more. Default event: push.

Options:
  --sha <sha>           Full merge commit SHA; pr-watch.mjs reports it as mergeSha. Required.
  --branch <name>       Branch the run belongs to, which pr-watch.mjs reports as base, or the
                        tag for a run that a tag or release starts. Required.
  --repo <owner/name>   Repository. Default: resolved by gh from the current directory.
  --wait                Re-check until a workflow is act or blocked, none is wait, or the timeout expires.
  --appear-within <s>   Seconds from the start of this command for a run to be created.
                        Default: 300. Use 0 when the run should already exist.
  --interval <seconds>  Seconds between checks with --wait. Default: 60.
  --timeout <seconds>   Seconds before the command gives up, including on a stalled
                        request. Default: 3600.
  -h, --help            Print this help and exit.

States and their verdicts:
  failed             act      The run failed, timed out, or could not start.
  cancelled          act      The run was cancelled, for example by a newer one.
  skipped            act      The whole run was skipped.
  absent             act      No matching run was created in the allowed time.
  unlinked           act      A workflow_run run finished, but GitHub does not say which run
                              started it. Confirm from its log that it handled this revision.
  pending            wait     The run is queued or in progress.
  not-created        wait     No matching run yet, within the allowed time.
  awaiting-approval  blocked  The run waits for a person, such as a deployment approval.
  successful         done     The run succeeded. Check skippedJobs for a job you expected to run.
The overall verdict is act, then wait, then blocked, then done.

Matching:
  A run must have this SHA, branch, and event. The newest match counts, at its latest attempt.
  A workflow_run run carries the default branch's latest commit, not the one that its upstream
  run used. It can belong to an older merge, and it does not match after a newer one.

Output:
  One JSON report on stdout: { repo, sha, branch, checkedAt, verdict, settled, workflows: [...] },
  plus { timedOut, polls } with --wait. settled is true when --wait would stop.
  Each finished workflow lists its failedJobs and skippedJobs.
  Errors go to stderr.

Exit status:
  0  Report printed; with --wait, a stop condition was reached.
  1  The forge query failed, for example an unknown workflow or a network error.
  2  Invalid usage.
  3  Timed out; the last report is printed if there is one.
  4  gh is not installed or not on PATH.
  5  gh is not authenticated.`;

const VERDICTS = {
  failed: 'act', cancelled: 'act', skipped: 'act', absent: 'act', unlinked: 'act',
  pending: 'wait', 'not-created': 'wait',
  'awaiting-approval': 'blocked',
  successful: 'done',
};
const CONCLUSIONS = {
  success: 'successful', neutral: 'successful', cancelled: 'cancelled', skipped: 'skipped', action_required: 'awaiting-approval',
};

export function parseArgs(argv) {
  const options = { repo: undefined, sha: undefined, branch: undefined, wait: false, appearWithin: 300, interval: 60, timeout: 3600, workflows: [], help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '-h' || arg === '--help') options.help = true;
    else if (arg === '--wait') options.wait = true;
    else if (arg === '--repo') {
      options.repo = argv[++index];
      if (!/^[\w.-]+\/[\w.-]+$/.test(options.repo ?? '')) {
        throw new WatchError('--repo needs a value of the form owner/name', EXIT.USAGE);
      }
    } else if (arg === '--sha') {
      options.sha = argv[++index];
      if (!/^[0-9a-f]{40}$/.test(options.sha ?? '')) throw new WatchError('--sha needs a full 40-character commit SHA', EXIT.USAGE);
    } else if (arg === '--branch') {
      options.branch = argv[++index];
      if (!options.branch || options.branch.startsWith('-')) throw new WatchError('--branch needs a branch or tag name', EXIT.USAGE);
    } else if (arg === '--appear-within') options.appearWithin = parseSeconds(arg, argv[++index]);
    else if (arg === '--interval') options.interval = parseSeconds(arg, argv[++index]);
    else if (arg === '--timeout') options.timeout = parseSeconds(arg, argv[++index]);
    else {
      const [, workflow, event = 'push'] = /^([\w.-]+\.ya?ml)(?:@([a-z_]+))?$/.exec(arg) ?? [];
      if (!workflow) throw new WatchError(`Unknown argument: ${arg}; name a workflow by its file, such as release.yml`, EXIT.USAGE);
      options.workflows.push({ workflow, event });
    }
  }
  if (options.help) return options;
  if (!options.sha) throw new WatchError('--sha is required', EXIT.USAGE);
  if (!options.branch) throw new WatchError('--branch is required', EXIT.USAGE);
  if (!options.workflows.length) throw new WatchError('At least one workflow file name is required', EXIT.USAGE);
  return options;
}

function stateOf(run, event, mayStillAppear) {
  if (!run) return mayStillAppear ? 'not-created' : 'absent';
  if (run.status === 'waiting') return 'awaiting-approval';
  if (run.status !== 'completed') return 'pending';
  if (event === 'workflow_run') return 'unlinked';
  return CONCLUSIONS[run.conclusion] ?? 'failed';
}

async function get(endpoint, subject, run, flags = []) {
  const result = await run(['api', ...flags, endpoint]);
  if (result.code !== 0) {
    throw ghFailure(result) ?? new WatchError(`Cannot read ${subject}: ${result.stderr.trim() || `exit ${result.code}`}`, EXIT.ERROR);
  }
  try {
    return JSON.parse(result.stdout);
  } catch {
    throw new WatchError(`Cannot read ${subject}: the response is not JSON`, EXIT.ERROR);
  }
}

async function checkWorkflow({ workflow, event }, { repo, sha, branch, mayStillAppear, run }) {
  const query = new URLSearchParams({ head_sha: sha, branch, event, per_page: '100' });
  const { workflow_runs: runs } = await get(`repos/${repo}/actions/workflows/${workflow}/runs?${query}`, `runs of ${workflow}`, run);
  const latest = runs.toSorted((a, b) => b.run_number - a.run_number)[0];
  const state = stateOf(latest, event, mayStillAppear);
  const result = { workflow, event, state, verdict: VERDICTS[state] };
  if (!latest) return result;

  Object.assign(result, { runId: latest.id, attempt: latest.run_attempt, url: latest.html_url, conclusion: latest.conclusion });
  if (latest.status !== 'completed') return result;
  const pages = await get(`repos/${repo}/actions/runs/${latest.id}/jobs?per_page=100`, `jobs of ${workflow}`, run, ['--paginate', '--slurp']);
  const jobs = pages.flatMap((page) => page.jobs);
  const named = (conclusions) => jobs.filter((job) => conclusions.includes(job.conclusion)).map((job) => job.name);
  return { ...result, failedJobs: named(['failure', 'timed_out']), skippedJobs: named(['skipped']) };
}

export async function watch(options, { run: request = runGh, sleep = defaultSleep, clock = () => Date.now() } = {}) {
  const signal = AbortSignal.timeout(options.timeout * 1000);
  const run = (args) => request(args, { signal });
  let last;
  try {
    return await poll(options, { run, sleep, clock, onReport: (report) => { last = report; } });
  } catch (error) {
    if (!signal.aborted) throw error;
    if (!last) throw new WatchError('timed out before the first report', EXIT.TIMEOUT);
    return { report: { ...last, timedOut: true }, exitCode: EXIT.TIMEOUT };
  }
}

async function poll(options, { run, sleep, clock, onReport }) {
  const repo = options.repo ?? await resolveRepo(run);
  const started = clock();

  const check = async () => {
    const mayStillAppear = (clock() - started) / 1000 < options.appearWithin;
    const workflows = await Promise.all(options.workflows.map((item) => checkWorkflow(item, { repo, sha: options.sha, branch: options.branch, mayStillAppear, run })));
    const verdicts = workflows.map((item) => item.verdict);
    return {
      repo,
      sha: options.sha,
      branch: options.branch,
      checkedAt: new Date(clock()).toISOString(),
      verdict: ['act', 'wait', 'blocked'].find((verdict) => verdicts.includes(verdict)) ?? 'done',
      settled: verdicts.includes('act') || verdicts.includes('blocked') || !verdicts.includes('wait'),
      workflows,
    };
  };
  if (!options.wait) return { report: await check(), exitCode: EXIT.OK };

  for (let polls = 1; ; polls += 1) {
    const report = { ...await check(), polls };
    onReport(report);
    if (report.settled) return { report: { ...report, timedOut: false }, exitCode: EXIT.OK };
    const elapsed = (clock() - started) / 1000;
    if (elapsed >= options.timeout) return { report: { ...report, timedOut: true }, exitCode: EXIT.TIMEOUT };
    const untilAbsent = options.appearWithin > elapsed ? options.appearWithin - elapsed : Infinity;
    await sleep(Math.min(options.interval, options.timeout - elapsed, untilAbsent));
  }
}

const defaultSleep = (seconds) => new Promise((resolve) => { setTimeout(resolve, seconds * 1000); });

export async function main(argv, { stdout = process.stdout, stderr = process.stderr, ...dependencies } = {}) {
  try {
    const options = parseArgs(argv);
    if (options.help) {
      stdout.write(`${USAGE}\n`);
      return EXIT.OK;
    }
    const { report, exitCode } = await watch(options, dependencies);
    stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    return exitCode;
  } catch (error) {
    stderr.write(`post-merge-watch: ${error.message}\n`);
    if (error.exitCode === EXIT.USAGE) stderr.write(`\n${USAGE}\n`);
    return error.exitCode ?? EXIT.ERROR;
  }
}

const invokedDirectly = process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
if (invokedDirectly) process.exitCode = await main(process.argv.slice(2));
