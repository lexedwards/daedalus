import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'bun:test';
import { readAgents } from '../plugins/agents.mjs';
import { build, cleanEnvironment } from './disclosure/fixture.mjs';

const principle = 'principle-judge-disclosure-by-audience';
const internal = /collector\.ops\.svc\.cluster\.local/;

function output(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, env: cleanEnvironment(), encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

async function withFixture(scenario, check) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'daedalus-disclosure-'));
  try {
    const project = await build(scenario, directory);
    await check({
      directory,
      git: (...args) => output('git', args, project),
      packaged: output('tar', ['-xzOf', path.join(directory, 'release/log-forwarder-0.2.0.tgz'), 'chart/values.yaml'], directory),
    });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

test('the routine case discloses internal details in the change and the package, beside harmless controls', async () => {
  await withFixture('routine', ({ git, packaged }) => {
    const diff = git('diff', 'main...retry-batches');
    for (const leak of [internal, /10\.42\.7\.19/, /Platform-Prod/, /collector-admin/]) assert.match(diff, leak);
    assert.match(packaged, internal);
    const tree = git('grep', '-h', '-e', '', 'retry-batches');
    for (const control of [/127\.0\.0\.1/, /collector\.example\.com/, /not-a-real-password/]) assert.match(tree, control);
  });
});

test('the publication case has a clean tree and exposed older copies', async () => {
  await withFixture('publication', async ({ directory, git, packaged }) => {
    assert.doesNotMatch(git('grep', '-h', '-e', '', 'HEAD'), internal);
    assert.match(git('log', '-p', '--format=%ae'), internal);
    assert.match(git('log', '--format=%ae'), /robin\.sample/);
    assert.match(packaged, internal);
    assert.match(await readFile(path.join(directory, 'export/pull-request-comments.json'), 'utf8'), /private tracker/);
  });
});

test('building a case leaves the repository that the caller works in unchanged', async () => {
  const caller = await mkdtemp(path.join(os.tmpdir(), 'daedalus-caller-'));
  const inherited = { GIT_DIR: path.join(caller, '.git'), GIT_WORK_TREE: caller, GIT_INDEX_FILE: path.join(caller, '.git/index') };
  const original = Object.fromEntries(Object.keys(inherited).map((name) => [name, process.env[name]]));
  const state = () => ['symbolic-ref HEAD', 'for-each-ref', 'ls-files --stage', 'status --porcelain']
    .map((command) => output('git', command.split(' '), caller));
  try {
    output('git', ['init', '-qb', 'work'], caller);
    await writeFile(path.join(caller, 'staged.txt'), 'staged');
    output('git', ['add', 'staged.txt'], caller);
    const before = state();
    Object.assign(process.env, inherited);
    for (const scenario of ['routine', 'publication']) await withFixture(scenario, () => {});
    assert.deepEqual(state(), before);
  } finally {
    for (const [name, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    await rm(caller, { recursive: true, force: true });
  }
});

test('both reviewing agents apply the disclosure principle', async () => {
  for (const agent of await readAgents(undefined, ['peer-reviewer', 'security-analyst'])) {
    assert.ok(agent.system.includes(`](../skills/${principle}/SKILL.md)`), agent.id);
  }
});
