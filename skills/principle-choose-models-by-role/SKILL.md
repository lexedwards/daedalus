---
name: principle-choose-models-by-role
description: Apply when delegating work to a subagent. Use the model the user prefers for that kind of work, and otherwise leave the choice to the host.
disable-model-invocation: true
---

# Choose Models by Role

When you delegate, use the model the user chose for that kind of work. Without a recorded choice, leave the model to the host.

This governs which model a subagent runs on, not whether to delegate or which agent to use. Recording the choices belongs to the `setup-models` skill, which only the user runs.

- Name the role of the work before you delegate: the kind of work, such as a quick lookup, implementation, or review, not the agent that does it. One agent can fill several roles.
- If a `model-preferences` skill is available, load it and follow it. It holds the user's explicit choices. Load it once, not for every delegation.
- Leave the model unset when there are no preferences, the role is skipped or missing, or the host offers none of the listed models. Delegate anyway; never block on a model.
- A model the user names for the current task wins over the recorded preference.
- Do not guess a model, and do not substitute a similar one that is not on the list.

**The tests:**

- "Which role is this work, and does the user have a preference for it?" Check before the first delegation.
- "Did the user choose this model, or did I?" If you did, leave it unset.
- "Would this delegation still work with no preferences?" It must.
