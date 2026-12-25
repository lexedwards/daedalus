---
name: principle-give-actionable-feedback
description: Apply when writing review comments for the author of a plan, change, or document. State each concern so the author knows what is wrong, why it matters, and what to do next.
disable-model-invocation: true
---

# Give Actionable Feedback

Write each review comment so the author can act on it without asking what you meant.

This governs how to express a concern, not whether it is valid. What counts as a finding, its severity, and how to treat uncertainty belong to [evidence-before-verdicts](../principle-evidence-before-verdicts/SKILL.md). The consumer sets the output layout.

- **State the concern.** Say what is wrong, why it matters, and what to do next.
- **Offer a way forward.** Give an exact replacement when the fix is small and the output layout has a place for one. Otherwise, give short steps or an example, and leave the design to the author.
- **Support it.** Point to the code, an acceptance criterion, or official documentation.
- **Give it a weight:**
  - `blocking`: a critical, high, or medium finding. It must be resolved first.
  - `nit`: optional, such as a preference or small improvement. It never blocks.
  - `follow-up`: worth doing, but outside this work.
- **Explain a repeated problem once.** At each other location, name the problem and refer to the full explanation.
- **Be fair.** Withdraw a concern when evidence answers it. Give brief, specific praise when it is earned, and none otherwise.

Ask a question only when you cannot find the answer and it would change your recommendation. Say what is unknown, why it matters, and what each answer would mean.

> **Avoid:** Is this test really checking anything?
>
> **Prefer:** This test passes when `items` is empty because the loop never runs. Assert that `items` has entries before the loop, so a missing response fails the test.

**The tests:**

- "Could the author start on this comment without replying to me?" If not, add the consequence or the next step.
- "Is this a bare question, such as 'Why?', or a reaction?" Rewrite it as a concern, or remove it.
- "Can the author tell what must change from what is optional?" Add the weight.
