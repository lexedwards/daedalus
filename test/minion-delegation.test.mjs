import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'bun:test';
import { parseDocument } from 'yaml';
import { Agent } from '@opencode/plugin';
import { readAgents } from '../plugins/agents.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const proseFallback = /Never launch, delegate to, or hand work to another agent or subagent, even when a tool for it is available\./;

async function minionFile(relative = 'agents/minion.md') {
  const source = await readFile(path.join(root, relative), 'utf8');
  const [block, frontmatter] = /^---\n([\s\S]*?)\n---\n/.exec(source);
  return { fields: parseDocument(frontmatter).toJS(), body: source.slice(block.length) };
}

test('OpenCode registers minion with a deny rule on subagent launch', async () => {
  const [minion] = await readAgents(undefined, ['minion']);
  assert.equal(minion.mode, 'subagent');
  assert.equal(minion.hidden, true);
  assert.deepEqual(minion.permissions.slice(Agent.Info.default('minion').permissions.length), [
    { action: 'subagent', resource: '*', effect: 'deny' },
  ]);
});

test('Claude Code plugin loads minion from agents/ with the Agent tool disallowed', async () => {
  const manifest = JSON.parse(await readFile(path.join(root, '.claude-plugin/plugin.json'), 'utf8'));
  assert.equal(manifest.agents, undefined, 'a manifest agents key would replace the default agents/ scan');
  const { fields } = await minionFile();
  assert.equal(fields.disallowedTools, 'Agent');
  assert.equal(fields.tools, undefined, 'tools is an exclusive allowlist in Claude Code and Copilot CLI');
});

test('Copilot CLI and Cursor, which have no per-agent deny control, load the prose fallback', async () => {
  const copilot = await minionFile('com.github.copilot/agents/minion.agent.md');
  assert.equal(copilot.fields.tools, undefined);
  assert.match(copilot.body, proseFallback);
  const manifest = JSON.parse(await readFile(path.join(root, '.cursor-plugin/plugin.json'), 'utf8'));
  assert.equal(manifest.agents, undefined, 'Cursor must load the shared agents/ definition');
  const { fields, body } = await minionFile();
  assert.equal(fields.readonly, undefined, 'readonly restricts writes, not delegation');
  assert.match(body, proseFallback);
});
