#!/usr/bin/env bun
// Run one agent from a plugin worktree in a private OpenCode server and report what it did.
import { spawnSync } from 'node:child_process';
import { closeSync, openSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { isDeepStrictEqual, parseArgs } from 'node:util';

const USAGE = 'Usage: live-agent.mjs --plugin <dir> --cwd <dir> --agent <id> [--model <id>] [--timeout <seconds>] "<brief>"';

export function parseEvents(output) {
  return output.split('\n').filter((line) => line.startsWith('{')).map((line) => JSON.parse(line));
}

export function findSession(events, agent, primary) {
  const failure = events.find((event) => event.type === 'error');
  if (failure) throw new Error(`The run failed: ${failure.error?.message ?? JSON.stringify(failure.error)}`);
  const parentID = events[0]?.sessionID;
  if (!parentID) throw new Error('The run produced no events');
  if (primary) return { id: parentID };

  const launches = events
    .filter((event) => event.sessionID === parentID && event.type === 'tool_use' && event.part?.tool === 'subagent')
    .map((event) => event.part.state);
  const started = launches.filter((state) => state.status === 'completed' && state.input.agent === agent);
  if (launches.length !== 1 || started.length !== 1) {
    throw new Error(`Expected one launch of ${agent}, found ${started.length} among ${launches.length} launches`);
  }
  const id = started[0].metadata?.sessionID ?? /\(sessionID: (ses_\w+)\)/.exec(started[0].output)?.[1];
  if (!id) throw new Error(`The launch of ${agent} reported no session`);
  return { id, parentID };
}

export function checkAgent(effective, clean, prompt) {
  if (!effective || !clean) throw new Error('The agent is not registered');
  if (clean.system?.trim() !== prompt.trim()) throw new Error('The registered agent does not have the prompt from the plugin worktree');
  if (!isDeepStrictEqual(effective, clean)) throw new Error('Configuration that applies to --cwd overrides the agent from the plugin worktree');
}

function toolCalls(messages) {
  const calls = [];
  const visit = (value) => {
    if (Array.isArray(value)) return value.forEach(visit);
    if (!value || typeof value !== 'object') return;
    if (typeof value.status === 'string' && value.input && typeof value.input === 'object') calls.push(value);
    else Object.values(value).forEach(visit);
  };
  visit(messages);
  return calls;
}

export function summarize(session, { agent, parentID, brief }) {
  const { info, messages } = session;
  if (info.agent !== agent || info.parentID !== parentID) throw new Error(`Session ${info.id} does not belong to this run`);
  const answers = messages.filter((message) => message.type === 'assistant');
  const error = answers.find((message) => message.finish === 'error')?.error ?? messages.find((message) => message.error)?.error;
  if (info.outcome !== 'succeeded' || error || answers.at(-1)?.finish !== 'stop') {
    throw new Error(`${agent} did not finish (${info.outcome}): ${JSON.stringify(error ?? null)}`);
  }
  const report = answers.at(-1).content?.filter((part) => part.type === 'text').map((part) => part.text).join('\n').trim();
  if (!report) throw new Error(`${agent} returned no report`);

  const firstMessage = messages.find((message) => message.type === 'user')?.text ?? '';
  if (!firstMessage.trim().endsWith(brief.trim())) throw new Error(`${agent} did not receive the brief as written`);
  const calls = toolCalls(messages);
  return {
    sessionID: info.id,
    agent,
    addedBeforeBrief: firstMessage.trim().slice(0, -brief.trim().length).trim(),
    commands: calls.filter((call) => call.input.command).map((call) => call.input.command),
    incomplete: calls.filter((call) => call.status !== 'completed'),
    report,
  };
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      plugin: { type: 'string' }, cwd: { type: 'string' }, agent: { type: 'string' },
      model: { type: 'string' }, timeout: { type: 'string', default: '1500' },
    },
  });
  const [brief] = positionals;
  if (!values.plugin || !values.cwd || !values.agent || !brief?.trim() || positionals.length > 1) throw new Error(USAGE);
  const { agent, model } = values;
  const plugin = path.resolve(values.plugin);
  const cwd = path.resolve(values.cwd);
  if (plugin === cwd) throw new Error('--cwd must not be the plugin worktree');
  const source = await readFile(path.join(plugin, 'agents', `${agent}.md`), 'utf8');
  const prompt = source.replace(/^---\n[\s\S]*?\n---\n/, '');

  const home = await mkdtemp(path.join(os.tmpdir(), 'daedalus-live-'));
  try {
    const empty = path.join(home, 'empty');
    await mkdir(empty);
    await mkdir(path.join(home, 'opencode'));
    await writeFile(path.join(home, 'opencode/opencode.json'), JSON.stringify({
      share: 'disabled', experimental: { subagent_depth: 2 }, plugins: [plugin],
    }));
    const env = { ...process.env, XDG_CONFIG_HOME: home };
    env.GH_CONFIG_DIR ??= path.join(os.homedir(), '.config/gh');
    for (const name of Object.keys(env)) if (name.startsWith('OPENCODE')) delete env[name];

    let count = 0;
    // Output goes to a file, because a pipe can cut a large session short.
    const opencode = async (args, { directory = cwd, seconds = 60 } = {}) => {
      const file = path.join(home, `output-${count++}`);
      const output = openSync(file, 'w');
      const result = spawnSync('opencode', args, {
        cwd: directory, env, timeout: seconds * 1000, stdio: ['ignore', output, 'pipe'], encoding: 'utf8',
      });
      closeSync(output);
      if (result.error) throw result.error;
      const text = await readFile(file, 'utf8');
      if (result.status !== 0) throw new Error(`opencode ${args[0]} exited with ${result.status}: ${result.stderr || text.slice(-1000)}`);
      return text;
    };
    const definition = async (directory) => JSON.parse(await opencode(['debug', 'agents', '--standalone'], { directory }))
      .find((item) => item.id === agent);

    const effective = await definition(cwd);
    checkAgent(effective, await definition(empty), prompt);

    const primary = effective.mode === 'primary';
    const task = primary ? brief
      : `Launch the ${agent} agent once. Its brief is exactly the text between the markers, without the markers. Do no other work yourself. When its final report arrives, reply "done".\n<<<\n${brief}\n>>>`;
    const events = parseEvents(await opencode([
      'run', '--standalone', '--agent', primary ? agent : 'build', '--title', `Live check: ${agent}`, '--format', 'json',
      ...(model ? ['--model', model] : []), '--', task,
    ], { seconds: Number(values.timeout) }));

    const { id, parentID } = findSession(events, agent, primary);
    const session = JSON.parse(await opencode(['session', 'export', id, '--standalone']));
    console.log(JSON.stringify(summarize(session, { agent, parentID, brief }), null, 2));
  } finally {
    await rm(home, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
