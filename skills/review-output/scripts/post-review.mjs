#!/usr/bin/env node
// Post one GitHub pull request review with inline comments, after checking it against the current diff.
// Uses the authenticated `gh` CLI as the forge client; Node standard library only.
import { spawn } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const EXIT = Object.freeze({ OK: 0, ERROR: 1, USAGE: 2, STALE: 3, GH_MISSING: 4, GH_UNAUTHENTICATED: 5 });

export const USAGE = `Usage: node post-review.mjs [--repo <owner/name>] [--dry-run] <pr> < review.json
       node post-review.mjs --show-diff [--repo <owner/name>] <pr>

Post one review with inline comments on a GitHub pull request.
Requires an authenticated GitHub CLI (gh) on PATH.

Arguments:
  <pr>                  Pull request number or github.com URL. Required.

Options:
  --repo <owner/name>   Repository. Default: from the URL, or resolved by gh from the current directory.
  --dry-run             Check the review and print the result without posting.
  --show-diff           Print the head commit and the diff with line numbers of the new version, then exit.
                        Reads no input. Comments can use any numbered line, within one hunk.
  -h, --help            Print this help and exit.

Input, one JSON object on stdin:
  commit     Full SHA of the reviewed head commit. Required.
  event      approve, comment, or request-changes. Required.
  body       Review summary. Required.
  comments   Optional list of { path, line, start?, body }. line is the last line of the range and
             start the first, both numbered as in the reviewed commit.

Behavior:
  A comment whose range is outside one hunk of the diff moves into the body.
  On your own pull request, approve and request-changes are posted as comment.

Output:
  One JSON object on stdout: { posted, url, event, inline, moved }. Errors go to stderr.

Exit status:
  0  Posted, or checked with --dry-run.
  1  A GitHub request failed. The review may have posted; check before retrying.
  2  Invalid usage or input. Nothing was posted.
  3  The pull request is closed or its head is not the reviewed commit. Nothing was posted.
  4  gh is not installed or not on PATH.
  5  gh is not authenticated.`;

export class ReviewError extends Error {
  constructor(message, exitCode) {
    super(message);
    this.exitCode = exitCode;
  }
}

const EVENTS = { approve: 'APPROVE', comment: 'COMMENT', 'request-changes': 'REQUEST_CHANGES' };
const LABELS = { approve: 'Approve', comment: 'Comment', 'request-changes': 'Request changes' };
const usage = (message) => new ReviewError(message, EXIT.USAGE);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const isLine = (value) => Number.isInteger(value) && value > 0;

export function parseArgs(argv) {
  const options = { repo: undefined, number: undefined, dryRun: false, showDiff: false, help: false };
  let urlRepo;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const url = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/pull\/(\d+)(?:[/?#].*)?$/.exec(arg);
    if (arg === '-h' || arg === '--help') options.help = true;
    else if (arg === '--dry-run') options.dryRun = true;
    else if (arg === '--show-diff') options.showDiff = true;
    else if (arg === '--repo') {
      options.repo = argv[++index];
      if (!/^[\w.-]+\/[\w.-]+$/.test(options.repo ?? '')) throw usage('--repo needs a value of the form owner/name');
    } else if ((url || /^#?[1-9]\d*$/.test(arg)) && options.number === undefined) {
      options.number = Number(url ? url[2] : arg.replace('#', ''));
      urlRepo = url?.[1];
    } else throw usage(`Unexpected argument: ${arg}`);
  }

  if (options.repo && urlRepo && options.repo.toLowerCase() !== urlRepo.toLowerCase()) {
    throw usage('--repo does not match the pull request URL');
  }
  options.repo ??= urlRepo;
  if (!options.help && !options.number) throw usage('One pull request is required');
  return options;
}

export function parseReview(text) {
  let review;
  try {
    review = JSON.parse(text);
  } catch (error) {
    throw usage(`The review on stdin is not valid JSON: ${error.message}`);
  }
  if (!/^[0-9a-f]{40}$/i.test(review?.commit ?? '')) throw usage('commit must be the full 40-character SHA');
  if (!Object.hasOwn(EVENTS, review.event)) throw usage(`event must be one of: ${Object.keys(EVENTS).join(', ')}`);
  if (!isText(review.body)) throw usage('body must not be empty');

  const comments = review.comments ?? [];
  if (!Array.isArray(comments)) throw usage('comments must be a list');
  comments.forEach((comment, index) => {
    const start = comment?.start ?? comment?.line;
    if (!isText(comment?.path) || !isText(comment.body) || !isLine(comment.line) || !isLine(start) || start > comment.line) {
      throw usage(`comments[${index}] needs a path, a body, and a valid line range`);
    }
  });
  return { ...review, comments };
}

// GitHub accepts a comment on the new side of the file only within one hunk.
export function hunkRanges(patch = '') {
  return [...patch.matchAll(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm)]
    .map(([, start, count = '1']) => ({ start: Number(start), end: Number(start) + Number(count) - 1 }))
    .filter(({ start, end }) => end >= start);
}

export function numberDiff(files) {
  return files.map(({ filename, patch }) => {
    if (!patch) return `=== ${filename}\n(no text diff; put comments about this file in the body)`;
    let line = 0;
    const numbered = patch.split('\n').map((text) => {
      const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)/.exec(text);
      if (hunk) line = Number(hunk[1]);
      const shown = !hunk && /^[ +]/.test(text);
      return `${(shown ? String(line++) : '').padStart(6)} ${text}`;
    });
    return [`=== ${filename}`, ...numbered].join('\n');
  }).join('\n\n');
}

export function buildPayload(review, files, ownPullRequest) {
  const ranges = new Map(files.map((file) => [file.filename, hunkRanges(file.patch)]));
  const inline = [];
  const moved = [];
  for (const comment of review.comments) {
    const start = comment.start ?? comment.line;
    const fits = ranges.get(comment.path)?.some((range) => range.start <= start && comment.line <= range.end);
    (fits ? inline : moved).push({ ...comment, start });
  }

  const downgraded = ownPullRequest && review.event !== 'comment';
  const sections = [review.body.trim()];
  if (downgraded) sections.unshift(`**Recommendation: ${LABELS[review.event]}**`);
  for (const { path, start, line, body } of moved) {
    sections.push(`**\`${path}:${start === line ? line : `${start}-${line}`}\`**\n\n${body.trim()}`);
  }

  return {
    moved: moved.map(({ path, start, line }) => ({ path, start, line })),
    payload: {
      commit_id: review.commit,
      event: downgraded ? 'COMMENT' : EVENTS[review.event],
      body: sections.join('\n\n'),
      comments: inline.map(({ path, start, line, body }) => ({
        path,
        line,
        side: 'RIGHT',
        ...(start < line && { start_line: start, start_side: 'RIGHT' }),
        body: body.trim(),
      })),
    },
  };
}

export function runGh(args, input) {
  return new Promise((resolve, reject) => {
    const child = spawn('gh', args, { stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (chunk) => { stdout += chunk; });
    child.stderr.setEncoding('utf8').on('data', (chunk) => { stderr += chunk; });
    child.stdin.on('error', () => {});
    child.on('error', (error) => reject(error.code === 'ENOENT'
      ? new ReviewError('gh is not installed or not on PATH', EXIT.GH_MISSING)
      : error));
    child.on('close', (code) => resolve({ code, stdout, stderr }));
    child.stdin.end(input);
  });
}

// gh prints only the summary to stderr; GitHub's reasons are in the JSON body on stdout.
function failureReasons(stdout) {
  try {
    const { errors } = JSON.parse(stdout);
    return [errors ?? []].flat().map((error) => (typeof error === 'string' ? error : error.message ?? JSON.stringify(error)));
  } catch {
    return [];
  }
}

async function request(gh, args, input) {
  const { code, stdout, stderr } = await gh(['api', ...args], input);
  if (code === 0) return JSON.parse(stdout);
  if (code === 4 || /gh auth login|HTTP 401/i.test(stderr)) throw new ReviewError('gh is not authenticated', EXIT.GH_UNAUTHENTICATED);
  const reasons = [stderr.trim() || `gh exited with ${code}`, ...failureReasons(stdout)];
  throw new ReviewError(`GitHub request failed: ${reasons.join('; ')}`, EXIT.ERROR);
}

const fetchFiles = async (gh, endpoint) => (
  await request(gh, [`${endpoint}/files?per_page=100`, '--paginate', '--slurp'])
).flat();

const endpointOf = (options) => `repos/${options.repo ?? '{owner}/{repo}'}/pulls/${options.number}`;

export async function showDiff({ options, gh = runGh }) {
  const endpoint = endpointOf(options);
  const pull = await request(gh, [endpoint]);
  return `commit ${pull.head.sha}\n\n${numberDiff(await fetchFiles(gh, endpoint))}`;
}

export async function postReview({ options, input, gh = runGh }) {
  const review = parseReview(input);
  const endpoint = endpointOf(options);
  const pull = await request(gh, [endpoint]);
  if (pull.state !== 'open') throw new ReviewError(`The pull request is ${pull.state}`, EXIT.STALE);
  if (pull.head.sha !== review.commit.toLowerCase()) {
    throw new ReviewError(`The pull request is now at ${pull.head.sha}, not ${review.commit}`, EXIT.STALE);
  }

  // An app token cannot read a user, so ownership is only known once GitHub refuses the review.
  const viewer = await request(gh, ['user']).catch((error) => {
    if (error.exitCode === EXIT.ERROR) return undefined;
    throw error;
  });
  const files = await fetchFiles(gh, endpoint);
  const own = viewer !== undefined && viewer.login === pull.user?.login;
  const { payload, moved } = buildPayload(review, files, own);
  const result = { posted: false, url: pull.html_url, event: payload.event, inline: payload.comments.length, moved };
  if (options.dryRun) return result;

  const post = (body) => request(gh, ['--method', 'POST', `${endpoint}/reviews`, '--input', '-'], JSON.stringify(body));
  try {
    return { ...result, posted: true, url: (await post(payload)).html_url };
  } catch (error) {
    // This refusal means nothing was posted, so posting a comment instead cannot duplicate the review.
    if (payload.event === 'COMMENT' || !/own pull request/i.test(error.message)) throw error;
    return { ...result, posted: true, event: 'COMMENT', url: (await post(buildPayload(review, files, true).payload)).html_url };
  }
}

async function readStdin() {
  let text = '';
  for await (const chunk of process.stdin.setEncoding('utf8')) text += chunk;
  return text;
}

export async function main(argv, { gh = runGh, readInput = readStdin, out = console.log, err = console.error } = {}) {
  try {
    const options = parseArgs(argv);
    if (options.help) out(USAGE);
    else if (options.showDiff) out(await showDiff({ options, gh }));
    else out(JSON.stringify(await postReview({ options, input: await readInput(), gh }), null, 2));
    return EXIT.OK;
  } catch (error) {
    err(`post-review: ${error.message}`);
    return error.exitCode ?? EXIT.ERROR;
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
