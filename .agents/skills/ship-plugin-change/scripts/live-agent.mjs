#!/usr/bin/env bun
// Run one agent from a plugin worktree in a private OpenCode server and report what it did.
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { openSync, closeSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';

export function toolCalls(messages) {
  const calls = [];
  const visit = (value) => {
    if (Array.isArray(value)) return value.forEach(visit);
    if (!value || typeof value !== 'object') return;
    if (typeof value.status === 'string' && value.input && typeof value.input === 'object') {
      calls.push(value);
      return;
    }
    Object.values(value).forEach(visit);
  };
  visit(messages);
  return calls;
}

export function summarize(session) {
  const calls = toolCalls(session.messages);
  const texts = session.messages.filter((message) => message.type === 'assistant')
    .flatMap((message) => message.content ?? [])
    .filter((part) => part.type === 'text' && part.text?.trim());
  return {
    sessionID: session.info.id,
    agent: session.info.agent,
    firstMessage: session.messages.find((message) => message.type === 'user')?.text,
    commands: calls.filter((call) => call.input.command).map((call) => call.input.command),
    incomplete: calls.filter((call) => call.status !== 'completed'),
    report: texts.at(-1)?.text,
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
  if (!values.plugin || !values.cwd || !values.agent || !brief || positionals.length > 1) {
    throw new Error('Usage: live-agent.mjs --plugin <dir> --cwd <dir> --agent <id> [--model <id>] [--timeout <seconds>] "<brief>"');
  }
  const plugin = path.resolve(values.plugin);
  const cwd = path.resolve(values.cwd);
  if (plugin === cwd) throw new Error('--cwd must not be the plugin worktree');

  const home = await mkdtemp(path.join(os.tmpdir(), 'daedalus-live-'));
  try {
    await mkdir(path.join(home, 'opencode'));
    await writeFile(path.join(home, 'opencode/opencode.json'), JSON.stringify({
      share: 'disabled', experimental: { subagent_depth: 2 }, plugins: [plugin],
    }));
    const env = { ...process.env, XDG_CONFIG_HOME: home };
    env.GH_CONFIG_DIR ??= path.join(os.homedir(), '.config/gh');
    for (const name of ['OPENCODE', 'OPENCODE_SESSION_ID', 'OPENCODE_TERMINAL']) delete env[name];

    let count = 0;
    // Output goes to a file, because a pipe can cut a large session short.
    const opencode = async (args, timeout) => {
      const file = path.join(home, `output-${count++}`);
      const output = openSync(file, 'w');
      const result = spawnSync('opencode', args, { cwd, env, timeout, stdio: ['ignore', output, 'pipe'], encoding: 'utf8' });
      closeSync(output);
      if (result.error) throw result.error;
      if (result.status !== 0) throw new Error(`opencode ${args[0]} exited with ${result.status}: ${result.stderr}`);
      return readFile(file, 'utf8');
    };

    const task = `Launch the ${values.agent} agent once. Its brief is exactly the text between the markers, without the markers. Do no other work yourself. When its final report arrives, reply "done".\n<<<\n${brief}\n>>>`;
    const run = await opencode([
      'run', '--standalone', '--agent', 'build', '--title', `Live check: ${values.agent}`, '--format', 'json',
      ...(values.model ? ['--model', values.model] : []), task,
    ], Number(values.timeout) * 1000);

    for (const id of new Set(run.match(/ses_[A-Za-z0-9]+/g))) {
      const session = JSON.parse(await opencode(['session', 'export', id, '--standalone'], 60_000));
      if (session.info.agent !== values.agent) continue;
      console.log(JSON.stringify(summarize(session), null, 2));
      return;
    }
    throw new Error(`${values.agent} did not start`);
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
