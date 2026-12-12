#!/usr/bin/env node
// Read-only audit of a Git repository's worktrees and local branches.
// Reports facts for disposal decisions; it never deletes or modifies anything.
// Usage and exit statuses: ../references/workspace-audit.md, or --help.
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const EXIT = { OK: 0, ERROR: 1, USAGE: 2, FORGE_UNAVAILABLE: 3 };

export const NOTE = 'Facts only. The audit cannot tell which task owns a resource: attribute ownership before disposing of anything.';

const USAGE = `Usage: workspace-audit.mjs [--repo <path>] [--base <ref>] [--no-forge]

Read-only audit of worktrees and local branches, printed as JSON.

  --repo <path>  Repository to audit. Default: the current directory.
  --base <ref>   Integration branch for merge checks. Default: origin/HEAD.
  --no-forge     Skip pull request lookups through gh.
  -h, --help     Show this help.

Exit status: 0 complete, 1 error, 2 usage error, 3 pull request state unknown.`;

// Environment for every child process: no optional Git locks (git status would
// otherwise refresh the index), and no gh prompts or update checks.
const CHILD_ENV = {
  ...process.env,
  GIT_OPTIONAL_LOCKS: '0',
  GIT_TERMINAL_PROMPT: '0',
  GH_PROMPT_DISABLED: '1',
  GH_NO_UPDATE_NOTIFIER: '1',
};

export function run(command, args, { cwd } = {}) {
  return new Promise((resolve) => {
    execFile(command, args, { cwd, env: CHILD_ENV, maxBuffer: 64 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error?.code === 'ENOENT' && typeof error.errno === 'number') {
        resolve({ code: null, missing: true, stdout: '', stderr: String(error.message) });
        return;
      }
      resolve({ code: error ? (typeof error.code === 'number' ? error.code : 1) : 0, missing: false, stdout, stderr });
    });
  });
}

export class AuditError extends Error {
  constructor(message, exitCode = EXIT.ERROR) {
    super(message);
    this.exitCode = exitCode;
  }
}

export function parseArgs(argv) {
  const options = { repo: undefined, base: undefined, forge: true, help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '-h' || arg === '--help') options.help = true;
    else if (arg === '--no-forge') options.forge = false;
    else if (arg === '--repo' || arg === '--base') {
      const value = argv[index + 1];
      if (value === undefined || value.startsWith('--')) throw new AuditError(`${arg} requires a value`, EXIT.USAGE);
      options[arg.slice(2)] = value;
      index += 1;
    } else throw new AuditError(`unknown argument: ${arg}`, EXIT.USAGE);
  }
  return options;
}

export function parseWorktrees(porcelain) {
  return porcelain.split(/\n\n+/).filter((block) => block.trim()).map((block) => {
    const entry = { path: '', head: null, branch: null, detached: false, bare: false, locked: false, prunable: false };
    for (const line of block.split('\n')) {
      const [key, ...rest] = line.split(' ');
      const value = rest.join(' ');
      if (key === 'worktree') entry.path = value;
      else if (key === 'HEAD') entry.head = value;
      else if (key === 'branch') entry.branch = value.replace(/^refs\/heads\//, '');
      else if (key === 'detached') entry.detached = true;
      else if (key === 'bare') entry.bare = true;
      else if (key === 'locked') entry.locked = true;
      else if (key === 'prunable') entry.prunable = true;
    }
    return entry;
  });
}

// Choose the pull request that best describes a branch: any merged one first,
// then an open one, then the most recent closed one.
export function summarizePullRequests(list) {
  if (list.length === 0) return { state: 'NONE' };
  const rank = { MERGED: 0, OPEN: 1, CLOSED: 2 };
  const [chosen] = [...list].sort((a, b) => (rank[a.state] ?? 3) - (rank[b.state] ?? 3) || b.number - a.number);
  return {
    state: chosen.state,
    number: chosen.number,
    url: chosen.url,
    mergedAt: chosen.mergedAt || null,
    headRefOid: chosen.headRefOid || null,
    count: list.length,
  };
}

export function classify(item) {
  if (item.primary || item.isBase) return 'main';
  if (item.exists === false) return 'missing';
  // An unreadable status or count may hide work, so it counts as in use.
  if (item.uncommitted > 0 || item.uncommitted === null || item.unpushed === null) return 'in-use';
  if (item.unpushed > 0 && !item.integrated) return 'in-use';
  if (item.integrated) return 'integrated';
  if (!item.branch) return 'detached';
  if (item.pr.state === 'OPEN') return 'open-pr';
  if (item.pr.state === 'CLOSED') return 'closed-pr';
  // A merged pull request that does not cover the tip leaves later commits unreviewed.
  if (item.pr.state === 'NONE' || item.pr.state === 'MERGED') return 'no-pr';
  return 'pr-unknown';
}

function firstLine(text) {
  return String(text).trim().split('\n')[0] || 'no output';
}

async function git(runner, cwd, args) {
  const result = await runner('git', args, { cwd });
  if (result.missing) throw new AuditError('git not found on PATH');
  return result;
}

async function gitText(runner, cwd, args) {
  const result = await git(runner, cwd, args);
  if (result.code !== 0) throw new AuditError(`git ${args.join(' ')} failed: ${firstLine(result.stderr)}`);
  return result.stdout.trim();
}

async function count(runner, cwd, args) {
  const result = await git(runner, cwd, args);
  return result.code === 0 ? Number(result.stdout.trim()) : null;
}

async function isAncestor(runner, cwd, commit, of) {
  const result = await git(runner, cwd, ['merge-base', '--is-ancestor', commit, of]);
  if (result.code === 0) return true;
  if (result.code === 1) return false;
  return null;
}

async function resolveBase(runner, cwd, base) {
  if (base) {
    const result = await git(runner, cwd, ['rev-parse', '--verify', '--quiet', `${base}^{commit}`]);
    if (result.code !== 0) throw new AuditError(`base ${base} does not resolve to a commit`);
    return base;
  }
  const result = await git(runner, cwd, ['symbolic-ref', '--quiet', '--short', 'refs/remotes/origin/HEAD']);
  if (result.code !== 0 || !result.stdout.trim()) {
    throw new AuditError('cannot determine the base: origin/HEAD is not set; pass --base <ref>');
  }
  return result.stdout.trim();
}

async function readBranches(runner, cwd) {
  const output = await gitText(runner, cwd, [
    'for-each-ref', '--format=%(refname:short)%00%(objectname)%00%(upstream)%00%(upstream:short)%00%(upstream:track)', 'refs/heads',
  ]);
  const branches = new Map();
  for (const line of output.split('\n').filter(Boolean)) {
    const [name, head, upstreamRef, upstreamShort, track] = line.split('\0');
    branches.set(name, {
      head,
      upstream: upstreamRef ? { name: upstreamShort, exists: !track.includes('gone') } : null,
    });
  }
  return branches;
}

function createForge(runner, cwd, enabled) {
  const state = { status: enabled ? 'unused' : 'disabled', reason: enabled ? null : 'disabled by --no-forge', blocked: null };
  const unknown = (reason) => ({ state: 'UNKNOWN', reason });
  return {
    state,
    async lookup(branch) {
      if (!enabled) return unknown(state.reason);
      if (state.blocked) return unknown(state.blocked);
      const result = await runner('gh', [
        'pr', 'list', '--head', branch, '--state', 'all', '--limit', '100', '--json', 'number,state,mergedAt,url,headRefOid',
      ], { cwd });
      let reason = null;
      if (result.missing) reason = 'gh not found on PATH';
      else if (result.code !== 0 && /auth login|not logged in|authenticat/i.test(result.stderr)) reason = `gh not authenticated: ${firstLine(result.stderr)}`;
      if (reason) {
        state.blocked = reason;
        state.status = 'unavailable';
        state.reason = reason;
        return unknown(reason);
      }
      if (result.code !== 0) {
        state.status = 'partial';
        state.reason = `gh pr list failed: ${firstLine(result.stderr)}`;
        return unknown(state.reason);
      }
      try {
        const pr = summarizePullRequests(JSON.parse(result.stdout));
        if (state.status === 'unused') state.status = 'available';
        return pr;
      } catch {
        state.status = 'partial';
        state.reason = 'gh pr list returned unparseable output';
        return unknown(state.reason);
      }
    },
  };
}

async function describeRef(runner, cwd, base, forge, ref) {
  const facts = {
    upstream: ref.upstream,
    unpushed: await count(runner, cwd, ['rev-list', '--count', ref.head, '--not', '--remotes']),
    aheadOfBase: await count(runner, cwd, ['rev-list', '--count', `${base}..${ref.head}`]),
    mergedByAncestry: await isAncestor(runner, cwd, ref.head, base),
    pr: ref.branch ? await forge.lookup(ref.branch) : { state: 'NONE', reason: 'detached HEAD has no branch' },
  };
  // A squash or rebase merge leaves the branch tip off the base; the merged
  // pull request's head commit shows the tip's content was integrated.
  let prCoversTip = false;
  if (facts.pr.state === 'MERGED' && facts.pr.headRefOid) {
    prCoversTip = facts.pr.headRefOid === ref.head || (await isAncestor(runner, cwd, ref.head, facts.pr.headRefOid)) === true;
  }
  facts.integrated = facts.mergedByAncestry === true || prCoversTip;
  return facts;
}

export async function audit({ repo = process.cwd(), base, forge = true, runner = run } = {}) {
  const cwd = path.resolve(repo);
  if (!existsSync(cwd)) throw new AuditError(`repository path does not exist: ${cwd}`);
  const inside = await git(runner, cwd, ['rev-parse', '--git-dir']);
  if (inside.code !== 0) throw new AuditError(`not a Git repository: ${cwd}`);
  const baseRef = await resolveBase(runner, cwd, base);
  const baseFullName = await gitText(runner, cwd, ['rev-parse', '--symbolic-full-name', baseRef]);
  const baseBranch = baseFullName.replace(/^refs\/(heads\/|remotes\/[^/]+\/)/, '');
  const forgeClient = createForge(runner, cwd, forge);
  const branches = await readBranches(runner, cwd);
  const entries = parseWorktrees(await gitText(runner, cwd, ['worktree', 'list', '--porcelain']));

  const worktrees = [];
  for (const [index, entry] of entries.entries()) {
    const exists = existsSync(entry.path);
    let uncommitted = null;
    let statusError = null;
    if (exists && !entry.bare) {
      const status = await git(runner, entry.path, ['status', '--porcelain']);
      if (status.code === 0) uncommitted = status.stdout.split('\n').filter(Boolean).length;
      else statusError = firstLine(status.stderr);
    }
    const ref = { branch: entry.branch, head: entry.head, upstream: branches.get(entry.branch)?.upstream ?? null };
    const facts = entry.head ? await describeRef(runner, cwd, baseRef, forgeClient, ref) : { pr: { state: 'NONE' } };
    const item = {
      path: entry.path,
      branch: entry.branch,
      head: entry.head,
      detached: entry.detached,
      exists,
      locked: entry.locked,
      prunable: entry.prunable || !exists,
      uncommitted,
      statusError,
      ...facts,
      primary: index === 0,
    };
    item.classification = classify(item);
    worktrees.push(item);
  }

  const checkedOut = new Set(entries.map((entry) => entry.branch).filter(Boolean));
  const unattached = [];
  for (const [name, branch] of branches) {
    if (checkedOut.has(name)) continue;
    const facts = await describeRef(runner, cwd, baseRef, forgeClient, { branch: name, ...branch });
    const isBase = name === baseBranch || branch.upstream?.name === baseRef;
    const item = { branch: name, head: branch.head, ...facts, isBase };
    item.classification = classify(item);
    unattached.push(item);
  }

  const summary = {};
  for (const item of [...worktrees, ...unattached]) summary[item.classification] = (summary[item.classification] ?? 0) + 1;
  const { blocked, ...forgeState } = forgeClient.state;
  return {
    repository: entries[0]?.path ?? cwd,
    base: baseRef,
    forge: forgeState,
    note: NOTE,
    summary,
    worktrees,
    branches: unattached,
  };
}

export function exitCodeFor(report) {
  return report.forge.status === 'unavailable' || report.forge.status === 'partial' ? EXIT.FORGE_UNAVAILABLE : EXIT.OK;
}

export async function main(argv = process.argv.slice(2), { runner = run, stdout = process.stdout, stderr = process.stderr } = {}) {
  try {
    const options = parseArgs(argv);
    if (options.help) {
      stdout.write(`${USAGE}\n`);
      return EXIT.OK;
    }
    const report = await audit({ ...options, runner });
    stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    return exitCodeFor(report);
  } catch (error) {
    if (!(error instanceof AuditError)) throw error;
    stderr.write(`workspace-audit: ${error.message}\n`);
    if (error.exitCode === EXIT.USAGE) stderr.write(`${USAGE}\n`);
    return error.exitCode;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main();
}
