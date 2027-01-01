import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, test } from 'bun:test';
import { EXIT, main as prMain } from '../skills/pr-delivery/scripts/pr-watch.mjs';
import { main } from '../skills/pr-delivery/scripts/post-merge-watch.mjs';

const script = fileURLToPath(new URL('../skills/pr-delivery/scripts/post-merge-watch.mjs', import.meta.url));
const sha = 'a'.repeat(40);

function workflowRun(overrides = {}) {
  return {
    id: 1, run_number: 1, run_attempt: 1, event: 'push', head_branch: 'main', head_sha: sha, status: 'completed', conclusion: 'success',
    html_url: 'https://github.com/o/r/actions/runs/1', ...overrides,
  };
}

// Answers as the forge does. Each workflow maps to one list of runs per poll, and the last list repeats.
function forge(workflows, jobs = {}) {
  const polls = {};
  return async (args) => {
    const endpoint = new URL(args.find((arg) => arg.startsWith('repos/')), 'https://api.github.com/');
    const jobsOf = /\/actions\/runs\/(\d+)\/jobs$/.exec(endpoint.pathname)?.[1];
    if (jobsOf) {
      const all = jobs[jobsOf] ?? [];
      const pages = Array.from({ length: Math.max(1, Math.ceil(all.length / 100)) }, (_, page) => ({ jobs: all.slice(page * 100, (page + 1) * 100) }));
      const body = args.includes('--paginate') && args.includes('--slurp') ? pages : pages[0];
      return { code: 0, stdout: JSON.stringify(body), stderr: '' };
    }

    const file = /\/actions\/workflows\/([^/]+)\/runs$/.exec(endpoint.pathname)[1];
    if (!workflows[file]) return { code: 1, stdout: '{"message":"Not Found"}', stderr: 'gh: Not Found (HTTP 404)' };
    polls[file] = (polls[file] ?? 0) + 1;
    const runs = workflows[file][Math.min(polls[file], workflows[file].length) - 1].filter((run) => (
      run.head_sha === endpoint.searchParams.get('head_sha') && run.event === endpoint.searchParams.get('event')
      && [null, run.head_branch].includes(endpoint.searchParams.get('branch'))
    ));
    return { code: 0, stdout: JSON.stringify({ total_count: runs.length, workflow_runs: runs }), stderr: '' };
  };
}

const hang = (signal) => new Promise((_, reject) => { signal.addEventListener('abort', () => reject(signal.reason)); });

async function check(args, run, dependencies) {
  let now = 0;
  const stdout = { text: '', write(chunk) { this.text += chunk; } };
  const stderr = { text: '', write(chunk) { this.text += chunk; } };
  const exitCode = await main(['--repo', 'o/r', '--sha', sha, '--branch', 'main', ...args], {
    stdout, stderr, run, sleep: async (seconds) => { now += seconds * 1000; }, clock: () => now, ...dependencies,
  });
  return { exitCode, error: stderr.text, report: stdout.text ? JSON.parse(stdout.text) : undefined, seconds: now / 1000 };
}

describe('run states', () => {
  const cases = [
    ['success', {}, 'successful', 'done'],
    ['queued', { status: 'queued', conclusion: null }, 'pending', 'wait'],
    ['running', { status: 'in_progress', conclusion: null }, 'pending', 'wait'],
    ['failure', { conclusion: 'failure' }, 'failed', 'act'],
    ['run that timed out', { conclusion: 'timed_out' }, 'failed', 'act'],
    ['invalid workflow', { conclusion: 'startup_failure' }, 'failed', 'act'],
    ['cancellation', { conclusion: 'cancelled' }, 'cancelled', 'act'],
    ['skipped run', { conclusion: 'skipped' }, 'skipped', 'act'],
    ['deployment that needs approval', { status: 'waiting', conclusion: null }, 'awaiting-approval', 'blocked'],
    ['conclusion the script does not know', { conclusion: 'surprise' }, 'failed', 'act'],
  ];
  for (const [name, fields, state, verdict] of cases) {
    test(`${name} is ${state}, verdict ${verdict}`, async () => {
      const { exitCode, report } = await check(['ci.yml'], forge({ 'ci.yml': [[workflowRun(fields)]] }));
      assert.equal(exitCode, EXIT.OK);
      assert.deepEqual([report.workflows[0].state, report.workflows[0].verdict, report.verdict], [state, verdict, verdict]);
    });
  }

  test('names the jobs that failed and those a successful run skipped', async () => {
    const jobs = {
      1: [{ name: 'Checks', conclusion: 'success' }, { name: 'Deploy', conclusion: 'skipped' }],
      2: [{ name: 'Publish', conclusion: 'failure' }, { name: 'Notify', conclusion: 'skipped' }],
    };
    const { report } = await check(['ci.yml', 'release.yml'], forge({
      'ci.yml': [[workflowRun()]], 'release.yml': [[workflowRun({ id: 2, conclusion: 'failure' })]],
    }, jobs));
    assert.deepEqual(report.workflows.map(({ failedJobs, skippedJobs }) => [failedJobs, skippedJobs]), [
      [[], ['Deploy']], [['Publish'], ['Notify']],
    ]);
  });
});

test('finds a skipped job beyond the first page of jobs', async () => {
  const matrix = Array.from({ length: 100 }, (_, index) => ({ name: `Test ${index}`, conclusion: 'success' }));
  const { report } = await check(['ci.yml'], forge({ 'ci.yml': [[workflowRun()]] }, { 1: [...matrix, { name: 'Publish', conclusion: 'skipped' }] }));
  assert.deepEqual(report.workflows[0].skippedJobs, ['Publish']);
});

describe('matching runs to the merge', () => {
  test('ignores a newer run of the same commit on another branch', async () => {
    const runs = [workflowRun({ id: 1, conclusion: 'failure' }), workflowRun({ id: 2, run_number: 2, head_branch: 'staging' })];
    const { report } = await check(['ci.yml'], forge({ 'ci.yml': [runs] }));
    assert.deepEqual([report.workflows[0].state, report.workflows[0].runId], ['failed', 1]);
  });

  test('never accepts a finished chained run as proof, because it may belong to another merge', async () => {
    for (const conclusion of ['success', 'failure']) {
      const { report } = await check(['deploy.yml@workflow_run'], forge({ 'deploy.yml': [[workflowRun({ event: 'workflow_run', conclusion })]] }));
      assert.deepEqual([report.workflows[0].state, report.workflows[0].runs[0].conclusion, report.verdict], ['unlinked', conclusion, 'act']);
    }
  });

  test('lists every chained run, so that one success cannot hide a failure', async () => {
    const chained = (fields) => workflowRun({ event: 'workflow_run', ...fields });
    const runs = [chained({ id: 41, run_number: 41, conclusion: 'failure' }), chained({ id: 42, run_number: 42 })];
    const { report } = await check(['publish.yml@workflow_run'], forge({ 'publish.yml': [runs] }));
    assert.deepEqual(report.workflows[0].runs.map((run) => [run.runId, run.conclusion]), [[42, 'success'], [41, 'failure']]);

    const waiting = await check(['publish.yml@workflow_run'], forge({ 'publish.yml': [[chained({ id: 1 }), chained({ id: 2, run_number: 2, status: 'queued', conclusion: null })]] }));
    assert.equal(waiting.report.workflows[0].state, 'pending');
  });

  test('ignores runs of another revision or another trigger', async () => {
    const runs = [
      workflowRun({ id: 1, head_sha: 'b'.repeat(40) }),
      workflowRun({ id: 2, event: 'pull_request' }),
      workflowRun({ id: 3, event: 'workflow_run', conclusion: 'failure' }),
    ];
    const push = await check(['deploy.yml'], forge({ 'deploy.yml': [runs] }));
    assert.equal(push.report.workflows[0].state, 'not-created');
    const chained = await check(['deploy.yml@workflow_run'], forge({ 'deploy.yml': [runs] }));
    assert.deepEqual([chained.report.workflows[0].state, chained.report.workflows[0].runs[0].runId], ['unlinked', 3]);
  });

  test('uses the newest run when a workflow ran more than once', async () => {
    const runs = [workflowRun({ id: 1, run_number: 8, conclusion: 'failure' }), workflowRun({ id: 2, run_number: 9 })];
    const { report } = await check(['ci.yml'], forge({ 'ci.yml': [runs] }));
    assert.deepEqual([report.workflows[0].state, report.workflows[0].runId], ['successful', 2]);
  });
});

describe('waiting', () => {
  const running = workflowRun({ status: 'in_progress', conclusion: null });

  test('a merged PR is done, and its delayed release workflow is then caught failing', async () => {
    const stdout = { text: '', write(chunk) { this.text += chunk; } };
    await prMain(['--repo', 'o/r', '7'], {
      stdout, run: async () => ({ code: 0, stdout: JSON.stringify({ data: { repository: { pr0: { number: 7, state: 'MERGED', mergeCommit: { oid: sha } } } } }), stderr: '' }),
    });
    const [pr] = JSON.parse(stdout.text).pullRequests;
    assert.deepEqual([pr.verdict, pr.mergeSha], ['done', sha]);

    const { exitCode, report, seconds } = await check(['--wait', '--interval', '30', 'release.yml'], forge({
      'release.yml': [[], [], [running], [workflowRun({ conclusion: 'failure' })]],
    }));
    assert.equal(exitCode, EXIT.OK);
    assert.deepEqual([report.workflows[0].state, report.verdict, report.polls, seconds], ['failed', 'act', 4, 90]);
  });

  test('a run that never appears becomes absent after the allowed time', async () => {
    const { report, seconds } = await check(['--wait', '--interval', '60', '--appear-within', '150', 'deploy.yml'], forge({ 'deploy.yml': [[]] }));
    assert.deepEqual([report.workflows[0].state, report.verdict, seconds], ['absent', 'act', 150]);
  });

  test('a single check reports a missing run as absent only when no time is allowed', async () => {
    const empty = () => forge({ 'deploy.yml': [[]] });
    assert.equal((await check(['deploy.yml'], empty())).report.verdict, 'wait');
    assert.equal((await check(['--appear-within', '0', 'deploy.yml'], empty())).report.workflows[0].state, 'absent');
  });

  test('reports a failure at once while another workflow is still running', async () => {
    const { report } = await check(['--wait', 'ci.yml', 'deploy.yml'], forge({
      'ci.yml': [[running]], 'deploy.yml': [[workflowRun({ conclusion: 'failure' })]],
    }));
    assert.deepEqual([report.polls, report.workflows.map((item) => item.state)], [1, ['pending', 'failed']]);
  });

  test('reports a known failure when another workflow cannot be read', async () => {
    for (const problem of [hang, async () => ({ code: 1, stdout: '', stderr: 'connection reset' })]) {
      const answers = forge({ 'ci.yml': [[running]], 'release.yml': [[running], [workflowRun({ conclusion: 'failure' })]] });
      let ciPolls = 0;
      const run = (args, { signal }) => (args.some((arg) => arg.includes('/ci.yml/')) && (ciPolls += 1) > 1 ? problem(signal) : answers(args));
      const { exitCode, report } = await check(['--wait', 'ci.yml', 'release.yml'], run, { requestTimeout: 0.05 });
      assert.equal(exitCode, EXIT.OK);
      assert.deepEqual([report.verdict, report.workflows.map((item) => item.state)], ['act', ['unknown', 'failed']]);
    }
  });

  test('keeps a known failure, and withholds success, when the jobs cannot be read', async () => {
    for (const problem of [hang, async () => ({ code: 1, stdout: '', stderr: 'connection reset' })]) {
      for (const [conclusion, state, verdict] of [['failure', 'failed', 'act'], ['success', 'unknown', 'wait']]) {
        const answers = forge({ 'ci.yml': [[workflowRun({ conclusion })]] });
        const run = (args, { signal }) => (args.some((arg) => arg.includes('/jobs')) ? problem(signal) : answers(args));
        const { exitCode, report } = await check(['ci.yml'], run, { requestTimeout: 0.05 });
        const [item] = report.workflows;
        assert.deepEqual([exitCode, item.state, item.verdict, item.runId, item.conclusion], [EXIT.OK, state, verdict, 1, conclusion]);
        assert.ok(item.error);
      }
    }
  });

  test('reports the last known state separately when the deadline cuts a check short', async () => {
    let polls = 0;
    const answers = forge({ 'ci.yml': [[running]] });
    const run = (args, { signal }) => ((polls += 1) > 1 ? hang(signal) : answers(args));
    const { exitCode, report } = await check(['--wait', '--interval', '0', '--timeout', '0.2', 'ci.yml'], run);
    const [item] = report.workflows;
    assert.deepEqual([exitCode, item.state, item.lastKnown.state, item.lastKnown.runId], [EXIT.TIMEOUT, 'unknown', 'pending', 1]);
  });

  test('never lets an earlier success stand in for a newer attempt that was not verified', async () => {
    const answers = forge({
      'release.yml': [[workflowRun()], [workflowRun({ run_attempt: 2 })]],
      'ci.yml': [[workflowRun({ id: 2, status: 'in_progress', conclusion: null })], [workflowRun({ id: 2 })]],
    });
    let releaseJobs = 0;
    const run = (args, { signal }) => (
      args.some((arg) => arg.includes('/runs/1/jobs')) && (releaseJobs += 1) > 1 ? hang(signal) : answers(args)
    );
    const { exitCode, report } = await check(['--wait', '--interval', '0', '--timeout', '0.2', 'release.yml', 'ci.yml'], run);
    const [release, ci] = report.workflows;
    assert.deepEqual([exitCode, report.verdict, report.timedOut], [EXIT.TIMEOUT, 'wait', true]);
    assert.deepEqual([release.state, release.attempt, release.lastKnown.state, release.lastKnown.attempt], ['unknown', 2, 'successful', 1]);
    assert.equal(ci.state, 'successful');
  });

  test('reports a needed approval when another workflow cannot be read', async () => {
    const answers = forge({ 'deploy.yml': [[workflowRun({ status: 'waiting', conclusion: null })]] });
    const run = async (args) => (args.some((arg) => arg.includes('/ci.yml/')) ? { code: 1, stdout: '', stderr: 'connection reset' } : answers(args));
    const { exitCode, report } = await check(['--wait', 'ci.yml', 'deploy.yml'], run);
    assert.deepEqual([exitCode, report.workflows.map((item) => item.state)], [EXIT.OK, ['unknown', 'awaiting-approval']]);
  });

  test('accepts a fractional timeout', async () => {
    assert.equal((await check(['--timeout', '1.001', 'ci.yml'], forge({ 'ci.yml': [[workflowRun()]] }))).exitCode, EXIT.OK);
  });

  test('counts the time to find the repository against the timeout', async () => {
    let now = 0;
    const answers = forge({ 'ci.yml': [[running]] });
    const run = async (args) => {
      if (args[0] !== 'repo') return answers(args);
      now += 80_000;
      return { code: 0, stdout: 'o/r\n', stderr: '' };
    };
    const exitCode = await main(['--sha', sha, '--branch', 'main', '--wait', '--timeout', '100', 'ci.yml'], {
      stdout: { write() {} }, stderr: { write() {} }, run, sleep: async (seconds) => { now += seconds * 1000; }, clock: () => now,
    });
    assert.deepEqual([exitCode, now], [EXIT.TIMEOUT, 100_000]);
  });

  test('waits for every workflow before it reports success', async () => {
    const { report } = await check(['--wait', 'ci.yml', 'deploy.yml'], forge({
      'ci.yml': [[workflowRun()]], 'deploy.yml': [[running], [workflowRun()]],
    }));
    assert.deepEqual([report.verdict, report.polls], ['done', 2]);
  });

  test('stops at the timeout with its own exit status', async () => {
    const { exitCode, report, seconds } = await check(['--wait', '--interval', '40', '--timeout', '100', 'ci.yml'], forge({ 'ci.yml': [[running]] }));
    assert.deepEqual([exitCode, report.timedOut, report.verdict, seconds], [EXIT.TIMEOUT, true, 'wait', 100]);
  });
});

describe('errors', () => {
  test('a workflow that does not exist is an error, not an absent run', async () => {
    const { exitCode, error, report } = await check(['typo.yml'], forge({}));
    assert.deepEqual([exitCode, report], [EXIT.ERROR, undefined]);
    assert.match(error, /typo\.yml.*Not Found/);
  });

  test('usage errors have their own exit status', async () => {
    assert.equal(await main(['--sha', sha, 'ci.yml'], { stdout: { write() {} }, stderr: { write() {} } }), EXIT.USAGE, 'the branch is required');
    for (const args of [[], ['CI'], ['ci.yml', '--sha', 'abc123'], ['ci.yml', '--interval', 'soon'], ['ci.yml', '--unknown']]) {
      assert.equal((await check(args, forge({}))).exitCode, EXIT.USAGE, args.join(' '));
    }
  });
});

describe('CLI with a fake gh', () => {
  const directories = [];
  afterEach(async () => { await Promise.all(directories.splice(0).map((directory) => rm(directory, { recursive: true, force: true }))); });

  async function runCli(gh, ...options) {
    const bin = await mkdtemp(path.join(os.tmpdir(), 'post-merge-watch-'));
    directories.push(bin);
    if (gh) {
      await writeFile(path.join(bin, 'gh'), `#!/bin/sh\n${gh}\n`);
      await chmod(path.join(bin, 'gh'), 0o755);
    }
    return new Promise((resolve) => {
      const child = spawn(process.execPath, [script, '--repo', 'o/r', '--sha', sha, '--branch', 'main', ...options, 'ci.yml'], { cwd: os.tmpdir(), env: { PATH: bin, HOME: os.tmpdir() } });
      let stdout = '';
      child.stdout.on('data', (chunk) => { stdout += chunk; });
      child.on('close', (code) => resolve({ code, stdout }));
    });
  }

  test('prints one JSON report from outside the skill directory', async () => {
    const { code, stdout } = await runCli(`echo '${JSON.stringify({ workflow_runs: [workflowRun({ status: 'queued', conclusion: null })] })}'`);
    assert.equal(code, EXIT.OK);
    assert.deepEqual([JSON.parse(stdout).sha, JSON.parse(stdout).verdict], [sha, 'wait']);
  });

  test('reports the last known state at a real deadline', async () => {
    const body = JSON.stringify({ workflow_runs: [workflowRun({ status: 'queued', conclusion: null })] });
    const { code, stdout } = await runCli(`echo '${body}'`, '--wait', '--interval', '0.2', '--timeout', '0.5');
    const [item] = JSON.parse(stdout).workflows;
    assert.deepEqual([code, item.state, item.runId], [EXIT.TIMEOUT, 'pending', 1]);
  });

  test('the timeout also stops a gh call that hangs', async () => {
    const started = Date.now();
    const { code, stdout } = await runCli('/bin/sleep 4', '--wait', '--timeout', '0.3');
    assert.deepEqual([code, JSON.parse(stdout).workflows[0].state], [EXIT.TIMEOUT, 'unknown']);
    assert.ok(Date.now() - started < 2500, 'it must not wait for gh to return');
  });

  test('reports a missing or unauthenticated gh with its own exit status', async () => {
    assert.equal((await runCli()).code, EXIT.GH_MISSING);
    assert.equal((await runCli('echo "please run: gh auth login" >&2; exit 4')).code, EXIT.GH_UNAUTHENTICATED);
  });
});
