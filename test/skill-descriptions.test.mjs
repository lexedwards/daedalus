import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'bun:test';

const skillsDirectory = fileURLToPath(new URL('../skills/', import.meta.url));

async function frontmatters() {
  const entries = await readdir(skillsDirectory, { withFileTypes: true });
  return Promise.all(entries.filter((entry) => entry.isDirectory()).map(async ({ name }) => {
    const text = await readFile(path.join(skillsDirectory, name, 'SKILL.md'), 'utf8');
    const block = /^---\n([\s\S]*?)\n---\n/.exec(text)?.[1] ?? '';
    const lines = block.split('\n');
    const index = lines.findIndex((line) => line.startsWith('description:'));
    return {
      name,
      raw: index >= 0 ? lines[index] : undefined,
      continued: index >= 0 && /^\s+\S/.test(lines[index + 1] ?? ''),
      explicitOnly: /^disable-model-invocation:\s*true\s*$/m.test(block),
    };
  }));
}

test('every skill description has the selection shape for its invocation mode', async () => {
  const skills = await frontmatters();
  assert.ok(skills.length > 0);
  for (const { name, raw, continued, explicitOnly } of skills) {
    assert.ok(raw, `${name}: missing description`);
    assert.ok(!continued, `${name}: description must be a single line`);
    assert.equal(raw, raw.trimEnd(), `${name}: trailing whitespace`);
    const description = raw.slice('description:'.length).trim();
    assert.ok(description.length > 0 && description.length <= 1024, `${name}: description must be 1-1024 characters`);
    assert.doesNotMatch(description, /\bPair with\b/, `${name}: keep handoffs in the body, not "Pair with" routing`);
    const statesExplicitOnly = /\b(only when the user explicitly|explicit-only)\b/i.test(description);
    if (statesExplicitOnly) assert.ok(explicitOnly, `${name}: explicit-only text needs disable-model-invocation: true`);
    if (name.startsWith('principle-')) {
      assert.match(description, /^Apply (when|before)\b/, `${name}: principles start with "Apply when" or "Apply before"`);
    } else if (!explicitOnly) {
      assert.match(description, /^Use (when|before|for)\b/, `${name}: model-invoked skills lead with a trigger clause`);
    }
  }
});

async function markdownFiles(directory) {
  const entries = await readdir(directory, { recursive: true, withFileTypes: true });
  return entries.filter((entry) => entry.isFile() && entry.name.endsWith('.md')).map((entry) => path.join(entry.parentPath, entry.name));
}

test('only user-invoked workflows link into user-invoked workflows', async () => {
  const skills = await frontmatters();
  const userInvoked = new Set(skills.filter((skill) => skill.explicitOnly && !skill.name.startsWith('principle-')).map((skill) => skill.name));
  assert.ok(userInvoked.has('retrospective'));
  const sources = [
    ...(await Promise.all(skills.filter((skill) => !userInvoked.has(skill.name)).map((skill) => markdownFiles(path.join(skillsDirectory, skill.name))))).flat(),
    ...(await markdownFiles(fileURLToPath(new URL('../agents/', import.meta.url)))),
  ];
  const violations = [];
  for (const file of sources) {
    const text = await readFile(file, 'utf8');
    const targets = [...text.matchAll(/\]\(<?([^)#\s>]+)[^)]*\)|^\s*\[[^\]]+\]:\s*<?([^#\s>]+)/gm)].map((match) => match[1] ?? match[2]);
    for (const target of targets) {
      if (/^[a-z]+:/i.test(target)) continue;
      const [top] = path.relative(skillsDirectory, path.resolve(path.dirname(file), target)).split(path.sep);
      if (!userInvoked.has(top)) continue;
      violations.push(`${path.relative(skillsDirectory, file)} -> ${target}`);
    }
  }
  assert.deepEqual(violations, []);
});
