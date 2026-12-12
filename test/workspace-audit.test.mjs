import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, test } from 'bun:test';
import { audit, EXIT, main, run } from '../skills/principle-dispose-owned-resources/scripts/workspace-audit.mjs';

const script = fileURLToPath(new URL('../skills/principle-dispose-owned-resources/scripts/workspace-audit.mjs', import.meta.url));
const gitEnv = {
  ...process.env,
  GIT_CONFIG_GLOBAL: os.devNull,
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 'Test',
  GIT_AUTHOR_EMAIL: 'test@example.com',
  GIT_COMMITTER_NAME: 'Test',
  GIT_COMMITTER_EMAIL: 'test@example.com',
};

let root;
let repo;
const tips = {};

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, env: gitEnv, encoding: 'utf8' }).trim();
}

function commit(cwd, file) {
  writeFileSync(path.join(cwd, file), `${file}\n`);
  git(cwd, 'add', file);
  git(cwd, 'commit', '-q', '-m', file);
  return git(cwd, 'rev-parse', 'HEAD');
}

function worktree(name, { push = true } = {}) {
  const dir = path.join(root, name);
  git(repo, 'worktree', 'add', '-q', '-b', `feat/${name}`, dir, 'main');
  tips[name] = commit(dir, `${name}.txt`);
  if (push) git(dir, 'push', '-q', '-u', 'origin', `feat/${name}`);
  return dir;
}

beforeAll(() => {
  root = mkdtempSync(path.join(os.tmpdir(), 'workspace-audit-'));
  repo = path.join(root, 'repo');
  git(root, 'init', '-q', '--bare', '-b', 'main', 'remote.git');
  git(root, 'init', '-q', '-b', 'main', 'repo');
  commit(repo, 'README.md');
  git(repo, 'remote', 'add', 'origin', path.join(root, 'remote.git'));
  git(repo, 'push', '-q', '-u', 'origin', 'main');
  git(repo, 'remote', 'set-head', 'origin', 'main');

  writeFileSync(path.join(worktree('dirty'), 'scratch.txt'), 'uncommitted\n');
  worktree('unpushed', { push: false });
  worktree('open');
  worktree('closed');
  worktree('nopr');

  // Squash-merged: the tip is not on main and its remote branch is deleted.
  worktree('squash');
  git(repo, 'push', '-q', 'origin', '--delete', 'feat/squash');
  git(repo, 'fetch', '-q', '--prune');

  // Merged by ancestry: main fast-forwards to the branch.
  worktree('merged');
  git(repo, 'merge', '-q', '--ff-only', 'feat/merged');
  git(repo, 'push', '-q', 'origin', 'main');

  rmSync(worktree('gone'), { recursive: true, force: true });
  git(repo, 'worktree', 'add', '-q', '--detach', path.join(root, 'detached'), 'feat/open');
  // A worktree whose gitfile no longer points to a repository.
  const broken = path.join(root, 'broken');
  git(repo, 'worktree', 'add', '-q', '--detach', broken, 'main');
  writeFileSync(path.join(broken, '.git'), `gitdir: ${path.join(root, 'nowhere')}\n`);
  git(repo, 'branch', 'loose', 'feat/open');
  // Pushed commits added after a merged pull request.
  git(repo, 'branch', 'after-merge', 'feat/open');
  git(repo, 'push', '-q', 'origin', 'after-merge');
  git(repo, 'branch', 'loose-merged', 'main');
});

afterAll(() => {
  if (root) rmSync(root, { recursive: true, force: true });
});

const fakePullRequests = () => ({
  'feat/open': [{ number: 3, state: 'OPEN', mergedAt: null, url: 'https://example.test/pr/3', headRefOid: tips.open }],
  'feat/closed': [{ number: 4, state: 'CLOSED', mergedAt: null, url: 'https://example.test/pr/4', headRefOid: tips.closed }],
  'feat/squash': [
    { number: 5, state: 'CLOSED', mergedAt: null, url: 'https://example.test/pr/5', headRefOid: tips.squash },
    { number: 6, state: 'MERGED', mergedAt: '2026-01-01T00:00:00Z', url: 'https://example.test/pr/6', headRefOid: tips.squash },
  ],
  'after-merge': [{ number: 9, state: 'MERGED', mergedAt: '2026-01-04T00:00:00Z', url: 'https://example.test/pr/9', headRefOid: '0'.repeat(40) }],
  'feat/merged': [{ number: 7, state: 'MERGED', mergedAt: '2026-01-02T00:00:00Z', url: 'https://example.test/pr/7', headRefOid: tips.merged }],
});

function fakeForge(respond) {
  const calls = [];
  const runner = async (command, args, options) => {
    if (command !== 'gh') return run(command, args, options);
    calls.push(args);
    return respond(args);
  };
  return { runner, calls };
}

const answering = (prs) => (args) => {
  const head = args[args.indexOf('--head') + 1];
  return { code: 0, missing: false, stdout: JSON.stringify(prs[head] ?? []), stderr: '' };
};

function byName(report) {
  const result = {};
  for (const item of report.worktrees) result[path.basename(item.path)] = item;
  for (const item of report.branches) result[`branch:${item.branch}`] = item;
  return result;
}

function snapshot() {
  const listing = git(repo, 'worktree', 'list', '--porcelain');
  const statuses = listing.split('\n').filter((line) => line.startsWith('worktree '))
    .map((line) => line.slice('worktree '.length))
    .map((dir) => { try { return git(dir, 'status', '--porcelain'); } catch { return 'missing'; } });
  return {
    listing,
    statuses,
    refs: git(repo, 'for-each-ref'),
    index: readFileSync(path.join(repo, '.git', 'index')).toString('base64'),
  };
}

test('classifies every worktree and branch from git facts and forge state', async () => {
  const { runner } = fakeForge(answering(fakePullRequests()));
  const report = await audit({ repo, runner });
  const items = byName(report);
  assert.equal(report.base, 'origin/main');
  assert.equal(report.forge.status, 'available');
  assert.match(report.note, /cannot tell which task owns/);
  assert.equal(items.repo.classification, 'main');
  assert.equal(items.dirty.classification, 'in-use');
  assert.equal(items.dirty.uncommitted, 1);
  assert.equal(items.unpushed.classification, 'in-use');
  assert.equal(items.unpushed.unpushed, 1);
  assert.equal(items.unpushed.upstream, null);
  assert.equal(items.open.classification, 'open-pr');
  assert.equal(items.open.pr.number, 3);
  assert.equal(items.closed.classification, 'closed-pr');
  assert.equal(items.nopr.classification, 'no-pr');
  assert.equal(items.squash.classification, 'integrated');
  assert.equal(items.squash.mergedByAncestry, false);
  assert.equal(items.squash.unpushed, 1);
  assert.deepEqual(items.squash.upstream, { name: 'origin/feat/squash', exists: false });
  assert.equal(items.squash.pr.number, 6);
  assert.equal(items.merged.classification, 'integrated');
  assert.equal(items.merged.mergedByAncestry, true);
  assert.equal(items.gone.classification, 'missing');
  assert.equal(items.gone.exists, false);
  assert.equal(items.gone.prunable, true);
  assert.equal(items.detached.classification, 'detached');
  assert.equal(items.detached.branch, null);
  assert.equal(items.broken.classification, 'in-use');
  assert.equal(items.broken.uncommitted, null);
  assert.match(items.broken.statusError, /not a git repository|does not point to a valid repository/i);
  assert.equal(items['branch:loose'].classification, 'no-pr');
  assert.equal(items['branch:after-merge'].classification, 'no-pr');
  assert.equal(items['branch:after-merge'].pr.state, 'MERGED');
  assert.equal(items['branch:loose-merged'].classification, 'integrated');
  assert.equal(report.branches.some((item) => item.branch === 'main'), false);
  assert.equal(Object.values(report.summary).reduce((sum, value) => sum + value, 0), report.worktrees.length + report.branches.length);
});

test('a new commit after a squash merge counts as unintegrated work', async () => {
  const prs = fakePullRequests();
  prs['feat/unpushed'] = [{ number: 8, state: 'MERGED', mergedAt: '2026-01-03T00:00:00Z', url: 'https://example.test/pr/8', headRefOid: '0'.repeat(40) }];
  const { runner } = fakeForge(answering(prs));
  const items = byName(await audit({ repo, runner }));
  assert.equal(items.unpushed.classification, 'in-use');
});

test('--no-forge skips gh and keeps the git-derived classifications', async () => {
  const { runner, calls } = fakeForge(answering(fakePullRequests()));
  const report = await audit({ repo, forge: false, runner });
  const items = byName(report);
  assert.equal(calls.length, 0);
  assert.equal(report.forge.status, 'disabled');
  assert.equal(items.open.pr.state, 'UNKNOWN');
  assert.equal(items.open.classification, 'pr-unknown');
  assert.equal(items.merged.classification, 'integrated');
  assert.equal(items.dirty.classification, 'in-use');
  assert.equal(items.gone.classification, 'missing');
});

test('reports a missing gh as unknown pull request state and stops calling it', async () => {
  const { runner, calls } = fakeForge(() => ({ code: null, missing: true, stdout: '', stderr: 'spawn gh ENOENT' }));
  const report = await audit({ repo, runner });
  assert.equal(calls.length, 1);
  assert.equal(report.forge.status, 'unavailable');
  assert.match(report.forge.reason, /gh not found/);
  const items = byName(report);
  assert.equal(items.open.pr.state, 'UNKNOWN');
  assert.match(items.open.pr.reason, /gh not found/);
  assert.equal(items.open.classification, 'pr-unknown');
  assert.equal(items.dirty.uncommitted, 1);
});

test('reports an unauthenticated gh as unknown pull request state', async () => {
  const { runner, calls } = fakeForge(() => ({ code: 4, missing: false, stdout: '', stderr: 'To get started with GitHub CLI, please run:  gh auth login\n' }));
  const report = await audit({ repo, runner });
  assert.equal(calls.length, 1);
  assert.equal(report.forge.status, 'unavailable');
  assert.match(report.forge.reason, /gh not authenticated/);
  assert.equal(byName(report).nopr.classification, 'pr-unknown');
});

test('the audit modifies nothing', async () => {
  const before = snapshot();
  const { runner } = fakeForge(answering(fakePullRequests()));
  await audit({ repo, runner });
  await audit({ repo, forge: false, runner });
  assert.deepEqual(snapshot(), before);
});

function cli(args, { cwd, pathDirs }) {
  return spawnSync(process.execPath, [script, ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, PATH: pathDirs.join(path.delimiter) },
  });
}

function binDir(name, { gh } = {}) {
  const dir = path.join(root, name);
  mkdirSync(dir, { recursive: true });
  symlinkSync(Bun.which('git'), path.join(dir, 'git'));
  if (gh) {
    writeFileSync(path.join(dir, 'gh'), gh);
    chmodSync(path.join(dir, 'gh'), 0o755);
  }
  return dir;
}

test('the documented invocation works from outside the skill directory', () => {
  const bin = binDir('bin-gh', { gh: '#!/bin/sh\necho "[]"\n' });
  const result = cli(['--repo', repo], { cwd: os.tmpdir(), pathDirs: [bin] });
  assert.equal(result.status, EXIT.OK, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.forge.status, 'available');
  assert.equal(byName(report).nopr.classification, 'no-pr');
  const fromRepo = cli(['--no-forge'], { cwd: path.join(root, 'dirty'), pathDirs: [bin] });
  assert.equal(fromRepo.status, EXIT.OK, fromRepo.stderr);
  assert.equal(JSON.parse(fromRepo.stdout).repository, repo);
});

test('exits 3 with git-derived data when gh is not on PATH', () => {
  const result = cli(['--repo', repo], { cwd: root, pathDirs: [binDir('bin-no-gh')] });
  assert.equal(result.status, EXIT.FORGE_UNAVAILABLE, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.match(report.forge.reason, /gh not found/);
  assert.equal(byName(report).merged.classification, 'integrated');
});

test('exits 3 when gh is not authenticated', () => {
  const bin = binDir('bin-gh-unauth', { gh: '#!/bin/sh\necho "To get started with GitHub CLI, please run:  gh auth login" >&2\nexit 4\n' });
  const result = cli(['--repo', repo], { cwd: root, pathDirs: [bin] });
  assert.equal(result.status, EXIT.FORGE_UNAVAILABLE);
  assert.match(JSON.parse(result.stdout).forge.reason, /gh not authenticated/);
});

test('reports usage and repository errors with their exit statuses', async () => {
  const output = () => {
    const chunks = [];
    return { chunks, write: (chunk) => chunks.push(chunk) };
  };
  const stdout = output();
  const stderr = output();
  assert.equal(await main(['--base'], { stdout, stderr }), EXIT.USAGE);
  assert.equal(await main(['--delete'], { stdout, stderr }), EXIT.USAGE);
  assert.equal(await main(['--repo', root, '--no-forge'], { stdout, stderr }), EXIT.ERROR);
  assert.equal(await main(['--repo', repo, '--base', 'no-such-branch', '--no-forge'], { stdout, stderr }), EXIT.ERROR);
  assert.equal(stdout.chunks.length, 0);
  assert.match(stderr.chunks.join(''), /not a Git repository/);
  assert.match(stderr.chunks.join(''), /does not resolve to a commit/);
  const help = output();
  assert.equal(await main(['--help'], { stdout: help, stderr }), EXIT.OK);
  assert.match(help.chunks.join(''), /--no-forge/);
});

test('reports a missing origin/HEAD instead of guessing the base', async () => {
  const bare = path.join(root, 'no-remote');
  git(root, 'init', '-q', '-b', 'main', 'no-remote');
  commit(bare, 'README.md');
  await assert.rejects(() => audit({ repo: bare, forge: false }), /origin\/HEAD is not set; pass --base/);
  const report = await audit({ repo: bare, base: 'main', forge: false });
  assert.equal(report.worktrees[0].classification, 'main');
});
