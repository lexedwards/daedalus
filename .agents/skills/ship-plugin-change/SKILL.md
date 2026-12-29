---
name: ship-plugin-change
description: Take a Daedalus change from issue to installed plugin, through a live check, peer review, merge, and release. Use only when the user explicitly asks to ship a change or names this skill.
disable-model-invocation: true
---

# Ship a Plugin Change

This skill is for maintaining this repository. It is not part of the plugin.

The user's request to ship covers merging the change's pull request and its release pull request, once the gates below pass. Ask first when:

- The change widens an agent's permissions beyond what the user agreed.
- The version bump is not the one the user would expect, such as an unplanned major version.

## Steps

1. **Implement.** Confirm the issue against the code, then use [code-crafting](../../../skills/code-crafting/SKILL.md) for the change and [pr-delivery](../../../skills/pr-delivery/SKILL.md) for the pull request. For several issues, complete steps 1 to 4 for each, then release once.
2. **Check it live** when the change affects agents, skills, or `plugins/`. Tests and lint do not show how an agent behaves. See [Live check](#live-check).
3. **Review.** Ask `peer-reviewer` to review the pull request at its current head. Fix blocking findings, then have the new head reviewed again.
4. **Merge** when CI is green on the reviewed head. Use `gh pr merge <number> --squash --match-head-commit <sha>`. The pull request title sets the version bump, as [Releases](../../../README.md#releases) explains.
5. **Release.** Wait for the `main` run to pass and update the release pull request, then:
   1. Read its full diff. It should change only versions and the changelog.
   2. Check out its head in a worktree, and run the tests, lint, and package check. Its CI does not run by itself.
   3. Merge it with `--match-head-commit`, wait for the `main` run, and confirm the GitHub release.
6. **Update the plugin.** Pull `main`, then run `opencode plugin update github:lexedwards/daedalus`. Confirm that `opencode plugin list` shows the release commit. It can show the old one for a few seconds.
7. **Clean up** the worktrees, branches, and clones you created.

## Live check

Run the changed agent from the branch on a realistic brief, in a fresh clone of `main` or a purpose-made fixture. The script loads the branch in a private OpenCode server with its own configuration, so the installed plugin is not involved.

```bash
bun .agents/skills/ship-plugin-change/scripts/live-agent.mjs --plugin <worktree> --cwd <clone> --agent <id> --model <provider/model> "<brief>"
```

| Option | Meaning |
| --- | --- |
| `--plugin <dir>` | Worktree to load as the plugin. Required |
| `--cwd <dir>` | Directory the agent works in. Required, and must not be the worktree |
| `--agent <id>` | Agent to run. Required |
| `--model <id>` | Model for the run. Default: the host's choice |
| `--timeout <seconds>` | Limit for the run. Default: 1500 |

It prints JSON with the agent's commands, every tool call that did not complete, its final report, and any text the host added before the brief. It exits with 1 when the run or the agent fails, when the agent returns no report, when it did not receive the brief as written, or when any other OpenCode configuration applies to `--cwd`, including from a parent directory.

> [!WARNING]
> The private server isolates configuration, not access. The branch and the agent run as you, with your GitHub login and environment. Use it only for code you trust, and prefer a login that can only read. `GH_TOKEN` and `GITHUB_TOKEN` override the login in `GH_CONFIG_DIR`, so unset them if they can write, along with any release credentials.

Check that:

- `addedBeforeBrief` is empty for the agents that judge work: `peer-reviewer`, `adversarial`, and `security-analyst`. Other delegated agents receive OpenCode's subagent line.
- The agent completed the task, and nothing in `incomplete` blocked it.
- The clone's branch, files, and refs are unchanged, and nothing was posted to GitHub.
- The report is right. Compare it with what you know about the work, not only with its tone.
