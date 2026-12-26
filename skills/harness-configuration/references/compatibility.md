# Cross-Harness Compatibility

Verified: 2026-10-02. Sources and uncertainty are inherited from the linked harness references. This guide compares runtime meaning, not just whether the same Markdown file can be discovered.

## Portable skill baseline

The [Agent Skills specification][spec] defines these fields:

| Field | Portable shape | Constraint/purpose |
| --- | --- | --- |
| `name` | string | Required; 1–64 lowercase letters/numbers/hyphens; no edge or consecutive hyphens; match directory |
| `description` | string | Required; 1–1024 characters; include when to use |
| `license` | string | Optional license or bundled license reference |
| `compatibility` | string | Optional environment requirements; 1–500 characters if present |
| `metadata` | String-to-string map | Optional annotations; not automatically operational |
| `allowed-tools` | Space-separated string | Optional experimental pre-approval; implementation support varies |

Use directory `my-skill/SKILL.md` with matching `name`, a short description, and ordinary Markdown instructions. Keep harness-specific execution controls out of the baseline unless each target's behavior is checked. The specification's `allowed-tools` does not guarantee enforcement; [Pi](pi.md) ignores it in its core loader.

`disable-model-invocation` is a harness extension, not one of the six fields in the inspected specification. Several harnesses support it, but Codex uses a companion policy instead.

## Skill behavior matrix

Each cell summarizes the corresponding reference: [OpenCode](opencode-v2.md), [Codex](codex.md), [Claude](claude-code.md), [Cursor](cursor.md), [Copilot CLI](github-copilot-cli.md), [Pi](pi.md).

| Concern | OpenCode V2 | Codex | Claude Code | Cursor | Copilot CLI | Pi core |
| --- | --- | --- | --- | --- | --- | --- |
| Identity | Path-derived ID | Parsed name, fallback supported | Frontmatter name/directory routes | Documented matching folder/name | Frontmatter name | Name or parent-directory fallback |
| Name/directory mismatch | Accepted; name is label | Parser does not check | Allowed name override | Match required by docs; failure behavior unverified | Typically match; failure behavior unverified | Accepted without warning |
| Missing description | Registered, not advertised | Parse failure | First body line fallback | Required; failure behavior unverified | Required; failure behavior unverified | Not loaded |
| Automatic suppression | Metadata override or `disable-model-invocation` | `policy.allow_implicit_invocation: false` in companion | `disable-model-invocation` | `disable-model-invocation` | `disable-model-invocation` | Exact boolean `disable-model-invocation` |
| `allowed-tools` | Enforcement unverified | Ignored by inspected frontmatter parser | Turn-scoped pre-approval | Enforcement unverified | Active-skill pre-approval | Ignored by core loader |
| Unknown fields | General handling unverified | Ignored by frontmatter parser | Silently ignored | General handling unverified | Current binary unverified | Ignored by core loader |
| Malformed YAML | Unverified | Parse error after repair attempt | Skill loads without fields | Unverified | Unverified | Skill skipped |
| Same-name definitions | Later ID source wins | Both may appear; no merge | Scope-dependent; personal beats project | Exact skill priority unverified | First name source wins | First after resource ranking wins |

Unknown-field behavior is format-specific. A harness can ignore skill frontmatter while rejecting agent configuration, or fail open on a companion file. Do not apply one row as a blanket validation rule.

## Agent formats and identities

| Harness | Format | Identity | Conflict concern |
| --- | --- | --- | --- |
| [OpenCode V2](opencode-v2.md) | Markdown or `agents` JSONC | Path/config key | Agent definitions merge; permission rules append |
| [Codex](codex.md) | Standalone TOML | `name` | Custom agent is a session config layer, not `agents/openai.yaml` |
| [Claude Code](claude-code.md) | Markdown or `--agents` JSON | `name` / JSON key | Agent project scope wins; skill personal scope wins |
| [Cursor](cursor.md) | Markdown | `name` or filename | Cursor/project priority; compatibility paths do not prove TOML parsing |
| [Copilot CLI](github-copilot-cli.md) | Markdown | Relative path, separators become `--` | Same display name can coexist; official precedence docs contradict |
| [Pi example extension](pi.md) | Markdown | `name` | Project override only with `agentScope: both`; extension must be loaded |

`AGENTS.md`, `CLAUDE.md`, and repository instruction files are instruction sources, not custom-agent manifests. Their loading can differ for a main agent and a spawned subagent.

## Fields that look interchangeable

| Intent | Harness-specific controls | Conflict |
| --- | --- | --- |
| Read-only agent | OpenCode ordered `permissions`; Codex `sandbox_mode`; Claude `tools`/`disallowedTools` and permission mode; Cursor `readonly`; Copilot `tools`; Pi example `tools` | Different scope and enforcement; allowing shell execution can retain writes even without edit tools |
| No subagent launch | OpenCode `permissions` deny on `subagent`; Claude `disallowedTools: Agent`; Copilot `tools` allowlist without `agent`; Cursor none in the agent file | Copilot's only control is an allowlist, which Claude also reads as `tools`; see [Block subagent launch](#block-subagent-launch) |
| Background agent | Claude `background`; Cursor `is_background`; Pi extension dispatch mode; OpenCode subagent call mode | A copied spelling can lose the intended behavior |
| Tool selection | Claude/Copilot/Pi agent `tools`; OpenCode `permissions`; Codex session settings | Names and empty-list meaning differ |
| Model choice | OpenCode `provider/model#variant`; Codex model plus `model_reasoning_effort`; Claude ID/alias plus `effort`; Cursor bracket options; Copilot `models`/`modelPolicy`/`reasoningEffort`; Pi child CLI model | Similar `model` fields have different syntax, override order, and fallback |
| MCP dependencies | Codex skill `dependencies.tools`; Claude agent `mcpServers`; Copilot agent `mcp-servers`; OpenCode root `mcp.servers` | Different object shapes and lifecycle; declaring a dependency is not the same as restricting tools |
| File-scoped skills | Cursor/Claude `paths` | No verified equivalent enforcement in the other four harnesses |
| Explicit-only skills | OpenCode metadata/extension flag; Codex companion policy; Claude/Cursor/Copilot/Pi extension flag | A single shared field cannot be assumed to suppress all six |

Important empty-value cases:

- Copilot agent `tools: []` disables all tools; omitting it enables all.
- Pi example agent `tools: []` restores default child tool selection because no `--tools` argument is passed.
- Claude agent tools that resolve to nothing usually prevent launch.
- Pi settings `defaultTools: []` removes built-in tools, but not extension/SDK tools. This is not the Pi example agent's `tools` field.

## Discovery overlap

OpenCode, Cursor, and Copilot CLI discover some Claude directories; several harnesses share `.agents/skills`. Cursor also discovers Codex compatibility directories. A file placed for one harness can therefore become visible in another without explicit installation.

Check:

1. Every native and compatibility source that can load the definition.
2. Whether identity comes from a path, declared name, directory, or namespace.
3. Which duplicate wins, merges, or coexists, and whether symlinks deduplicate the same physical file.
4. Whether native controls are honored after a compatibility load.
5. Whether added directories, trust, plugins, or user configuration alter source priority.

This repository stores skill assets in `skills/`; that is an authoring location, not a universal automatic discovery path. Configure a supported additional source or install/link into the selected harness's discovery directory when asked to activate one.

## Migration examples

### Explicit-only skill

For Claude, Cursor, Copilot CLI, and Pi, supported skill frontmatter includes:

```yaml
disable-model-invocation: true
```

OpenCode also accepts it, but `metadata.opencode/autoinvoke` wins when both are present. Codex needs `agents/openai.yaml`:

```yaml
policy:
  allow_implicit_invocation: false
```

Validate the companion file: invalid metadata can discard the policy. Neither suppression mechanism itself revokes tools or prevents explicit invocation.

### Claude agent loaded by another harness

```yaml
name: reviewer
description: Review changes without editing files.
permissionMode: plan
disallowedTools: Write, Edit
```

Claude interprets these agent fields, subject to parent permission mode. Cursor needs its documented `readonly` control; Copilot CLI needs its tool-selection format; Pi's example extension consumes neither restriction field. Compatibility directory discovery does not preserve the authored operational constraints.

### Block subagent launch

Verified: 2026-12-12 for OpenCode, Claude Code, Copilot CLI, and Cursor; Codex and Pi not assessed. One Markdown agent file shared by these four can carry:

```yaml
disallowedTools: Agent
permissions:
  - action: subagent
    resource: "*"
    effect: deny
```

| Harness | Control in the shared file | Enforced |
| --- | --- | --- |
| [OpenCode V2](opencode-v2.md) | `permissions` deny on `subagent` | Yes, documented |
| [Claude Code](claude-code.md#block-subagent-launch) | `disallowedTools: Agent`, honored in plugin agents | Yes, documented |
| [Copilot CLI](github-copilot-cli.md#block-subagent-launch) | None; a `tools` allowlist would also remove every tool it does not name, in Claude too | No; prompt rule only |
| [Cursor](cursor.md#block-subagent-launch) | None; no agent field exists | No; prompt rule only |

Claude silently ignores unknown fields, including `permissions`. Native OpenCode, Copilot, and Cursor handling of the unknown key is unverified; a plugin loader that copies only known fields, as this repository's OpenCode adapter does, avoids the question for OpenCode. Keep a prompt rule against delegation as the fallback for hosts that enforce nothing.

For an agent that needs only a few tools, prefer an allowlist to a denylist. In Claude Code 2.1.355, an agent with only `disallowedTools` kept connected MCP tools that could write to other services, and did not get `Grep` or `Glob`. The line below gave it exactly these five tools (observed 2026-12-25). Copilot documents the same names as aliases; that its CLI applies them to plugin agents is unverified.

```yaml
tools: [Read, Grep, Glob, WebFetch, WebSearch]
```

### Enforce agent boundaries

Checked: 2026-12-25. Set boundaries with properties first. One Markdown agent file can carry every property below. Claude Code and Copilot CLI share `tools`; the others are specific to one host.

| Boundary | OpenCode V2 | Claude Code | Copilot CLI | Cursor |
| --- | --- | --- | --- | --- |
| No file edits | `permissions`: deny `edit` | `tools` without `Edit`, `Write`, `NotebookEdit` | Same `tools` list, through aliases | `readonly: true` |
| Read-only shell | `permissions`: deny `shell`, then allow command patterns | None in a plugin agent; include or omit `Bash` | Include or omit `Bash` | `readonly: true` |
| Launch no agents | `permissions`: deny `subagent` | `tools` without `Agent` | `tools` without `Agent` | None |
| Launch only named agents | `permissions`: allow `subagent` for each agent ID | None in a subagent; `Agent(name)` limits only a main agent | None found | None |
| No other connected tools | `permissions`: deny `*` first | `tools` allowlist | `tools` allowlist | Not assessed |

- **OpenCode:** the last matching rule wins, and shell patterns match text. `git diff*` also matches `git difftool`, which can run any command, and an allowed command can still write through a redirect. Deny `git difftool*`, `*--output*`, and `*>*` after the allow rules. `git fetch` can run a program through `--upload-pack` and overwrite a local branch through `<source>:<target>`, so allow one remote and deny options, colons, and quoting. The matcher reads a backslash as `/`. Any shell deny rule that a later `shell` rule on `*` does not override also makes OpenCode refuse every command its scanner cannot analyze, such as one that uses `eval`, so an agent that must run arbitrary builds needs an open shell and an outer sandbox instead of patterns. From the 2.5.1 source, 2026-12-26. A live check in 2.5.1 confirmed that a redirect wrote a file without the last rule and was refused with it.
- **OpenCode nesting:** an agent launched by another agent cannot launch its own unless the user raises `experimental.subagent_depth` from its default of 1. A plugin agent file cannot set it. Observed in 2.5.1.
- **Claude Code:** plugin agents ignore `permissionMode` and `hooks`, so an agent with `Bash` has a full shell, subject to the user's own permission settings.
- **Copilot CLI:** `tools` aliases are documented, but unverified for plugin agents.
- **Codex:** use `sandbox_mode` in its own TOML agent file; see [Codex](codex.md). **Pi:** its example extension reads `tools`; see [Pi](pi.md).

Where a cell says none, the boundary depends on the prompt or the user's settings. Report it as a limit instead of implying enforcement.

### Text added to a delegated agent's prompt

Checked: 2026-12-26. OpenCode is from the 2.5.1 source. The others are documented only, and their pages do not give the exact text. An agent that judges work should see the work, not a statement that another agent is waiting for it.

| Harness | Added to the agent's own prompt and the brief | What a plugin can remove |
| --- | --- | --- |
| OpenCode V2 | `You are a subagent spawned by another session.` before the first brief, from the subagent tool and from commands that run as a subagent. Follow-ups are unchanged | That line, with `ctx.session.hook("prompt", ...)`, which can edit the text before it is stored |
| [Claude Code][claude-startup] | Environment details in the system prompt, instruction files, a Git status snapshot, preloaded skills, and a list of other named agents when the agent has `SendMessage` | None of these through a [hook][claude-hooks]: `SubagentStart` only adds context, and `PreToolUse` can change only the brief. The agent file can omit `SendMessage` and set `omitClaudeMd` |
| [Copilot CLI][copilot-hooks] | `additionalContext` from `subagentStart` hooks, before the first message. Whether the CLI adds text of its own is not documented | No removal documented; `preToolUse` can change tool arguments |
| [Cursor][cursor-hooks] | Not documented beyond the agent prompt and the brief | No removal documented; `preToolUse` can change tool input |

### Choose a model per delegation

Verified: 2026-12-25 for OpenCode 2.5.1 and Claude Code 2.1.355, from the delegation tool each one gives its agents. Copilot CLI and Codex are documented only. Cursor and Pi not assessed.

| Harness | Model for one subagent call | Effort for one subagent call |
| --- | --- | --- |
| [OpenCode V2](opencode-v2.md) | `model` argument, `provider/model` | Yes, as a `#variant` suffix on the model |
| [Claude Code](claude-code.md#agent-precedence-and-exceptions) | `model` argument, family aliases such as `sonnet`; the host picks the version | `effort` argument, seen in the tool but not covered in the linked reference |
| [Copilot CLI](github-copilot-cli.md#agent-identity-priority-and-conflicts) | Per-call model, unless the definition sets `modelPolicy: required` | Per-call effort |
| [Codex](codex.md) | Explicit spawn value, unless the custom agent file sets `model` | Explicit spawn value, unless the custom agent file sets `model_reasoning_effort` |

Both tested tools limit when an agent may choose for itself: OpenCode's `model`, and Claude Code's `effort` or a costlier `model`, need the user's direction. A stored preference must therefore say that it is the user's direction.

### Display name differs from identity

For `release/SKILL.md` with `name: Publish Release`, OpenCode invokes ID `release` and displays the label. Pi uses `Publish Release` as the name and warns about invalid portable characters. Cursor requires a matching portable name according to its documentation. Preserve matching kebab-case identifiers and separate UI labels only where supported.

## Refresh this guide

Follow `SKILL.md` and [the source registry](sources.md). Recheck both sides of every changed compatibility claim. Label unresolved details unverified instead of extrapolating from another harness, historical issue, schema, or shared specification.

[spec]: https://agentskills.io/specification
[claude-hooks]: https://code.claude.com/docs/en/hooks
[claude-startup]: https://code.claude.com/docs/en/sub-agents#what-loads-at-startup
[copilot-hooks]: https://docs.github.com/en/copilot/reference/hooks-reference
[cursor-hooks]: https://cursor.com/docs/hooks
