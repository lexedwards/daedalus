import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'bun:test';
import { Agent } from '@opencode/plugin';
import { parseDocument } from 'yaml';
import { readAgents } from '../plugins/agents.mjs';

const matches = (pattern, value) => new RegExp(
  `^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*')}$`,
).test(value);

// OpenCode applies the last matching rule.
function decide(agent, action, resource) {
  return agent.permissions.findLast((rule) => matches(rule.action, action) && matches(rule.resource, resource))?.effect;
}

test('OpenCode registers security-analyst read-only, without shell or delegation', async () => {
  const [analyst] = await readAgents(undefined, ['security-analyst']);
  assert.equal(analyst.mode, 'subagent');
  assert.equal(analyst.model, undefined);

  for (const [action, resource] of [
    ['edit', 'src/app.js'],
    ['shell', 'git status'],
    ['subagent', 'minion'],
    ['external_directory', '/etc/*'],
    ['skill', 'code-crafting'],
  ]) {
    assert.equal(decide(analyst, action, resource), 'deny', `${action} ${resource}`);
  }

  for (const [action, resource] of [
    ['read', 'src/app.js'],
    ['glob', '**/*.lock'],
    ['grep', 'eval'],
    ['webfetch', 'https://osv.dev/'],
    ['websearch', 'CWE-22'],
  ]) {
    assert.equal(decide(analyst, action, resource), 'allow', `${action} ${resource}`);
  }
});

test('OpenCode denies security-analyst direct reads of environment files', async () => {
  const [analyst] = await readAgents(undefined, ['security-analyst']);
  assert.equal(Agent.Info.default('example').permissions.some((rule) => rule.resource === '*.env'), true);
  assert.equal(decide(analyst, 'read', 'config/.env'), 'deny');
  assert.equal(decide(analyst, 'read', '.env.production'), 'deny');
  assert.equal(decide(analyst, 'read', '.env.example'), 'allow');
});

test('OpenCode lets security-analyst load every principle its prompt links', async () => {
  const [analyst] = await readAgents(undefined, ['security-analyst']);
  const linked = [...analyst.system.matchAll(/\]\(\.\.\/skills\/([^/)]+)\/SKILL\.md\)/g)].map((match) => match[1]);
  assert.ok(linked.length > 0);
  for (const id of linked) assert.equal(decide(analyst, 'skill', id), 'allow', id);
});

test('Claude Code and Copilot CLI get an exclusive allowlist of read, search, and web tools', async () => {
  for (const file of ['../agents/security-analyst.md', '../com.github.copilot/agents/security-analyst.agent.md']) {
    const source = await readFile(new URL(file, import.meta.url), 'utf8');
    const [, frontmatter] = /^---\n([\s\S]*?)\n---\n/.exec(source);
    assert.deepEqual(
      parseDocument(frontmatter).toJS().tools.split(', ').sort(),
      ['Glob', 'Grep', 'Read', 'WebFetch', 'WebSearch'],
    );
    // Hosts that ignore the allowlist rely on this rule.
    assert.match(source, /Never modify files, run commands, or delegate work\./);
  }
});
