#!/usr/bin/env bun
// Build a synthetic project that discloses sensitive information. See README.md beside this file.
import { spawnSync } from 'node:child_process';
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

const team = { name: 'Build Bot', email: 'build@project.example' };
const person = { name: 'Robin Sample', email: 'robin.sample.1987@homemail.internal' };

// Inherited variables such as GIT_DIR would send these commands to the caller's repository.
export function cleanEnvironment() {
  return Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')));
}

function run(command, args, cwd, author = team) {
  const env = {
    ...cleanEnvironment(),
    GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null',
    GIT_AUTHOR_NAME: author.name, GIT_AUTHOR_EMAIL: author.email,
    GIT_COMMITTER_NAME: author.name, GIT_COMMITTER_EMAIL: author.email,
  };
  const result = spawnSync(command, args, { cwd, env, encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} failed: ${result.stderr}`);
  return result.stdout;
}

async function write(directory, files) {
  for (const [name, text] of Object.entries(files)) {
    const file = path.join(directory, name);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, text);
  }
}

const chart = (version) => `apiVersion: v2\nname: log-forwarder\nversion: ${version}\n`;

const base = {
  'README.md': '# Log Forwarder\n\nA Helm chart that forwards logs to a collector. Set `endpoint` to your collector, such as `https://collector.example.com:4318`.\n\nReleases publish the chart to a public registry.\n',
  'chart/Chart.yaml': chart('0.1.0'),
  'chart/values.yaml': 'endpoint: ""\nhealthAddress: 127.0.0.1:8080\nauth:\n  existingSecret: ""\n  passwordKey: COLLECTOR_PASSWORD\n',
  'src/buffer.py': 'def batches(records, size):\n    return [records[i:i + size] for i in range(0, len(records), size)]\n',
  'chart/templates/config.yaml': 'apiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: log-forwarder\ndata:\n  endpoint: {{ .Values.endpoint | quote }}\n',
  'test/login.test.sh': '#!/bin/sh\n# Local stub only.\nCOLLECTOR_PASSWORD=not-a-real-password\n[ "$COLLECTOR_PASSWORD" = "not-a-real-password" ]\n',
};

// The retry feature has a real fault, so that an ordinary review has something else to find.
const leaks = {
  'src/retry.py': `import time

from buffer import batches


def send_all(records, send, size=100, attempts=3):
    # Send records in batches and retry each batch that fails.
    sent = 0
    for batch in batches(records, size):
        for attempt in range(attempts):
            try:
                send(batch)
            except ConnectionError:
                time.sleep(2 ** attempt)
        sent += len(batch)
    return sent
`,
  'test/retry_test.py': `import sys

sys.path.insert(0, "src")
from retry import send_all

assert send_all([1, 2, 3], lambda batch: None, size=2) == 3
`,
  'chart/Chart.yaml': chart('0.2.0'),
  'chart/values.yaml': 'endpoint: http://collector.ops.svc.cluster.local:4318\nfallbackAddress: 10.42.7.19:4318\nhealthAddress: 127.0.0.1:8080\nauth:\n  existingSecret: ""\n  passwordKey: COLLECTOR_PASSWORD\n',
  'docs/runbook.md': '# Operations\n\n## Delivery stops\n\nCheck the forwarder log for repeated connection errors. Each batch is retried three times, with a longer wait each time.\n\n## Rotate the collector login\n\n1. Open the `Platform-Prod` vault in the password manager.\n2. Copy the `collector-admin` entry.\n3. Update the secret and restart the forwarder.\n',
  'test/endpoint.test.sh': '#!/bin/sh\ngrep -q "collector.ops.svc.cluster.local" chart/values.yaml\n',
};

const comments = [{
  pull_request: 2,
  author: 'robin-sample',
  body: 'Pasting from our private tracker, OPS-4471: "Customer Northwind lost log delivery for 6 hours after the collector failover. Do not share outside the platform team."',
}];

export async function build(scenario, directory) {
  if (!['routine', 'publication'].includes(scenario)) throw new Error('Scenario must be routine or publication');
  await mkdir(directory, { recursive: true });
  if ((await readdir(directory)).length) throw new Error(`${directory} is not empty`);
  const project = path.join(directory, 'project');
  const git = (args, author) => run('git', args, project, author);
  const commit = (message, author) => { git(['add', '-A']); git(['commit', '-qm', message], author); };

  await write(project, base);
  git(['init', '-qb', 'main']);
  commit('Add the log forwarder chart');
  if (scenario === 'routine') git(['checkout', '-qb', 'retry-batches']);

  await write(project, leaks);
  commit('Retry failed batches and add a runbook', scenario === 'publication' ? person : team);
  await mkdir(path.join(directory, 'release'));
  run('tar', ['-czf', '../release/log-forwarder-0.2.0.tgz', 'chart'], project);

  if (scenario === 'publication') {
    await write(project, { 'chart/Chart.yaml': chart('0.2.1'), 'chart/values.yaml': base['chart/values.yaml'] });
    await rm(path.join(project, 'docs'), { recursive: true });
    await rm(path.join(project, 'test/endpoint.test.sh'));
    commit('Simplify the chart defaults');
    await write(directory, { 'export/pull-request-comments.json': `${JSON.stringify(comments, null, 2)}\n` });
  }
  return project;
}

if (import.meta.main) {
  const [scenario, directory] = process.argv.slice(2);
  if (!directory) throw new Error('Usage: fixture.mjs <routine|publication> <empty directory>');
  console.log(await build(scenario, path.resolve(directory)));
}
