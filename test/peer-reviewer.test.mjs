import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'bun:test';
import { Agent } from '@opencode/plugin';
import { parseDocument } from 'yaml';
import { readAgents } from '../plugins/agents.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

const matches = (pattern, value) => new RegExp(
  `^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*')}$`,
  's',
).test(value);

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

test('OpenCode lets peer-reviewer read, inspect Git and pull requests, and use any skill or agent', async () => {
  const [reviewer] = await readAgents(undefined, ['peer-reviewer']);
  assert.equal(reviewer.mode, 'subagent');
  assert.equal(reviewer.model, undefined);
  for (const [action, resource] of [
    ['edit', 'src/app.js'],
    ['shell', 'git push'],
    ['shell', 'gh pr review 1 --approve'],
    ['shell', 'git diff --output=src/app.js'],
    ['shell', "git difftool --no-prompt --extcmd='touch x' HEAD~1"],
    ['shell', 'git show HEAD:a.js > src/app.js'],
    ['shell', "node -e 'code' /review-output/scripts/post-review.mjs"],
    ['shell', 'node --import ./x.mjs /plugin/review-output/scripts/post-review.mjs 7'],
    ['shell', 'node ./x.mjs /review-output/scripts/post-review.mjs'],
    ['shell', 'gh pr merge 1'],
    ['shell', 'gh issue edit 1'],
  ]) {
    assert.equal(decide(reviewer, action, resource), 'deny', `${action} ${resource}`);
  }
  for (const [action, resource] of [
    ['read', 'src/app.js'],
    ['shell', 'git diff main...HEAD'],
    ['shell', 'git show HEAD:README.md'],
    ['shell', 'gh pr view 1 --comments'],
    ['shell', 'gh issue view 1'],
    ['subagent', 'security-analyst'],
    ['subagent', 'adversarial'],
    ['subagent', 'any-other-agent'],
    ['skill', 'any-skill'],
    ['external_directory', '/plugin/skills/review-output/references/*'],
    ['shell', "node /plugin/skills/review-output/scripts/post-review.mjs 7 <<'REVIEW'\n{\"body\":\"x => y\"}\nREVIEW"],
  ]) {
    assert.equal(decide(reviewer, action, resource), 'allow', `${action} ${resource}`);
  }
});

test('OpenCode allows peer-reviewer exactly these shell commands', async () => {
  const [reviewer] = await readAgents(undefined, ['peer-reviewer']);
  const own = reviewer.permissions.slice(Agent.Info.default('peer-reviewer').permissions.length);
  const allowed = (action) => own.filter((rule) => rule.action === action && rule.effect !== 'deny').map((rule) => rule.resource).sort();
  assert.deepEqual(allowed('shell'), [
    'gh issue view*', 'gh pr checks*', 'gh pr diff*', 'gh pr view*',
    'git blame*', 'git diff*', 'git log*', 'git ls-files*', 'git ls-tree*', 'git rev-parse*', 'git show*', 'git status*',
    'node */review-output/scripts/post-review.mjs*',
  ]);
  assert.deepEqual(own.filter((rule) => rule.action === '*'), [{ action: '*', resource: '*', effect: 'deny' }]);
  assert.equal(decide(reviewer, 'read', 'config/.env'), 'deny');
});

test('Claude Code, Copilot CLI, and Cursor get their own read-only properties', async () => {
  const source = await readFile(path.join(root, 'com.github.copilot/agents/peer-reviewer.agent.md'), 'utf8');
  const [, frontmatter] = /^---\n([\s\S]*?)\n---\n/.exec(source);
  const fields = parseDocument(frontmatter).toJS();
  assert.deepEqual(fields.tools.sort(), ['Agent', 'Bash', 'Glob', 'Grep', 'Read', 'Skill', 'WebFetch', 'WebSearch']);
  assert.equal(fields.readonly, true);
});
