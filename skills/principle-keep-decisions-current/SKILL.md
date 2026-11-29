---
name: principle-keep-decisions-current
description: Apply when a material decision is made, changed, or provisionally defaulted, or when work depends on one. Record its status in the authoritative artifact that dependent work reads, and update it there when the decision changes.
disable-model-invocation: true
---

# Keep Decisions Current

Each material decision has one current status, open, provisional, or accepted, recorded where the work that depends on it will read it.

This governs a decision's status and where it is recorded. It does not cover rationale, workflow state, or obligation. Rationale belongs to [preserve-decision-context](../principle-preserve-decision-context/SKILL.md), workflow state to [keep-tracking-aligned](../principle-keep-tracking-aligned/SKILL.md), and whether a default may become a gate to [keep-gates-traceable](../principle-keep-gates-traceable/SKILL.md). An unchanged decision whose underlying conditions have changed belongs to [trace-before-changing](../principle-trace-before-changing/SKILL.md).

- Record the status in the authoritative artifact that dependent work reads, such as the parent plan, requirements, ADR, or task. Chat, comments, and PR descriptions are not that artifact.
- When a discussion or child task settles, reverses, or reopens a decision, update the authoritative artifact before reporting the work as done or handing it off.
- Mark a default chosen to unblock work as provisional, and name who can accept it. It stays provisional until that person accepts it. Reuse and elapsed time do not make it accepted.
- Before depending on a decision, read its status in the authoritative artifact. Treat an open or provisional decision as open or provisional, and do not cite it as agreed.

**The tests:**

- "Would someone who reads only the authoritative artifact act on the decision as it now stands?" If not, update the artifact.
- "Did this discussion or task settle something the parent still lists as open?" Record the outcome in the parent.
- "Is this default marked accepted only because nobody objected?" Keep it provisional and ask the person who can accept it.
