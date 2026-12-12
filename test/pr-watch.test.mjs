import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, test } from 'bun:test';
import { EXIT, buildReport, classify, main, parseArgs, parsePullRequest, watch } from '../skills/pr-delivery/scripts/pr-watch.mjs';

const script = fileURLToPath(new URL('../skills/pr-delivery/scripts/pr-watch.mjs', import.meta.url));

function pullRequest(number, overrides = {}) {
  const { checks = [{ __typename: 'CheckRun', name: 'Checks', status: 'COMPLETED', conclusion: 'SUCCESS' }], threads = [], ...fields } = overrides;
  return {
    number,
    url: `https://github.com/owner/repo/pull/${number}`,
    title: `PR ${number}`,
    state: 'OPEN',
    isDraft: false,
    headRefName: `feature-${number}`,
    headRefOid: `sha${number}`,
    baseRefName: 'main',
    mergeable: 'MERGEABLE',
    mergeStateStatus: 'CLEAN',
    reviewDecision: null,
    reviewThreads: { totalCount: threads.length, pageInfo: { hasNextPage: false }, nodes: threads },
    commits: { nodes: [{ commit: { oid: `sha${number}`, statusCheckRollup: { state: 'SUCCESS', contexts: { pageInfo: { hasNextPage: false }, nodes: checks } } } }] },
    ...fields,
  };
}

const graphql = (...nodes) => ({
  code: 0,
  stdout: JSON.stringify({ data: { repository: Object.fromEntries(nodes.map((node, index) => [`pr${index}`, node])) } }),
  stderr: '',
});

const verdictOf = (overrides) => classify(parsePullRequest(pullRequest(1, overrides)));

describe('classify', () => {
  test('done for merged and closed PRs', () => {
    assert.deepEqual(verdictOf({ state: 'MERGED' }), { verdict: 'done', reasons: ['merged'] });
    assert.equal(verdictOf({ state: 'CLOSED', mergeable: 'CONFLICTING' }).verdict, 'done');
  });

  test('act for failing checks, unresolved threads, requested changes, conflicts, and a stale base', () => {
    const failing = verdictOf({
      checks: [
        { __typename: 'CheckRun', name: 'lint', status: 'COMPLETED', conclusion: 'FAILURE' },
        { __typename: 'StatusContext', context: 'ci/legacy', state: 'ERROR' },
        { __typename: 'CheckRun', name: 'slow', status: 'IN_PROGRESS', conclusion: null },
      ],
    });
    assert.equal(failing.verdict, 'act');
    assert.deepEqual(failing.reasons, ['checks failing: lint, ci/legacy']);

    const threads = verdictOf({ threads: [{ isResolved: false, isOutdated: false }, { isResolved: true, isOutdated: false }] });
    assert.deepEqual(threads, { verdict: 'act', reasons: ['1 unresolved review thread(s)'] });
    assert.deepEqual(verdictOf({ reviewDecision: 'CHANGES_REQUESTED' }).reasons, ['changes requested']);
    assert.deepEqual(verdictOf({ mergeable: 'CONFLICTING', mergeStateStatus: 'DIRTY' }).reasons, ['merge conflict with base']);
    assert.deepEqual(verdictOf({ mergeStateStatus: 'BEHIND' }).reasons, ['branch is behind its base']);
  });

  test('wait for pending checks or uncomputed mergeability', () => {
    assert.deepEqual(verdictOf({ checks: [{ __typename: 'StatusContext', context: 'deploy', state: 'PENDING' }] }), {
      verdict: 'wait', reasons: ['checks pending: deploy'],
    });
    assert.equal(verdictOf({ mergeable: 'UNKNOWN', mergeStateStatus: 'UNKNOWN' }).verdict, 'wait');
  });

  test('blocked names the gate that needs another actor', () => {
    assert.deepEqual(verdictOf({ reviewDecision: 'REVIEW_REQUIRED', mergeStateStatus: 'BLOCKED' }), {
      verdict: 'blocked', reasons: ['review approval required'],
    });
    assert.deepEqual(verdictOf({ reviewDecision: 'APPROVED' }).reasons, ['awaiting merge authorization']);
    assert.deepEqual(verdictOf({ isDraft: true, mergeStateStatus: 'DRAFT' }).reasons, ['draft']);
    assert.deepEqual(verdictOf({ commits: { nodes: [] } }).verdict, 'blocked');
  });
});

describe('stack report', () => {
  test('reports each PR and an overall verdict by precedence', () => {
    const report = buildReport('owner/repo', [
      pullRequest(1, { state: 'MERGED' }),
      pullRequest(2, { checks: [{ __typename: 'CheckRun', name: 'Checks', status: 'QUEUED' }] }),
      pullRequest(3, { reviewDecision: 'REVIEW_REQUIRED' }),
    ], new Date(0));
    assert.deepEqual(report.pullRequests.map((pr) => [pr.number, pr.verdict, pr.base, pr.headSha]), [
      [1, 'done', 'main', 'sha1'], [2, 'wait', 'main', 'sha2'], [3, 'blocked', 'main', 'sha3'],
    ]);
    assert.equal(report.verdict, 'wait');
    assert.equal(report.settled, true, 'a merged PR in the stack needs attention');
    assert.equal(report.checkedAt, '1970-01-01T00:00:00.000Z');
  });

  test('is settled only when no PR is still waiting, unless one is act or done', () => {
    const settled = (...nodes) => buildReport('o/r', nodes).settled;
    const pending = { checks: [{ __typename: 'CheckRun', name: 'Checks', status: 'IN_PROGRESS' }] };
    assert.equal(settled(pullRequest(1, pending), pullRequest(2)), false);
    assert.equal(settled(pullRequest(1), pullRequest(2, { reviewDecision: 'REVIEW_REQUIRED' })), true);
    assert.equal(buildReport('o/r', [pullRequest(1, { state: 'CLOSED' })]).verdict, 'done');
  });

  test('queries every PR in one call against the named repository', async () => {
    const calls = [];
    const run = async (args) => { calls.push(args); return graphql(pullRequest(7), pullRequest(8)); };
    const { report, exitCode } = await watch(parseArgs(['--repo', 'owner/repo', '7', '8']), { run });
    assert.equal(exitCode, EXIT.OK);
    assert.equal(calls.length, 1);
    assert.ok(calls[0].includes('owner=owner') && calls[0].includes('name=repo'));
    assert.match(calls[0].find((arg) => arg.startsWith('query=')), /pr0: pullRequest\(number: 7\)[\s\S]*pr1: pullRequest\(number: 8\)/);
    assert.deepEqual(report.pullRequests.map((pr) => pr.number), [7, 8]);
    assert.equal(report.timedOut, undefined);
  });
});

describe('wait mode', () => {
  const pending = pullRequest(5, { checks: [{ __typename: 'CheckRun', name: 'Checks', status: 'IN_PROGRESS' }] });

  test('re-checks at the interval and exits when a PR needs action', async () => {
    const responses = [graphql(pending), graphql(pending), graphql(pullRequest(5, { reviewDecision: 'CHANGES_REQUESTED' }))];
    const sleeps = [];
    const { report, exitCode } = await watch(parseArgs(['--repo', 'o/r', '--wait', '--interval', '2', '5']), {
      run: async () => responses.shift(),
      sleep: async (seconds) => { sleeps.push(seconds); },
      clock: () => 0,
    });
    assert.equal(exitCode, EXIT.OK);
    assert.deepEqual(sleeps, [2, 2]);
    assert.deepEqual([report.verdict, report.polls, report.timedOut], ['act', 3, false]);
  });

  test('exits with the timeout status and the last report when nothing changes', async () => {
    let now = 0;
    const { report, exitCode } = await watch(parseArgs(['--repo', 'o/r', '--wait', '--interval', '4', '--timeout', '10', '5']), {
      run: async () => graphql(pending),
      sleep: async (seconds) => { now += seconds * 1000; },
      clock: () => now,
    });
    assert.equal(exitCode, EXIT.TIMEOUT);
    assert.deepEqual([report.verdict, report.timedOut, report.polls], ['wait', true, 4]);
    assert.equal(now, 10_000, 'the last sleep is shortened to the deadline');
  });
});

describe('CLI with a fake gh', () => {
  const directories = [];
  afterEach(async () => { await Promise.all(directories.splice(0).map((directory) => rm(directory, { recursive: true, force: true }))); });

  // Installs an executable `gh` that replays responses in order, repeating the last one.
  async function fakeGh(responses) {
    const directory = await mkdtemp(path.join(os.tmpdir(), 'pr-watch-'));
    directories.push(directory);
    const replay = path.join(directory, 'replay.mjs');
    await writeFile(path.join(directory, 'responses.json'), JSON.stringify(responses));
    await writeFile(replay, `import { appendFileSync, readFileSync } from 'node:fs';
const directory = ${JSON.stringify(directory)};
const responses = JSON.parse(readFileSync(directory + '/responses.json', 'utf8'));
appendFileSync(directory + '/calls.log', JSON.stringify(process.argv.slice(2)) + '\\n');
const calls = readFileSync(directory + '/calls.log', 'utf8').trim().split('\\n').length;
const response = responses[Math.min(calls, responses.length) - 1];
process.stdout.write(response.stdout ?? '');
process.stderr.write(response.stderr ?? '');
process.exitCode = response.code ?? 0;
`);
    const gh = path.join(directory, 'bin', 'gh');
    await mkdir(path.dirname(gh));
    await writeFile(gh, `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(replay)} "$@"\n`);
    await chmod(gh, 0o755);
    return { bin: path.dirname(gh), calls: async () => (await readFile(path.join(directory, 'calls.log'), 'utf8')).trim().split('\n').map((line) => JSON.parse(line)) };
  }

  function runCli(args, bin) {
    return new Promise((resolve) => {
      const child = spawn(process.execPath, [script, ...args], { cwd: os.tmpdir(), env: { PATH: bin, HOME: os.tmpdir() } });
      let stdout = '';
      let stderr = '';
      child.stdout.on('data', (chunk) => { stdout += chunk; });
      child.stderr.on('data', (chunk) => { stderr += chunk; });
      child.on('close', (code) => resolve({ code, stdout, stderr }));
    });
  }

  test('prints one JSON report from outside the skill directory', async () => {
    const gh = await fakeGh([{ code: 0, stdout: 'owner/repo\n' }, graphql(pullRequest(3, { state: 'MERGED' }))]);
    const result = await runCli(['3'], gh.bin);
    assert.equal(result.code, EXIT.OK, result.stderr);
    const report = JSON.parse(result.stdout);
    assert.deepEqual([report.repo, report.verdict, report.pullRequests[0].verdict], ['owner/repo', 'done', 'done']);
    assert.deepEqual((await gh.calls())[0], ['repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner']);
  });

  test('wait mode exits on a change and on a timeout', async () => {
    const pending = graphql(pullRequest(4, { checks: [{ __typename: 'CheckRun', name: 'Checks', status: 'QUEUED' }] }));
    const changed = await fakeGh([pending, pending, graphql(pullRequest(4))]);
    const done = await runCli(['--repo', 'o/r', '--wait', '--interval', '0.01', '--timeout', '30', '4'], changed.bin);
    assert.equal(done.code, EXIT.OK, done.stderr);
    assert.deepEqual([JSON.parse(done.stdout).verdict, JSON.parse(done.stdout).polls], ['blocked', 3]);

    const stuck = await fakeGh([pending]);
    const timedOut = await runCli(['--repo', 'o/r', '--wait', '--interval', '0.01', '--timeout', '0.05', '4'], stuck.bin);
    assert.equal(timedOut.code, EXIT.TIMEOUT, timedOut.stderr);
    assert.equal(JSON.parse(timedOut.stdout).timedOut, true);
  });

  test('reports a missing gh with its own exit status', async () => {
    const empty = await mkdtemp(path.join(os.tmpdir(), 'pr-watch-empty-'));
    directories.push(empty);
    const result = await runCli(['--repo', 'o/r', '1'], empty);
    assert.equal(result.code, EXIT.GH_MISSING);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /gh is not installed/);
  });

  test('reports missing authentication with its own exit status', async () => {
    const gh = await fakeGh([{ code: 4, stderr: 'To get started with GitHub CLI, please run:  gh auth login\n' }]);
    const result = await runCli(['--repo', 'o/r', '1'], gh.bin);
    assert.equal(result.code, EXIT.GH_UNAUTHENTICATED);
    assert.match(result.stderr, /not authenticated/);
  });

  test('reports forge errors and usage errors distinctly', async () => {
    const gh = await fakeGh([{
      code: 1,
      stdout: JSON.stringify({ data: { repository: { pr0: null } }, errors: [{ message: 'Could not resolve to a PullRequest with the number of 9.' }] }),
      stderr: 'gh: Could not resolve to a PullRequest with the number of 9.\n',
    }]);
    const missing = await runCli(['--repo', 'o/r', '9'], gh.bin);
    assert.equal(missing.code, EXIT.ERROR);
    assert.match(missing.stderr, /Could not resolve to a PullRequest/);

    const output = { text: '', write(chunk) { this.text += chunk; } };
    assert.equal(await main(['--interval', 'soon', '1'], { stdout: output, stderr: output }), EXIT.USAGE);
    assert.equal(await main([], { stdout: output, stderr: output }), EXIT.USAGE);
    assert.equal(await main(['--help'], { stdout: output, stderr: output }), EXIT.OK);
    assert.match(output.text, /Exit status:/);
  });
});
