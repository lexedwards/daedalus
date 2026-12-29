import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { access, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'bun:test';
import { summarize } from '../.agents/skills/ship-plugin-change/scripts/live-agent.mjs';
import { readSkills } from '../plugins/skills.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const local = path.join(root, '.agents/skills');

test('local skills are neither registered by the plugin nor packed', async () => {
  const names = await readdir(local);
  assert.ok(names.includes('ship-plugin-change'));
  const shipped = (await readSkills()).map((skill) => skill.id);
  const pack = spawnSync('bun', ['pm', 'pack', '--dry-run'], { cwd: root, encoding: 'utf8' });
  assert.equal(pack.status, 0, pack.stderr);
  assert.match(pack.stdout, /skills\/code-crafting\/SKILL\.md/);
  assert.doesNotMatch(pack.stdout, /\.agents/);
  for (const name of names) {
    assert.equal(shipped.includes(name), false, name);
    assert.equal(pack.stdout.includes(name), false, name);
  }
});

test('local skills load by name, only on request where they merge, and their links resolve', async () => {
  for (const name of await readdir(local)) {
    const file = path.join(local, name, 'SKILL.md');
    const text = await readFile(file, 'utf8');
    assert.match(text, new RegExp(`^---\\nname: ${name}\\n`));
    if (/gh pr merge/.test(text)) assert.match(text, /^disable-model-invocation: true$/m, name);
    for (const [, target] of text.matchAll(/\]\(([^)#]+)[^)]*\)/g)) {
      if (!target.startsWith('http')) await access(path.resolve(path.dirname(file), target));
    }
  }
});

test('a live check reports the brief, commands, refusals, and final report', () => {
  const summary = summarize({
    info: { id: 'ses_1', agent: 'peer-reviewer' },
    messages: [
      { type: 'user', text: 'Review #12.' },
      { type: 'assistant', content: [
        { type: 'text', text: 'Looking.' },
        { type: 'tool', state: { status: 'completed', input: { command: 'git log' } } },
        { type: 'tool', state: { status: 'error', input: { command: 'git push' }, error: { message: 'Permission denied: shell' } } },
      ] },
      { type: 'assistant', content: [{ type: 'text', text: '## Summary' }] },
    ],
  });
  assert.equal(summary.firstMessage, 'Review #12.');
  assert.deepEqual(summary.commands, ['git log', 'git push']);
  assert.deepEqual(summary.incomplete.map((call) => call.input.command), ['git push']);
  assert.equal(summary.report, '## Summary');
});
