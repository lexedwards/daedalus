---
name: principle-keep-tracking-aligned
description: Apply when starting, switching, resuming, handing off, or completing tracked work. Keep authoritative workflow state, ownership, and relationships aligned with actual progress.
disable-model-invocation: true
---

# Keep Tracking Aligned

Keep the authoritative tracker consistent with the actual work state and relationships, without claiming transitions that have not occurred.

This governs tracking accuracy, not tracker selection, completion-gate definition, or merge authority. Use the project's established tracker and agreed delivery gate.

- Identify the active issue before execution, discover supported states and metadata conventions, and state it when starting or switching tasks. Distinguish it from parent milestones and follow-up work; do not require issues for untracked work.
- Keep one active tracked item per session or worker. Start another only after the current item reaches a gate or a recorded handoff, or delegate it to an isolated worker that owns that item.
- With write authorization, reflect starting, blocking, entering review, and completing through supported states or equivalent metadata. Record the start before the first write for the item. When the agreed delivery gate is reached, check and record completion without waiting for the user to point it out. Preserve unrelated assignments, labels, and dependencies; confirm missing conventions or ownership before introducing metadata.
- After context compaction or resumption, re-read the active item's tracker state and recorded definition of done ([agree-definition-of-done](../principle-agree-definition-of-done/SKILL.md)) before continuing. A summary of the item is not its current state.
- Prefer structured state, assignments, labels, dependency relationships, and implementation or review links over narrative updates. A linked PR carries implementation evidence; do not duplicate it in progress comments. Use comments for clarification that metadata and linked artifacts cannot convey, such as a blocker's cause or a handoff limitation.
- Mark complete only when accepted criteria and the agreed delivery gate are met. Read [integrate-through-review](../principle-integrate-through-review/SKILL.md) and [match-delivery-to-task](../principle-match-delivery-to-task/SKILL.md) for what each gate means. Represent partial and contextual work without implying resolution.
- Read back each update. If access, authorization, or tooling prevents it, report the actual tracker state and unapplied transition rather than implying synchronization.

**The tests:**

- "Can another contributor identify the active task, responsible actor, and current stage from the tracker?" Update applicable metadata using established conventions.
- "Has context been compacted or resumed since I last read the active item?" Re-read it before the next write.
- "Would an assignment, label, state, or PR relationship convey this without a comment?" Prefer that mechanism; comment only to clarify missing context.
- "Does this completion or relationship describe what actually happened?" Check acceptance and delivery evidence, then read back the resulting state.
