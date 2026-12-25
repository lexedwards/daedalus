---
name: setup-models
description: Choose which models and efforts agents use for each kind of delegated work, and save the choices as a model-preferences skill. Use only when the user explicitly invokes setup-models or asks to set up or change model preferences by role.
disable-model-invocation: true
---

# Set Up Models

Ask the user which model suits each role, then write their answers to a skill named `model-preferences`. Agents read that skill when they delegate, under [choose-models-by-role](../principle-choose-models-by-role/SKILL.md).

Change nothing until the user confirms the full result. If they cancel, leave every existing file as it was.

## 1. Choose the scope

Ask whether the preferences apply to every project on this machine or to the current repository. Do not assume one.

| Scope | Default location |
| --- | --- |
| Global | `~/.agents/skills/model-preferences/SKILL.md` |
| Repository | `.agents/skills/model-preferences/SKILL.md` at the repository root |

Use [harness-configuration](../harness-configuration/SKILL.md) to check three things about the current host:

- **Discovery:** whether it reads the default location. If not, offer a link from the skill directory it does read to the default location. Use a relative link inside a repository, and do not write a second copy.
- **Same-name skills:** which copy it uses when both scopes have one. If the other scope already has preferences, tell the user which copy this host is expected to use, or that it is unverified. Do not write precedence rules into either file.
- **Per-delegation choice:** whether it can set a model, and an effort, for each subagent. Tell the user about any choice it cannot apply.

## 2. Read the current state

1. List the models and efforts this host offers now, using what it exposes: its delegation tool, model list, or command line. If it exposes none, ask the user which models they have. Never fill the list from memory.
2. Read any `model-preferences` skill at the chosen location, and at the place any link would go. It belongs to this workflow only if it has the marker line from the [template](references/template.md). If the marker is missing, stop and ask; never overwrite it.

When preferences exist, start from them and ask only about:

- roles in the [catalogue](references/roles.md) that the file neither sets nor lists as skipped
- listed models this host does not offer
- anything the user wants to change

Name each model that is no longer offered, and the roles that use it. Let the user keep, replace, or remove it. In repository preferences, suggest keeping it, because another host may offer it.

## 3. Choose models for each role

Read the [role catalogue](references/roles.md). Take one lifecycle stage at a time, so the user can accept or change its roles together.

For each role, suggest one or more models in order of preference, an effort for each, and a short reason. In the reason, separate what you know from what you infer:

- **Fact:** stated by the host or by current documentation you read, such as context size or price.
- **Inference:** your judgment, such as "likely enough for renames". Label it.

If you know nothing reliable about a model, say so and ask.

The user can accept, change, or skip any role, and can add or rename roles. Not every model needs a role. Use only models the host listed or the user named.

## 4. Confirm and write

1. Fill in the [template](references/template.md). Name models and efforts in plain words that any host's agent can match to its own list, such as the model's published name and version. Leave out provider prefixes, identifier syntax, tool names, and settings.
2. Check that the file holds no credentials, account details, or machine-specific paths.
3. Show the user the full file, its destination, and any link you will create. Ask them to confirm.
4. Write it after they confirm, then read it back.

Repository preferences are meant to be shared. Do not add them to an ignore file, and leave the commit to the user's normal workflow.

## 5. Report

Say where the preferences are, whether this host can discover them now or needs a new session, and which choices it cannot apply. Tell the user to run `setup-models` again to change them.
