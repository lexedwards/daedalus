#!/usr/bin/env node
// Report a structured delivery verdict for one or more GitHub pull requests.
// Uses the authenticated `gh` CLI as the forge client; Node standard library only.
import { spawn } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const EXIT = Object.freeze({
  OK: 0,
  ERROR: 1,
  USAGE: 2,
  TIMEOUT: 3,
  GH_MISSING: 4,
  GH_UNAUTHENTICATED: 5,
});

export const USAGE = `Usage: node pr-watch.mjs [--repo <owner/name>] [--wait] [--interval <seconds>] [--timeout <seconds>] <pr>...

Report a delivery verdict for each pull request and for the set as a whole.
Requires an authenticated GitHub CLI (gh) on PATH. Read-only: never writes to the forge.

Arguments:
  <pr>                  Pull request number. Required; repeat for a stack, root first.

Options:
  --repo <owner/name>   Repository. Default: resolved by gh from the current directory.
  --wait                Re-check until any PR is act or done, no PR is wait, or the timeout expires.
  --interval <seconds>  Seconds between checks with --wait. Default: 60.
  --timeout <seconds>   Seconds before --wait gives up. Default: 3600.
  -h, --help            Print this help and exit.

Verdicts, in precedence order:
  done      Merged or closed.
  act       A check failed, review threads are unresolved, changes were requested,
            or the branch conflicts with or is behind its base.
  wait      Checks are pending or GitHub is still computing mergeability.
  blocked   Nothing for the author to do: awaiting review, merge authorization, or a draft decision.
The overall verdict is act, then wait, then blocked, then done (done only when every PR is done).

Output:
  One JSON report on stdout: { repo, checkedAt, verdict, settled, pullRequests: [...] },
  plus { timedOut, polls } with --wait. settled is true when --wait would stop.
  Each pull request carries its state, head SHA, merge SHA once merged, base, checks, threads, verdict, and reasons.
  Errors go to stderr.

Exit status:
  0  Report printed; with --wait, a stop condition was reached.
  1  The forge query failed, for example an unknown PR or a network error.
  2  Invalid usage.
  3  --wait timed out; the last report is printed.
  4  gh is not installed or not on PATH.
  5  gh is not authenticated.`;

export class WatchError extends Error {
  constructor(message, exitCode) {
    super(message);
    this.exitCode = exitCode;
  }
}

const FAILED_CONCLUSIONS = new Set(['FAILURE', 'TIMED_OUT', 'CANCELLED', 'ACTION_REQUIRED', 'STARTUP_FAILURE']);
const FAILED_STATES = new Set(['FAILURE', 'ERROR']);
const PENDING_STATES = new Set(['PENDING', 'EXPECTED']);

export function parseSeconds(flag, value) {
  const seconds = Number(value);
  if (value === undefined || value === '' || !Number.isFinite(seconds) || seconds < 0) {
    throw new WatchError(`${flag} needs a non-negative number of seconds`, EXIT.USAGE);
  }
  return seconds;
}

export function parseArgs(argv) {
  const options = { repo: undefined, wait: false, interval: 60, timeout: 3600, numbers: [], help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '-h' || arg === '--help') options.help = true;
    else if (arg === '--wait') options.wait = true;
    else if (arg === '--repo') {
      options.repo = argv[++index];
      if (!/^[\w.-]+\/[\w.-]+$/.test(options.repo ?? '')) {
        throw new WatchError('--repo needs a value of the form owner/name', EXIT.USAGE);
      }
    } else if (arg === '--interval') options.interval = parseSeconds(arg, argv[++index]);
    else if (arg === '--timeout') options.timeout = parseSeconds(arg, argv[++index]);
    else if (/^#?\d+$/.test(arg) && Number(arg.replace('#', '')) > 0) options.numbers.push(Number(arg.replace('#', '')));
    else throw new WatchError(`Unknown argument: ${arg}`, EXIT.USAGE);
  }
  if (!options.help && options.numbers.length === 0) {
    throw new WatchError('At least one pull request number is required', EXIT.USAGE);
  }
  return options;
}

const PR_FIELDS = `number url title state isDraft headRefName headRefOid baseRefName
  mergeable mergeStateStatus reviewDecision mergeCommit { oid }
  reviewThreads(first: 100) { totalCount pageInfo { hasNextPage } nodes { isResolved isOutdated path } }
  commits(last: 1) { nodes { commit { oid statusCheckRollup { state
    contexts(first: 100) { pageInfo { hasNextPage } nodes { __typename
      ... on CheckRun { name status conclusion detailsUrl }
      ... on StatusContext { context state targetUrl } } } } } } }`;

export function buildQuery(numbers) {
  const aliases = numbers.map((number, index) => `pr${index}: pullRequest(number: ${Number(number)}) { ...PullRequestFields }`);
  return `query($owner: String!, $name: String!) {
  repository(owner: $owner, name: $name) {
    ${aliases.join('\n    ')}
  }
}
fragment PullRequestFields on PullRequest { ${PR_FIELDS} }`;
}

export function parseChecks(rollup) {
  const checks = { state: rollup?.state ?? null, total: 0, failing: [], pending: [], truncated: false };
  if (!rollup) return checks;
  checks.truncated = Boolean(rollup.contexts?.pageInfo?.hasNextPage);
  for (const node of rollup.contexts?.nodes ?? []) {
    checks.total += 1;
    if (node.__typename === 'CheckRun') {
      if (node.status !== 'COMPLETED') checks.pending.push(node.name);
      else if (FAILED_CONCLUSIONS.has(node.conclusion)) checks.failing.push(node.name);
    } else if (node.__typename === 'StatusContext') {
      if (PENDING_STATES.has(node.state)) checks.pending.push(node.context);
      else if (FAILED_STATES.has(node.state)) checks.failing.push(node.context);
    }
  }
  return checks;
}

export function parsePullRequest(node) {
  const commit = node.commits?.nodes?.[0]?.commit;
  const threads = node.reviewThreads ?? { nodes: [] };
  const unresolved = threads.nodes.filter((thread) => !thread.isResolved);
  return {
    number: node.number,
    url: node.url,
    title: node.title,
    state: node.state,
    isDraft: Boolean(node.isDraft),
    base: node.baseRefName,
    head: node.headRefName,
    headSha: node.headRefOid ?? commit?.oid ?? null,
    mergeSha: node.mergeCommit?.oid ?? null,
    mergeable: node.mergeable,
    mergeStateStatus: node.mergeStateStatus,
    reviewDecision: node.reviewDecision ?? null,
    checks: parseChecks(commit?.statusCheckRollup),
    unresolvedThreads: unresolved.length,
    unresolvedOutdatedThreads: unresolved.filter((thread) => thread.isOutdated).length,
    threadsTruncated: Boolean(threads.pageInfo?.hasNextPage),
  };
}

export function classify(pr) {
  if (pr.state === 'MERGED') return { verdict: 'done', reasons: ['merged'] };
  if (pr.state === 'CLOSED') return { verdict: 'done', reasons: ['closed without merging'] };

  const act = [];
  if (pr.checks.failing.length) act.push(`checks failing: ${pr.checks.failing.join(', ')}`);
  if (pr.unresolvedThreads) {
    const suffix = pr.threadsTruncated ? ' (first 100 threads only)' : '';
    act.push(`${pr.unresolvedThreads} unresolved review thread(s)${suffix}`);
  }
  if (pr.reviewDecision === 'CHANGES_REQUESTED') act.push('changes requested');
  if (pr.mergeable === 'CONFLICTING' || pr.mergeStateStatus === 'DIRTY') act.push('merge conflict with base');
  else if (pr.mergeStateStatus === 'BEHIND') act.push('branch is behind its base');
  if (act.length) return { verdict: 'act', reasons: act };

  const wait = [];
  if (pr.checks.pending.length) wait.push(`checks pending: ${pr.checks.pending.join(', ')}`);
  if (pr.mergeable === 'UNKNOWN' || pr.mergeStateStatus === 'UNKNOWN') wait.push('mergeability not yet computed');
  if (wait.length) return { verdict: 'wait', reasons: wait };

  const blocked = [];
  if (pr.isDraft) blocked.push('draft');
  if (pr.reviewDecision === 'REVIEW_REQUIRED') blocked.push('review approval required');
  else if (pr.mergeStateStatus === 'BLOCKED') blocked.push('blocked by branch protection');
  if (!blocked.length) blocked.push('awaiting merge authorization');
  return { verdict: 'blocked', reasons: blocked };
}

export function summarize(pullRequests) {
  const verdicts = pullRequests.map((pr) => pr.verdict);
  const verdict = ['act', 'wait', 'blocked'].find((candidate) => verdicts.includes(candidate)) ?? 'done';
  const settled = verdicts.includes('act') || verdicts.includes('done') || !verdicts.includes('wait');
  return { verdict, settled };
}

export function buildReport(repo, nodes, now = new Date()) {
  const pullRequests = nodes.map((node) => {
    const pr = parsePullRequest(node);
    return { ...pr, ...classify(pr) };
  });
  return { repo, checkedAt: now.toISOString(), ...summarize(pullRequests), pullRequests };
}

export function runGh(args, { env = process.env, signal } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn('gh', args, { env, signal, killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('error', (error) => {
      child.stdout?.destroy();
      child.stderr?.destroy();
      if (error.code === 'ENOENT') {
        reject(new WatchError('gh is not installed or not on PATH; install the GitHub CLI and run `gh auth login`', EXIT.GH_MISSING));
      } else reject(error);
    });
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}

export function ghFailure(result) {
  const detail = result.stderr.trim() || result.stdout.trim();
  if (result.code === 4 || /gh auth login|not logged in|authentication required/i.test(detail)) {
    return new WatchError('gh is not authenticated; run `gh auth login` or set GH_TOKEN', EXIT.GH_UNAUTHENTICATED);
  }
  return null;
}

export async function resolveRepo(run) {
  const result = await run(['repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner']);
  if (result.code !== 0) {
    throw ghFailure(result) ?? new WatchError(`Cannot resolve the repository; pass --repo owner/name (${result.stderr.trim()})`, EXIT.ERROR);
  }
  return result.stdout.trim();
}

export async function fetchReport(repo, numbers, run, now = () => new Date()) {
  const [owner, name] = repo.split('/');
  const result = await run(['api', 'graphql', '-f', `query=${buildQuery(numbers)}`, '-F', `owner=${owner}`, '-F', `name=${name}`]);
  const authFailure = result.code === 0 ? null : ghFailure(result);
  if (authFailure) throw authFailure;

  let payload;
  try {
    payload = JSON.parse(result.stdout);
  } catch {
    throw new WatchError(`gh api graphql failed: ${result.stderr.trim() || result.stdout.trim() || `exit ${result.code}`}`, EXIT.ERROR);
  }
  if (payload.errors?.length || result.code !== 0) {
    const messages = payload.errors?.map((error) => error.message).join('; ') || result.stderr.trim();
    throw new WatchError(`GitHub query failed: ${messages}`, EXIT.ERROR);
  }
  const repository = payload.data?.repository;
  if (!repository) throw new WatchError(`Repository not found: ${repo}`, EXIT.ERROR);
  return buildReport(repo, numbers.map((_, index) => repository[`pr${index}`]), now());
}

const defaultSleep = (seconds) => new Promise((resolve) => { setTimeout(resolve, seconds * 1000); });

export async function watch(options, { run = runGh, sleep = defaultSleep, clock = () => Date.now() } = {}) {
  const repo = options.repo ?? await resolveRepo(run);
  if (!options.wait) return { report: await fetchReport(repo, options.numbers, run), exitCode: EXIT.OK };

  const deadline = clock() + options.timeout * 1000;
  for (let polls = 1; ; polls += 1) {
    const report = await fetchReport(repo, options.numbers, run);
    if (report.settled) return { report: { ...report, timedOut: false, polls }, exitCode: EXIT.OK };
    const remaining = (deadline - clock()) / 1000;
    if (remaining <= 0) return { report: { ...report, timedOut: true, polls }, exitCode: EXIT.TIMEOUT };
    await sleep(Math.min(options.interval, remaining));
  }
}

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
    stderr.write(`pr-watch: ${error.message}\n`);
    if (error.exitCode === EXIT.USAGE) stderr.write(`\n${USAGE}\n`);
    return error.exitCode ?? EXIT.ERROR;
  }
}

const invokedDirectly = process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
if (invokedDirectly) process.exitCode = await main(process.argv.slice(2));
