---
name: principle-agree-definition-of-done
description: Apply before executing or delegating a unit of work, and when claiming it complete. Agree and record its outcome, acceptance criteria, delivery gate, and exclusions where they survive context loss, then check completion against them.
disable-model-invocation: true
---

# Agree the Definition of Done

Agree a short definition of done before execution, record it where it survives context loss, and judge scope and completion against it.

This governs where a unit of work ends, not which gates are justified, what each delivery state means, or how the tracker moves. Gate obligation belongs to [keep-gates-traceable](../principle-keep-gates-traceable/SKILL.md); deliverable types to [match-delivery-to-task](../principle-match-delivery-to-task/SKILL.md); delivery states to [integrate-through-review](../principle-integrate-through-review/SKILL.md); tracker transitions to [keep-tracking-aligned](../principle-keep-tracking-aligned/SKILL.md); change size to [smallest-complete-change](../principle-smallest-complete-change/SKILL.md).

- Before the first write, state the definition of done:
  - **Outcome:** what will be true when the work is finished.
  - **Acceptance criteria:** observable checks that show the outcome holds.
  - **Delivery gate:** the agreed state that ends the work, such as PR opened, merged, named post-merge workflows passed, or findings accepted.
  - **Out of scope:** adjacent work this task will not do.
- Confirm it with the user when the request or tracker item does not already accept it. A plain request with an obvious outcome can be stated in one line and confirmed by the user's next instruction; do not hold up trivial work for a ceremony.
- Record it in the authoritative tracker item. For untracked work, record it with the work, such as its plan, task file, or PR description. Chat alone does not survive compaction or handoff.
- Treat discoveries outside it, such as further hardening, adjacent defects, or new failure modes, as proposed follow-up items. Do them in the current task only after the user confirms a scope change, then update the record.
- When claiming completion, check each criterion with its evidence and name the gate reached. Report unmet criteria as remaining work, not as done.
- An investigation's [contract](../code-crafting/references/investigations.md) is its definition of done; record and check it the same way.

**The tests:**

- "Where would another agent find this work's outcome, criteria, gate, and exclusions after compaction?" If only in chat, record it in the tracker item or with the work.
- "Is this next step inside the recorded definition of done?" If not, propose it as a follow-up instead of doing it.
- "Which criterion does this completion claim satisfy, with what evidence, at which gate?" A claim that cannot name them is not complete.
