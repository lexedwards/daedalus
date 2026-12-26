import assert from 'node:assert/strict';
import { test } from 'bun:test';
import plugin from '../plugins/daedalus.mjs';

const line = 'You are a subagent spawned by another session.';

async function deliver(session, text) {
  const hooks = new Map();
  await plugin.setup({
    skill: { async transform() {} },
    agent: { async transform() {} },
    session: {
      async hook(name, callback) { hooks.set(name, callback); },
      async get({ sessionID }) {
        assert.equal(sessionID, 'ses_child');
        return session;
      },
    },
  });
  const event = { sessionID: 'ses_child', prompt: { text, files: [] }, delivery: 'steer' };
  await hooks.get('prompt')?.(event);
  return event.prompt;
}

test('agents that judge work receive the brief without the host line', async () => {
  const brief = `Review #12.\n\n${line}\n  Keep this spacing. `;
  for (const agent of ['peer-reviewer', 'adversarial', 'security-analyst']) {
    const prompt = await deliver({ agent, parentID: 'ses_parent' }, `${line}\n${brief}`);
    assert.deepEqual(prompt, { text: brief, files: [] }, agent);
  }
});

test('other prompts are left alone', async () => {
  for (const [session, text] of [
    [{ agent: 'minion', parentID: 'ses_parent' }, `${line}\nFix the bug.`],
    [{ agent: 'peer-reviewer' }, `${line}\nReview #12.`],
    [{ agent: 'peer-reviewer', parentID: 'ses_parent' }, 'Review #12.'],
    [{ agent: 'peer-reviewer', parentID: 'ses_parent' }, `${line} Review #12.`],
  ]) {
    assert.equal((await deliver(session, text)).text, text);
  }
});
