# Hillclimb

Read this reference before recording a Hillclimb's baseline. It holds only the code-specific practice. The loop's rules belong to [iterate-against-a-measure](../../principle-iterate-against-a-measure/SKILL.md) and the measurement rules to [validate-measurements](../../principle-validate-measurements/SKILL.md).

Use Hillclimb for sustained improvement of one metric against a target. A one-off performance fix follows the bug-fix or implementation workflow instead.

## Hypotheses

- Ground each hypothesis in the traced architecture ([trace-before-changing](../../principle-trace-before-changing/SKILL.md)) and in a run's evidence of what limits the metric.
- For performance metrics, try the cheaper categories first: do not do the work, do less of it, do it later, do it concurrently, then do it cheaper. The next category is also a plateau response.

## Gate and Commits

- Use the project's own checks as the regression gate: the tests, type checks, and lint that cover the affected code. Run the gate before the baseline and after each change.
- Make one commit per kept change ([incremental-commits](../../incremental-commits/SKILL.md)). Put the hypothesis and the before and after values in the commit message.
- Revert a rejected change completely to the last kept commit before the next attempt.
- Keep the attempt log outside version control by default, in a task-scoped location ([dispose-owned-resources](../../principle-dispose-owned-resources/SKILL.md)). The commits record the kept changes; the log also records the reverted ones.

## Parallel Attempts

- Isolate each parallel attempt in its own workspace, started from the same kept commit ([isolate-mutable-state](../../principle-isolate-mutable-state/SKILL.md)).
- Do not measure timing-sensitive metrics concurrently on shared hardware; contention changes the configuration.
- When several attempts improve the metric, keep the best one. Measure each other winner again as a new attempt on top of it, so no untested combination lands.

## Delivery

Deliver the kept commits in the order they landed. Each recorded delta was measured against its parent, so do not reorder or combine them before review. Put the loop's final report in the PR description and hand the commits to [pr-delivery](../../pr-delivery/SKILL.md).
