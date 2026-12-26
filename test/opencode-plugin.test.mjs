import assert from 'node:assert/strict';
import { access, mkdtemp, readdir, readFile, rm, writeFile, mkdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'bun:test';
import { Agent } from '@opencode/plugin';
import plugin from '../plugins/daedalus.mjs';
import { readSkills } from '../plugins/skills.mjs';
import { readAgents } from '../plugins/agents.mjs';

const root = new URL('../', import.meta.url);

async function skillsOnDisk() {
  const entries = await readdir(new URL('skills/', root), { withFileTypes: true });
  return entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
}

async function agentsOnDisk() {
  const entries = await readdir(new URL('agents/', root), { withFileTypes: true });
  return entries.filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
    .map((entry) => entry.name.slice(0, -'.md'.length)).sort();
}

function sessionContext(hooks = new Map()) {
  return {
    async hook(name, callback) {
      hooks.set(name, callback);
      return { async dispose() {} };
    },
  };
}

function agentContext(registered = new Map()) {
  return {
    async transform(callback) {
      const editor = {
        get: (id) => registered.get(id),
        update(id, update) {
          const agent = registered.get(id) ?? Agent.Info.default(id);
          update(agent);
          registered.set(id, Agent.Info.make(agent));
        },
      };
      callback(editor);
      callback(editor);
    },
  };
}

test('registers bundled agents with prompts, settings, and ordered permissions, without pinned models', async () => {
  const registered = new Map();
  await plugin.setup({ session: sessionContext(),
    skill: { async transform() {} },
    agent: agentContext(registered),
  });
  assert.deepEqual([...registered.keys()].sort(), await agentsOnDisk());
  const reviewer = registered.get('peer-reviewer');
  assert.match(reviewer.system, /# Peer Reviewer/);
  for (const [id, agent] of registered) {
    assert.equal(agent.model, undefined, `${id} must not pin a model`);
  }
  assert.equal(reviewer.steps, 80);
  assert.equal(reviewer.mode, 'subagent');
  assert.deepEqual(reviewer.permissions[Agent.Info.default('peer-reviewer').permissions.length], {
    action: '*', resource: '*', effect: 'deny',
  });
  assert.ok(reviewer.permissions.some((rule) => rule.action === 'shell' && rule.resource === '*' && rule.effect === 'allow'));
  assert.equal(registered.get('commit').hidden, true);
  assert.equal(registered.get('orchestrator').mode, 'primary');
  assert.equal(registered.get('orchestrator').model, undefined);
  assert.ok(registered.get('orchestrator').permissions.length > 0);
});

test('preserves existing agents on registration and transform replay', async () => {
  const existing = { ...Agent.Info.default('peer-reviewer'), system: 'Project-specific reviewer' };
  const registered = new Map([[existing.id, existing]]);
  await plugin.setup({ session: sessionContext(), skill: { async transform() {} }, agent: agentContext(registered) });
  assert.equal(registered.get('peer-reviewer'), existing);
  assert.equal(registered.size, (await agentsOnDisk()).length);
});

test('gates adversarial mutation edits and checks on approval without granting delegation', async () => {
  const registered = new Map();
  await plugin.setup({ session: sessionContext(), skill: { async transform() {} }, agent: agentContext(registered) });
  const hunter = registered.get('adversarial');
  for (const action of ['external_directory', 'edit', 'shell']) {
    assert.deepEqual(hunter.permissions.slice(Agent.Info.default('adversarial').permissions.length).filter((rule) => rule.action === action), [
      { action, resource: '*', effect: 'ask' },
    ]);
  }
  assert.deepEqual(hunter.permissions.slice(Agent.Info.default('adversarial').permissions.length, -3), [
    { action: '*', resource: '*', effect: 'deny' },
    ...['read', 'glob', 'grep', 'webfetch', 'websearch'].map((action) => ({
      action, resource: '*', effect: 'allow',
    })),
  ]);
});

test('loads agent model variants and rejects invalid metadata with the source path', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'daedalus-agent-'));
  try {
    const file = path.join(directory, 'example.md');
    await writeFile(file, '---\nname: example\ndescription: Example\nmodel: openai/reasoner#high\ntemperature: 0.1\n---\n# Example\n');
    const [agent] = await readAgents(directory, ['example']);
    assert.deepEqual(agent.model, { providerID: 'openai', id: 'reasoner', variant: 'high' });
    assert.equal(agent.system, '# Example\n');
    assert.equal(agent.request.settings.temperature, 0.1);
    for (const metadata of [
      'name: wrong\ndescription: Example',
      'name: example\ndescription: [broken',
      'name: example\ndescription: Example\nmode: invalid',
      'name: example\ndescription: Example\nmodel: invalid',
      'name: example\ndescription: Example\nhidden: "true"',
      'name: example\ndescription: Example\nsteps: 0',
      'name: example\ndescription: Example\npermissions: allow',
      'name: example\ndescription: Example\npermissions:\n  - action: edit\n    resource: "*"\n    effect: invalid',
    ]) {
      await writeFile(file, `---\n${metadata}\n---\n# Example\n`);
      await assert.rejects(() => readAgents(directory, ['example']), /Cannot load bundled agent example .*example\.md/);
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

async function fixture(frontmatter, run) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'daedalus-skill-'));
  try {
    await mkdir(path.join(directory, 'example'));
    await writeFile(path.join(directory, 'example', 'SKILL.md'), frontmatter);
    await run(() => readSkills(directory, ['example']));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

test('registers every skill on disk with its guidance', async () => {
  const registered = new Map();
  await plugin.setup({ session: sessionContext(),
    agent: agentContext(),
    skill: {
      async transform(callback) {
        callback({ get: (id) => registered.get(id), add: (skill) => registered.set(skill.id, skill) });
      },
    },
  });
  assert.deepEqual([...registered.keys()].sort(), await skillsOnDisk());
  for (const skill of registered.values()) {
    assert.ok(skill.content.trim(), `${skill.id} must be registered with its guidance`);
    assert.equal(path.isAbsolute(skill.path), true);
    assert.equal(path.basename(path.dirname(skill.path)), skill.id);
  }
  const principles = [...registered.values()].filter((skill) => skill.id.startsWith('principle-'));
  assert.ok(principles.length > 0);
  for (const principle of principles) assert.equal(principle.autoinvoke, false, `${principle.id} must be explicit-only`);
});

test('preserves an existing skill and remains duplicate-free on transform replay', async () => {
  const existing = { id: 'code-crafting', content: 'Project-specific instructions' };
  const registered = new Map([[existing.id, existing]]);
  await plugin.setup({ session: sessionContext(),
    agent: agentContext(),
    skill: {
      async transform(callback) {
        const editor = { get: (id) => registered.get(id), add: (skill) => registered.set(skill.id, skill) };
        callback(editor);
        callback(editor);
      },
    },
  });
  assert.equal(registered.get('code-crafting'), existing);
  assert.equal(registered.size, (await skillsOnDisk()).length);
});

test('every skill resolves its local references inside the shared skill bundle', async () => {
  const skills = await readSkills();
  for (const skill of skills) {
    for (const [, target] of skill.content.matchAll(/\]\(([^)]+)\)/g)) {
      if (/^(https?:|#)/.test(target)) continue;
      const file = path.resolve(path.dirname(skill.path), target.split('#')[0]);
      await access(file);
      if (path.basename(file) === 'SKILL.md') {
        assert.ok(skills.some((entry) => entry.path === file), `${skill.id}: ${target} is not bundled`);
      }
    }
  }
});

test('discovers every skill directory without an inventory list', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'daedalus-skills-'));
  try {
    for (const id of ['alpha', 'beta']) {
      await mkdir(path.join(directory, id));
      await writeFile(path.join(directory, id, 'SKILL.md'), `---\nname: ${id}\ndescription: Example\n---\n# ${id}\n`);
    }
    await writeFile(path.join(directory, 'README.md'), '# Index\n');
    assert.deepEqual((await readSkills(directory)).map((skill) => skill.id).sort(), ['alpha', 'beta']);
    await mkdir(path.join(directory, 'gamma'));
    await assert.rejects(() => readSkills(directory), /Cannot load bundled skill gamma .*gamma[/\\]SKILL\.md/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('discovers every agent definition without an inventory list', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'daedalus-agents-'));
  try {
    for (const id of ['alpha', 'beta']) {
      await writeFile(path.join(directory, `${id}.md`), `---\nname: ${id}\ndescription: Example\n---\n# ${id}\n`);
    }
    await writeFile(path.join(directory, 'notes.txt'), 'ignored');
    assert.deepEqual((await readAgents(directory)).map((agent) => agent.id).sort(), ['alpha', 'beta']);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('supports multiline YAML and preserves the Markdown body', async () => {
  await fixture('---\r\nname: example\r\ndescription: >-\r\n  First line\r\n  second line\r\n---\r\n# Example\r\n', async (load) => {
    const [skill] = await load();
    assert.equal(skill.description, 'First line second line');
    assert.equal(skill.content, '# Example\r\n');
  });
});

test('honors automatic-invocation suppression and OpenCode metadata precedence', async () => {
  for (const [controls, expected] of [
    ['disable-model-invocation: true', false],
    ['metadata:\n  opencode/autoinvoke: false', false],
    ['disable-model-invocation: true\nmetadata:\n  opencode/autoinvoke: true', true],
  ]) {
    await fixture(`---\nname: example\ndescription: Example\n${controls}\n---\n# Example\n`, async (load) => {
      assert.equal((await load())[0].autoinvoke, expected);
    });
  }
});

test('rejects malformed bundled definitions with the skill path in the error', async () => {
  for (const frontmatter of [
    '# No frontmatter',
    'name: different\ndescription: Example',
    'name: example\ndescription: ""',
    'name: example\ndescription: [invalid',
    'name: example\nname: duplicate\ndescription: Example',
    'name: example\ndescription: Example\ndisable-model-invocation: "true"',
    'name: example\ndescription: Example\nmetadata:\n  opencode/autoinvoke: "false"',
  ]) {
    await fixture(`---\n${frontmatter}\n---\n# Example\n`, async (load) => {
      await assert.rejects(load, /Cannot load bundled skill example .*SKILL\.md/);
    });
  }
});

test('asks compaction to keep the active tracked item and its definition of done', async () => {
  const hooks = new Map();
  await plugin.setup({ session: sessionContext(hooks), skill: { async transform() {} }, agent: agentContext() });
  const compaction = { system: [{ type: 'text', text: 'Summarize the conversation.' }], messages: [] };
  await hooks.get('compaction')(compaction);
  assert.equal(compaction.system[0].text, 'Summarize the conversation.');
  const [added] = compaction.system.slice(1);
  assert.equal(added.type, 'text');
  assert.match(added.text, /active tracked item/);
  assert.match(added.text, /definition of done/);
  assert.match(added.text, /re-read/);
});
