---
name: principle-dispose-owned-resources
description: Apply when creating workspaces, branches, temporary files, or runtime resources for a task, and when that task closes. Make each resource attributable to its task and remove your own once their contents are integrated or no longer needed.
disable-model-invocation: true
---

# Dispose of Owned Resources

Make every resource a task creates attributable to that task, and remove it when the task closes; leave everything you cannot attribute alone.

This governs the lifecycle of created resources, not whether to create them. Separating writers belongs to [isolate-mutable-state](../principle-isolate-mutable-state/SKILL.md); when a task is finished belongs to [agree-definition-of-done](../principle-agree-definition-of-done/SKILL.md); authority for destructive actions comes from [act-on-explicit-authority](../principle-act-on-explicit-authority/SKILL.md).

- Name or record each created resource so its owning task is clear: worktrees, branches, temporary directories, containers, images, volumes, and networks. Prefer names that carry the task's identifier, and list the resources in the task's work record.
- Put temporary files in a session- or task-scoped location. When that space runs out, report it; do not switch to an arbitrary directory, where ownership becomes unclear.
- At closure, remove your own resources once their contents are integrated or no longer needed. Closure means the work reached its delivery gate or was abandoned. Report what was removed, and anything kept and why.
- To list a Git repository's worktrees and branches with their state, run the read-only [workspace audit](references/workspace-audit.md). It reports facts, not ownership: `integrated` entries your task owns are disposable, and the reference says what to do with every other finding.
- On handoff, record the resources and their state in the handoff instead of removing them; the receiving owner disposes of them.
- The task's request covers removing local resources it created whose contents are integrated or disposable under the agreed disposition. Ask before removing anything else, including resources that hold unintegrated work such as uncommitted changes or unpushed commits, data-bearing volumes or images, and remote branches the repository's convention does not remove.
- Never remove a resource you cannot attribute to the task, even when it looks stale. Report it instead.

**The tests:**

- "Could someone tell which task owns this resource and whether it is still in use?" If not, name or record it before relying on it.
- "Has this task closed, and are its resources' contents integrated or disposable?" If both, remove them and report what remains.
- "Did this task create this resource?" If you cannot show it did, leave it and report it.
