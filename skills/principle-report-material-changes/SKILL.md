---
name: principle-report-material-changes
description: Apply when background work, such as subagents, reviews, or CI checks, finishes while a task is still open. Message the user when what they know or must decide changes, and fold routine completions into the next such message.
disable-model-invocation: true
---

# Report Material Changes

Message the user when the state of the work changes for them, not each time a task finishes.

This governs when to send a message while work is still open and what it repeats. The final message belongs to [close-with-the-outcome](../principle-close-with-the-outcome/SKILL.md), and delivery states to [integrate-through-review](../principle-integrate-through-review/SKILL.md).

- Keep track of what you last told the user: the delivery state, the recommendation, the blockers, and any open request. Compare each result with that, not with the previous result.
- Report at once, without waiting for other results: a failure that affects the outcome, a changed recommendation or conclusion, a safety concern, or a decision the user must make.
- Hold routine completions. When several results feed one decision, wait for those that could change it, then report them together. Hold them only while that work is still running; once nothing is left to wait for, report.
- Do not repeat a readiness report or an approval request while its state is unchanged. An open request stays open without a reminder.
- Match each result to the task and revision it describes. A duplicate changes nothing. A late result for an older revision does not replace newer evidence, but report a problem it shows that still applies.
- During long work, give a short progress update when a stage ends or the expected finish moves. Say what is done, what is running, and what comes next.
- If the host needs a reply to a routine completion, send one short line that names what is still running. Do not restate the results, the verdict, a known blocker, or an open request.

**The tests:**

- "What does the user know or need to do now that they did not before this result?" If nothing, hold it.
- "Could a result that is still running change a recommendation I have not given yet?" If so, wait for it, unless the user must act now. Report a change to one you already gave at once.
- "Have I already asked for this?" Do not ask again unless the state behind the request changed.
- "Would the user be surprised to learn later that I already knew this?" Report it now.
