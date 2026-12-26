import assert from 'node:assert/strict';
import { test } from 'bun:test';
import { EXIT, hunkRanges, main, numberDiff, parseArgs } from '../skills/review-output/scripts/post-review.mjs';

const commit = 'a'.repeat(40);
const patch = '@@ -1,3 +1,4 @@\n one\n+two\n three\n four\n@@ -20,2 +21,2 @@ function x\n-a\n+b\n c';
const comment = { path: 'src/a.js', start: 1, line: 3, body: '**blocking:** `x => y` is wrong.' };

async function run(review, { args = ['7', '--repo', 'o/r'], author = 'author', viewer = 'reviewer', state = 'open', post } = {}) {
  const calls = [];
  const ok = (value) => ({ code: 0, stdout: JSON.stringify(value), stderr: '' });
  const gh = async (argv, input) => {
    calls.push({ argv, input });
    if (argv.includes('POST')) return (typeof post === 'function' ? post(JSON.parse(input)) : post) ?? ok({ html_url: 'https://github.com/o/r/pull/7#review' });
    if (argv[1] === 'user') return viewer ? ok({ login: viewer }) : { code: 1, stdout: '', stderr: 'HTTP 403' };
    if (argv[1].includes('/files')) return ok([[{ filename: 'src/a.js', patch }], [{ filename: 'logo.png' }]]);
    return ok({ state, head: { sha: commit }, user: { login: author }, html_url: 'https://github.com/o/r/pull/7' });
  };
  const printed = [];
  const errors = [];
  const code = await main(args, {
    gh, readInput: async () => (typeof review === 'string' ? review : JSON.stringify(review)),
    out: (text) => printed.push(text), err: (text) => errors.push(text),
  });
  const sent = calls.findLast((call) => call.argv.includes('POST'));
  return { code, errors, calls, printed: printed[0], result: printed[0]?.startsWith('{') ? JSON.parse(printed[0]) : undefined, payload: sent && JSON.parse(sent.input) };
}

test('posts one review with inline comments on the reviewed commit', async () => {
  const { code, result, payload, calls } = await run({ commit, event: 'request-changes', body: 'Summary', comments: [comment, { ...comment, start: undefined, line: 21 }] });
  assert.equal(code, EXIT.OK);
  assert.deepEqual(payload, {
    commit_id: commit, event: 'REQUEST_CHANGES', body: 'Summary',
    comments: [
      { path: 'src/a.js', line: 3, side: 'RIGHT', start_line: 1, start_side: 'RIGHT', body: comment.body },
      { path: 'src/a.js', line: 21, side: 'RIGHT', body: comment.body },
    ],
  });
  assert.deepEqual(calls.map((call) => call.argv), [
    ['api', 'repos/o/r/pulls/7'],
    ['api', 'user'],
    ['api', 'repos/o/r/pulls/7/files?per_page=100', '--paginate', '--slurp'],
    ['api', '--method', 'POST', 'repos/o/r/pulls/7/reviews', '--input', '-'],
  ]);
  assert.deepEqual(result, { posted: true, url: 'https://github.com/o/r/pull/7#review', event: 'REQUEST_CHANGES', inline: 2, moved: [] });
});

test('moves comments GitHub would reject into the body', async () => {
  const outside = [{ ...comment, line: 21 }, { ...comment, start: 10, line: 10 }, { ...comment, path: 'other.js' }, { ...comment, path: 'logo.png' }];
  const { result, payload } = await run({ commit, event: 'comment', body: 'Summary', comments: outside });
  assert.deepEqual(payload.comments, []);
  assert.equal(result.moved.length, 4);
  assert.match(payload.body, /`src\/a\.js:1-21`[\s\S]*`src\/a\.js:10`[\s\S]*`other\.js:1-3`/);
});

test('posts a comment that keeps the recommendation on your own pull request', async () => {
  const { payload } = await run({ commit, event: 'approve', body: 'Good as it stands.' }, { viewer: 'author' });
  assert.equal(payload.event, 'COMMENT');
  assert.equal(payload.body, '**Recommendation: Approve**\n\nGood as it stands.');
});

test('works with an app token that has no user', async () => {
  assert.equal((await run({ commit, event: 'approve', body: 'Good.' }, { viewer: null })).payload.event, 'APPROVE');
});

test('posts nothing for a dry run, a moved or closed pull request, or invalid input', async () => {
  const review = { commit, event: 'comment', body: 'Summary', comments: [comment] };
  for (const [input, options, code] of [
    [review, { args: ['7', '--dry-run'] }, EXIT.OK],
    [{ ...review, commit: 'b'.repeat(40) }, {}, EXIT.STALE],
    [review, { state: 'closed' }, EXIT.STALE],
    [{ ...review, commit: 'abc123' }, {}, EXIT.USAGE],
    [{ ...review, event: 'merge' }, {}, EXIT.USAGE],
    [{ ...review, body: ' ' }, {}, EXIT.USAGE],
    [{ ...review, comments: [{ ...comment, start: 9, line: 3 }] }, {}, EXIT.USAGE],
    ['{', {}, EXIT.USAGE],
    ['null', {}, EXIT.USAGE],
  ]) {
    const outcome = await run(input, options);
    assert.equal(outcome.code, code, JSON.stringify(input));
    assert.equal(outcome.payload, undefined);
  }
});

test('reports a failed post without retrying', async () => {
  const { code, errors, calls } = await run({ commit, event: 'comment', body: 'Summary' }, { post: { code: 1, stdout: '', stderr: 'HTTP 502' } });
  assert.equal(code, EXIT.ERROR);
  assert.match(errors[0], /HTTP 502/);
  assert.equal(calls.filter((call) => call.argv.includes('POST')).length, 1);
});

test('reads the repository from a pull request URL and refuses a conflicting one', () => {
  const url = 'https://github.com/o/r/pull/7/files';
  assert.deepEqual(parseArgs([url]), { repo: 'o/r', number: 7, dryRun: false, showDiff: false, help: false });
  assert.throws(() => parseArgs([url, '--repo', 'x/y']), /does not match/);
  assert.throws(() => parseArgs(['7', '8']), /Unexpected argument/);
});

test('ignores hunks that only delete lines', () => {
  assert.deepEqual(hunkRanges('@@ -5,2 +4,0 @@\n-a\n-b'), []);
});

test('numbers the diff with the lines a comment must use', () => {
  const lines = numberDiff([{ filename: 'src/a.js', patch }]).split('\n');
  assert.deepEqual(lines.slice(0, 4), ['=== src/a.js', '       @@ -1,3 +1,4 @@', '     1  one', '     2 +two']);
  assert.deepEqual(lines.slice(-3), ['       -a', '    21 +b', '    22  c']);
});

test('falls back to a comment when GitHub says an app owns the pull request', async () => {
  const refuse = (payload) => (payload.event === 'COMMENT' ? undefined : {
    code: 1,
    stdout: JSON.stringify({ message: 'Unprocessable Entity', errors: ['Review Can not approve your own pull request'] }),
    stderr: 'gh: Unprocessable Entity (HTTP 422)',
  });
  const { code, result, payload } = await run({ commit, event: 'approve', body: 'Good.' }, { viewer: null, post: refuse });
  assert.equal(code, EXIT.OK);
  assert.equal(result.event, 'COMMENT');
  assert.match(payload.body, /Recommendation: Approve/);
});

test('shows the numbered diff from the command line without posting', async () => {
  const { code, printed, payload } = await run('', { args: ['--show-diff', '7', '--repo', 'o/r'] });
  assert.equal(code, EXIT.OK);
  assert.ok(printed.startsWith(`commit ${commit}\n\n=== src/a.js`));
  assert.equal(payload, undefined);
});
