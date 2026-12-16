---
name: principle-iterate-against-a-measure
description: Apply when repeatedly changing something to improve one metric towards a target. Agree the metric, baseline, regression gate, and stop rule first, then test one change at a time and keep only changes that beat the noise and pass the gate.
disable-model-invocation: true
---

# Iterate Against a Measure

Improve one agreed metric through single-change experiments: keep each change that beats the noise and passes the regression gate, and revert the rest in full.

This governs the improvement loop, not whether a measurement can be trusted, the task's delivery gate and scope, or how work is ordered into slices. Measurement validity belongs to [validate-measurements](../principle-validate-measurements/SKILL.md); the delivery gate and scope to [agree-definition-of-done](../principle-agree-definition-of-done/SKILL.md), which records the stop rule as an acceptance criterion; slice order to [sequence-verifiable-slices](../principle-sequence-verifiable-slices/SKILL.md).

- Before the first change, agree one metric, the direction that counts as better, and a stop rule. The stop rule pairs a target with an optional minimum number of attempts.
- Before the first change, record a baseline and a passing regression gate.
- Make one change per measurement. Never stack untested changes.
- Keep a change only when the metric moves past the noise and the regression gate passes. Otherwise, revert the change in full.
- Log every attempt, kept or reverted, with its hypothesis, before and after values, and verdict.
- On a plateau, change the category of hypothesis or combine near-misses before concluding.
- Rank correctness and simplicity above the metric. Reject a gain that breaks behavior or adds complexity out of proportion to it.
- Never relax the stop rule without the user's confirmation. When attempts stop making progress, report a stall instead of continuing.
- Report the baseline and final values with the delta, the number of kept and reverted attempts, and the next untried idea.

**The tests:**

- "Which metric, direction, and stop rule did we agree before the first change?" If none, agree them before changing anything.
- "Does this measurement test exactly one change against the last kept state?" If not, revert to that state and test one change.
- "Did this change beat the noise and pass the gate?" If either answer is no, revert it in full.
- "Can someone read every attempt, including the reverted ones, from the log?" If not, record the missing attempts.
- "Have I tried a different category of hypothesis since the plateau began?" If not, try one before concluding.
- "Am I about to lower the target or keep going without progress?" Ask the user or report the stall.
