---
name: principle-trace-before-changing
description: Apply before changing code, diagnosing a defect, or assessing a design. Ground decisions in the actual behavior, callers, and boundaries.
disable-model-invocation: true
---

# Trace Before Changing

Understand the real path before changing or judging it.

- Read the relevant behavior end to end, including callers, shared helpers, and system boundaries.
- Establish the intended behavior and the constraints already encoded in the project.
- Inspect sibling callers and shared functions before choosing where a fix belongs.
- Check existing conventions, interfaces, and dependencies before introducing a new pattern.
- Before generating implementation or tests, identify representative local examples and match their layout, naming, comments, and data shape unless the user requests a change.
- Treat a task's account of the project, tools, policies, and upstream options as a claim from when it was written. Check it against the current state before following the task's proposed approach. When the agreed outcome still holds but the approach is stale, report the change and confirm the new approach under [act-on-explicit-authority](../principle-act-on-explicit-authority/SKILL.md); do not follow the stale path or re-plan silently.
- Resolve observable questions through inspection or execution. Ask the user when missing intent materially changes the outcome.
- For a reported defect, prove it under [prove-bugs-before-fixing](../principle-prove-bugs-before-fixing/SKILL.md) first, then inspect or instrument enough of the path to distinguish the suspected causes.
- Keep the investigation bounded to the decision at hand. Do not substitute assumptions for evidence.

**The tests:**

- "Can I trace this input to the observable result and name the boundaries it crosses?" If not, inspect the missing path before choosing a change.
- "Which other callers use the code I am about to change?" Find them and establish whether they depend on the same behavior.
- "Does the task's description of the project, tools, and policies still match what I observe now?" If not, report the difference and confirm the approach before acting on it.
- "Did I observe this behavior, or infer it from a name or comment?" Check the source or run the path before treating the inference as fact. Validate worker reports under [evidence-before-verdicts](../principle-evidence-before-verdicts/SKILL.md).
- "Would more exploration change this decision?" If not, stop exploring and act on the evidence already gathered.
