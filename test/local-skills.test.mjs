import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { access, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'bun:test';
import { checkAgent, checkSources, findSession, parseEvents, summarize } from '../.agents/skills/ship-plugin-change/scripts/live-agent.mjs';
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
    const text = (await readFile(file, 'utf8')).replaceAll('\r\n', '\n');
    assert.match(text, new RegExp(`^---\\nname: ${name}\\n`));
    if (/gh pr merge/.test(text)) assert.match(text, /^disable-model-invocation: true$/m, name);
    for (const [, target] of text.matchAll(/\]\(([^)#]+)[^)]*\)/g)) {
      if (!target.startsWith('http')) await access(path.resolve(path.dirname(file), target));
    }
  }
});

const launch = (agent, id, status = 'completed') => ({
  type: 'tool_use', sessionID: 'ses_parent',
  part: { tool: 'subagent', state: { status, input: { agent }, output: `Working (sessionID: ${id}).` } },
});
const start = { type: 'step_start', sessionID: 'ses_parent' };

test('a live check follows only the launch made by its own run', () => {
  const mention = { type: 'text', sessionID: 'ses_parent', part: { text: 'See ses_old, by peer-reviewer.' } };
  const events = parseEvents([start, mention, launch('peer-reviewer', 'ses_child')].map((event) => JSON.stringify(event)).join('\n'));
  assert.deepEqual(findSession(events, 'peer-reviewer', false), { id: 'ses_child', parentID: 'ses_parent' });
  assert.deepEqual(findSession([start], 'orchestrator', true), { id: 'ses_parent' });
  for (const invalid of [
    [],
    [start, mention],
    [start, launch('minion', 'ses_child')],
    [start, launch('peer-reviewer', 'ses_child', 'error')],
    [start, launch('peer-reviewer', 'ses_a'), launch('peer-reviewer', 'ses_b')],
    [start, { type: 'error', sessionID: 'ses_parent', error: { message: 'Model unavailable' } }],
  ]) assert.throws(() => findSession(invalid, 'peer-reviewer', false));
});

const run = { agent: 'peer-reviewer', parentID: 'ses_parent', brief: 'Review #12.' };
const finished = () => ({
  info: { id: 'ses_child', agent: 'peer-reviewer', parentID: 'ses_parent', outcome: 'succeeded' },
  messages: [
    { type: 'user', text: 'Review #12.' },
    { type: 'assistant', finish: 'tool-calls', content: [
      { type: 'text', text: 'Looking.' },
      { type: 'tool', state: { status: 'completed', input: { command: 'git log' } } },
      { type: 'tool', state: { status: 'error', input: { command: 'git push' }, error: { message: 'Permission denied: shell' } } },
    ] },
    { type: 'assistant', finish: 'stop', content: [{ type: 'text', text: '## Summary' }] },
    { type: 'idle', outcome: 'succeeded' },
  ],
});

test('a live check reports commands, refusals, the final report, and text added to the brief', () => {
  const summary = summarize(finished(), run);
  assert.equal(summary.addedBeforeBrief, '');
  assert.deepEqual(summary.commands, ['git log', 'git push']);
  assert.deepEqual(summary.incomplete.map((call) => call.input.command), ['git push']);
  assert.equal(summary.report, '## Summary');
  const prefixed = finished();
  prefixed.messages[0].text = 'A host line.\nReview #12.';
  assert.equal(summarize(prefixed, run).addedBeforeBrief, 'A host line.');
});

test('a live check rejects a failed, unfinished, silent, or unrelated session', () => {
  for (const [expected, change] of [
    [/did not finish/, (session) => { session.info.outcome = 'failed'; }],
    [/did not finish/, (session) => { session.messages[2].finish = 'error'; }],
    [/did not finish/, (session) => { session.messages[3].error = { message: 'HTTP 400' }; }],
    [/did not finish/, (session) => { session.messages.splice(2, 1); }],
    [/no report/, (session) => { session.messages[2].content = []; }],
    [/does not belong/, (session) => { session.info.parentID = 'ses_other'; }],
    [/does not belong/, (session) => { session.info.agent = 'minion'; }],
    [/brief as written/, (session) => { session.messages[0].text = 'Review something else.'; }],
  ]) {
    const session = finished();
    change(session);
    assert.throws(() => summarize(session, run), expected);
  }
});

test('a live check rejects configuration that is not its own', () => {
  const own = [{ type: 'document', path: '/tmp/live/opencode/opencode.json' }, { type: 'directory', path: '/tmp/live/opencode' }];
  checkSources(own, '/tmp/live');
  for (const file of ['/tmp/opencode.json', '/tmp/live-other/opencode.json', '/work/project/.opencode', undefined]) {
    assert.throws(() => checkSources([...own, { path: file }], '/tmp/live'), /own configuration/);
  }
  assert.throws(() => checkSources([], '/tmp/live'), /no sources/);
});

test('a live check rejects an agent that did not come from the worktree', () => {
  const agent = { system: '# Peer Reviewer\n', mode: 'subagent', description: 'Reviews.', steps: 80 };
  checkAgent({ ...agent, permissions: [] }, agent);
  assert.throws(() => checkAgent({ ...agent, system: '# Other' }, agent), /system does not come/);
  assert.throws(() => checkAgent({ ...agent, steps: 3 }, agent), /steps does not come/);
  assert.throws(() => checkAgent(undefined, agent), /not registered/);
});
