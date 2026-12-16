---
name: principle-suggest-retrospective-at-closure
description: Apply when reporting a unit of work's closure to the user. Suggest a retrospective once, only at verified closure, and run an accepted one in a separate session.
disable-model-invocation: true
---

# Suggest a Retrospective at Closure

Offer a retrospective once, when a unit of work closes with verified evidence, and keep an accepted retrospective apart from the closed work.

This governs when to offer a retrospective and where an accepted one runs, not when work is done or how the review works. Closure is judged against [agree-definition-of-done](../principle-agree-definition-of-done/SKILL.md). The review procedure belongs to the `retrospective` skill, which runs only when the user requests or accepts it.

- Suggest it only at verified closure: the unit of work reached its recorded definition of done, with evidence for each criterion.
- Do not suggest it at pauses, blocked steps, or partial handoffs.
- Suggest it at most once for each unit of work. Do not repeat it after the user declines or ignores it.
- Make the suggestion part of the final report, as [close-with-the-outcome](../principle-close-with-the-outcome/SKILL.md) describes.
- Only the agent that reports to the user suggests it. A delegated worker reports closure to its delegator and does not suggest it. A coordinator suggests it once for the whole unit, not once for each worker.
- If the user accepts, run the retrospective in a separate session, so improvement work does not mix with delivery:
  1. Where the harness supports it, start a fresh or background session. Give it the closed session's identifier or transcript as its source, and an explicit request to run the `retrospective` skill on that source.
  2. Otherwise, give the user the reference or command to start that session themselves.

**The tests:**

- "Has this unit of work reached its definition of done, with evidence?" If not, do not suggest a retrospective.
- "Have I already suggested one for this unit of work, or am I reporting to a delegator?" If so, do not suggest it.
- "Would the accepted retrospective run in the session that did the work?" Start it in a separate session instead.
