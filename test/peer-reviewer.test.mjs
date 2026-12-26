import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'bun:test';
import { parseDocument } from 'yaml';
import { readAgents } from '../plugins/agents.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

// Mirrors OpenCode's matcher, which treats a backslash as a slash and a trailing " *" as optional.
const matches = (pattern, value) => new RegExp(
  `^${pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*').replaceAll('?', '.').replace(/ \.\*$/, '( .*)?')}$`,
  's',
).test(value.replaceAll('\\', '/'));

// OpenCode applies the last matching rule.
function decide(agent, action, resource) {
  return agent.permissions.findLast((rule) => matches(rule.action, action) && matches(rule.resource, resource))?.effect;
}

test('peer-reviewer replaces reviewer, with no alias', async () => {
  const ids = (await readAgents()).map((agent) => agent.id);
  assert.ok(ids.includes('peer-reviewer'));
  assert.equal(ids.includes('reviewer'), false);
  const links = await readdir(path.join(root, 'com.github.copilot/agents'));
  assert.ok(links.includes('peer-reviewer.agent.md'));
  assert.equal(links.includes('reviewer.agent.md'), false);
});

test('no shipped agent or skill still selects the reviewer agent', async () => {
  for (const directory of ['agents', 'skills']) {
    const entries = await readdir(path.join(root, directory), { recursive: true, withFileTypes: true });
    for (const entry of entries.filter((item) => item.isFile() && item.name.endsWith('.md'))) {
      const file = path.join(entry.parentPath, entry.name);
      const text = await readFile(file, 'utf8');
      assert.doesNotMatch(text, /(?<![\w-])reviewer (sub)?agent|(?<![\w/-])`reviewer`|\]\(reviewer\.md|(Use|to|run) reviewer\b/, path.relative(root, file));
    }
  }
});

test('OpenCode lets peer-reviewer run any command, work in any directory, and use any skill or agent', async () => {
  const [reviewer] = await readAgents(undefined, ['peer-reviewer']);
  assert.equal(reviewer.mode, 'subagent');
  assert.equal(reviewer.model, undefined);
  for (const [action, resource] of [
    ['read', 'src/app.js'],
    ['shell', 'gh pr checkout 12'],
    ['shell', 'git merge --no-commit origin/main'],
    ['shell', 'git clone https://github.com/o/r "$(mktemp -d)"'],
    ['shell', 'make test > test.log 2>&1'],
    ['external_directory', '/tmp/review-12/*'],
    ['subagent', 'any-other-agent'],
    ['skill', 'any-skill'],
  ]) {
    assert.equal(decide(reviewer, action, resource), 'allow', `${action} ${resource}`);
  }
  for (const [action, resource] of [
    ['edit', 'src/app.js'],
    ['read', 'config/.env'],
    ['any-connected-tool', 'x'],
  ]) {
    assert.equal(decide(reviewer, action, resource), 'deny', `${action} ${resource}`);
  }
});

// With any shell deny rule, OpenCode refuses every command that its scanner cannot analyze.
test('peer-reviewer has no shell deny rule', async () => {
  const [reviewer] = await readAgents(undefined, ['peer-reviewer']);
  assert.deepEqual(reviewer.permissions.filter((rule) => rule.action === 'shell' && rule.effect === 'deny'), []);
});

test('the prompt keeps the boundaries that permissions no longer enforce', async () => {
  const [reviewer] = await readAgents(undefined, ['peer-reviewer']);
  const boundaries = reviewer.system.split('## Run the Work')[1]?.split('\n## ')[0] ?? '';
  assert.match(boundaries, /temporary directory/);
  assert.match(boundaries, /Never push, merge/);
  assert.match(boundaries, /refused, do not seek the same effect/);
});

test('agents that judge work are not told that they are subagents', async () => {
  for (const agent of await readAgents(undefined, ['peer-reviewer', 'adversarial', 'security-analyst'])) {
    assert.doesNotMatch(agent.system, /subagent|spawned|being (observed|watched|evaluated)/i, agent.id);
  }
  for (const file of ['README.md', 'agents/orchestrator.md', 'skills/code-crafting/SKILL.md']) {
    const text = await readFile(path.join(root, file), 'utf8');
    assert.doesNotMatch(text, /(peer-reviewer|adversarial|security-analyst)`? subagent/, file);
  }
});

test('Claude Code, Copilot CLI, and Cursor get tools that match an open shell', async () => {
  const source = await readFile(path.join(root, 'com.github.copilot/agents/peer-reviewer.agent.md'), 'utf8');
  const [, frontmatter] = /^---\n([\s\S]*?)\n---\n/.exec(source);
  const fields = parseDocument(frontmatter).toJS();
  assert.deepEqual(fields.tools.sort(), ['Agent', 'Bash', 'Glob', 'Grep', 'Read', 'Skill', 'WebFetch', 'WebSearch']);
  // Cursor's readonly would block builds and tests.
  assert.equal(fields.readonly, undefined);
});
