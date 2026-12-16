---
name: principle-validate-measurements
description: Apply when a claim or decision rests on a measured number, such as latency, size, cost, or a pass rate. Trust a result only when every run did the intended work under matched conditions and the effect is larger than the noise.
disable-model-invocation: true
---

# Validate Measurements

Trust a measured result only when the runs did the intended work under matched conditions and the effect is larger than the noise.

This governs whether a number can support a claim, not how to iterate towards a target, how much verification a change needs, or how to report findings. Iteration belongs to [iterate-against-a-measure](../principle-iterate-against-a-measure/SKILL.md); verification scope to [verify-in-proportion-to-risk](../principle-verify-in-proportion-to-risk/SKILL.md); findings and uncertainty to [evidence-before-verdicts](../principle-evidence-before-verdicts/SKILL.md).

- Before running, state the claim and the result that would change the decision.
- Sample enough runs to separate the effect from noise. Report the median and the spread, such as the range or interquartile range. Treat an effect smaller than the spread as no measurable difference.
- Name what limits the result with evidence from a run, such as a profile, trace, or resource counter. Do not infer the limit from reading the code.
- Rule out errors, skipped or cached work, and work that never ran. Have the harness count its errors and the work it completed, and check those counts before reading the metric.
- Run both sides with the same configuration: inputs, environment, settings, load, and warm-up. Record any difference that cannot be removed.
- Before freezing a harness, show that it tells a reproducing case apart from an easier case. A harness that scores both alike cannot detect the effect.

**The tests:**

- "What result would change my decision, and did I state it before running?" If not, state it and run again.
- "Is the effect larger than the spread across runs?" If not, report no measurable difference.
- "How do I know every run did the work?" Show the error and completion counts.
- "What differs between the two sides apart from the change?" Remove the difference or record it.
- "Did a run show what limits the result, or did I guess from the code?" Measure before naming the limit.
- "Would this harness score an easier case the same as the real one?" If so, fix the harness before trusting it.
