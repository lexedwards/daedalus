# Workspace Audit

`scripts/workspace-audit.mjs` lists a repository's worktrees and local branches with their merge, pull request, and uncommitted-work state. It is read-only: it never deletes, prunes, fetches, or locks anything, and has no option to.

It reports facts, not ownership. It cannot tell which task created a resource; attribute ownership under [dispose-owned-resources](../SKILL.md) before acting on a finding.

```bash
node skills/principle-dispose-owned-resources/scripts/workspace-audit.mjs
```

Resolve the path relative to the skill directory; the script works from any current directory.

## Synopsis

```text
workspace-audit.mjs [--repo <path>] [--base <ref>] [--no-forge]
```

- `--repo <path>`: repository to audit, as any path inside one of its worktrees. Default: the current directory.
- `--base <ref>`: integration branch for merge checks, such as `origin/main`. Default: the target of `origin/HEAD`. Required when `origin/HEAD` is not set.
- `--no-forge`: skip pull request lookups. Pull request state is reported as `UNKNOWN`, and the exit status stays `0`.
- `-h`, `--help`: print usage and exit.

## Requirements

- Node.js 18 or later, or Bun. No packages beyond the standard library.
- `git` on `PATH`.
- Optional: an authenticated GitHub CLI (`gh`) on `PATH` for pull request state. Ancestry alone misses squash and rebase merges, so without `gh` such branches report `pr-unknown`.

Merge state reflects local remote-tracking refs. Fetch first if they may be stale; the audit does not fetch.

## Output

JSON on standard output:

- `repository`: path of the primary worktree.
- `base`: the integration branch used.
- `forge`: `status` (`available`; `unused` when no branch needed a lookup; `disabled`; `unavailable`; or `partial` when some lookups failed) and the `reason` when lookups were skipped or failed.
- `note`: the ownership caveat above.
- `summary`: counts by classification.
- `worktrees`: one entry per worktree, with `path`, `primary`, `branch` (`null` when detached), `detached`, `head`, `exists`, `locked`, `prunable`, `uncommitted` (changed and untracked paths; `null` when the path is gone or unreadable), `statusError` (why `git status` failed, or `null`), and the branch facts below.
- `branches`: local branches with no worktree, with `branch`, `head`, `isBase`, and the branch facts below.

Branch facts: `upstream` (`name` and whether it still `exists`, or `null`), `unpushed` (commits on no remote-tracking ref), `aheadOfBase`, `mergedByAncestry`, `pr` (`state` of `MERGED`, `OPEN`, `CLOSED`, `NONE`, or `UNKNOWN` with a `reason`; plus `number`, `url`, `mergedAt`, and `headRefOid` and the pull request `count` when found), `integrated`, and `classification`. When a branch has several pull requests, a merged one takes precedence, then an open one.

## Classifications

The first matching row applies.

| Classification | Meaning | What to do |
| --- | --- | --- |
| `main` | The primary worktree, or the local branch for the base | Keep. |
| `missing` | The worktree path is gone; Git can prune its record | Prune the record only if your task owns it; otherwise report it. |
| `in-use` | Uncommitted changes, unpushed commits not covered by a merged pull request, or a status Git could not read | Keep. Ask before removing, even when you own it. |
| `integrated` | Merged into the base by ancestry, or a merged pull request covers the tip, with nothing uncommitted | Remove at closure if your task owns it. |
| `open-pr` | An open pull request exists | Keep while the pull request is open. |
| `closed-pr` | Only closed, unmerged pull requests exist | Confirm the work was abandoned before removing. |
| `no-pr` | Pushed and unmerged, and no pull request covers the tip, including commits added after a merged one | Keep unless your task owns it and abandoned the work. |
| `detached` | Detached HEAD with nothing unpushed and not on the base | Check what the commit is for before removing. |
| `pr-unknown` | Not merged by ancestry, and pull request state is unknown | Treat as unintegrated until the state is known. |

Never act on a resource you cannot attribute to your task, whatever its classification; report it instead.

## Exit status

- `0`: the audit completed; pull request state is known for every branch, or `--no-forge` was given.
- `1`: the audit could not run: `git` is missing, the path is not a Git repository, or the base does not resolve. The reason is on standard error, and nothing is printed to standard output.
- `2`: usage error, such as an unknown option or a missing option value.
- `3`: the audit completed, but `gh` was missing, unauthenticated, or failed, so some pull request state is `UNKNOWN`. Git-derived data is still reported; `forge.reason` says why.
