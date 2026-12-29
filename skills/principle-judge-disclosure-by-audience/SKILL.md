---
name: principle-judge-disclosure-by-audience
description: Apply when reviewing work that others can or will be able to read, or when judging whether it is safe to publish. Check what it reveals to that audience, not only whether it contains credentials.
disable-model-invocation: true
---

# Judge Disclosure by Audience

Compare what the work reveals with who will be able to read it. A clean credential scan does not show that nothing sensitive is exposed.

This governs how to find and judge disclosure in work under review. Where sensitive work is tracked belongs to [public-work-public-tracking](../principle-public-work-public-tracking/SKILL.md); what counts as a finding belongs to [evidence-before-verdicts](../principle-evidence-before-verdicts/SKILL.md).

- **Establish the audience.** Find out who can read the work now, and who will after the change. Wider distribution, such as making a repository public or publishing a package, changes a trust boundary. If you cannot tell, state the audience you assumed.
- **Look beyond credentials.** Check for:
  - Operational details: internal host names, DNS names and URLs, real IP addresses, network layout, and deployment identifiers.
  - Pointers to secrets: store paths, and password-manager vaults or entries, even without a value.
  - Personal data: names, email addresses, and account identifiers, including commit authors.
  - Private text: content copied from trackers, chats, customers, or incidents.
- **Judge each item in context.** Loopback addresses, reserved example names and address ranges, product names, secret variable names without a value, public documentation, and clearly synthetic test data are not findings by themselves.
- **Match the depth to the occasion:**

| Occasion | Inspect |
| --- | --- |
| Routine change | Changed files, docs, tests, and the outputs generated or packaged from them |
| Publication, or any wider audience | Also reachable history on every branch and tag, author metadata, pull requests and comments, available CI logs and artifacts, and distributed packages. Open packages; do not infer their contents from the source |

- **Follow the copies.** Editing the latest revision does not remove history, published packages, logs, or comments. Say which older copies stay exposed and what each needs, such as replacing a package or rewriting history. Those actions need the owner's decision.
- **Report without disclosing.** Give the location, kind, audience, severity, and fix, and never the sensitive value. Do not fetch live secrets. Keep the finding private, even when the work itself is public.
- **Report coverage.** Name what you inspected and what you could not. An uninspected surface is a gap, not a pass, so do not call work safe to publish while one remains.

**The tests:**

- "Who can read this after the change, and would the owner have told them this?" If not, report it, whether or not it unlocks anything.
- "Is this real, or an example?" Check the value and its use before reporting it.
- "Where else does this already exist?" Check generated and older copies before accepting a fix to the source.
- "Could someone learn the value from my report?" Replace it with its location and kind.
