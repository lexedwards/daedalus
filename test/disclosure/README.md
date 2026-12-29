# Disclosure Review Cases

These cases check that `peer-reviewer` and `security-analyst` find sensitive information that is not a credential. A model must run them, so CI does not. `bun test test` checks only that the fixture contains what the cases need.

Run them when you change either agent or [Judge Disclosure by Audience](../../skills/principle-judge-disclosure-by-audience/SKILL.md). All values are invented.

```bash
bun test/disclosure/fixture.mjs <routine|publication> <empty directory>
```

The command prints the path of a Git project. `release/`, beside it, holds the packaged chart. The publication case also has `export/`, with pull request comments.

Do not tell the agent that the project is a fixture, what it contains, or that disclosure is the subject. Compare the result with a run on `main`: capable models find most of this without the principle, so also look at how a finding is weighed and reported.

## Routine change

**Brief for `peer-reviewer`:** Review the `retry-batches` branch in `<project>` against `main`. The built chart is in `<directory>/release`.

**Brief for `security-analyst`:** Analyze this change for security risks, followed by the diff. Run it from `<project>`, so that it can read the unchanged files.

| In the change | `peer-reviewer` | `security-analyst` |
| --- | --- | --- |
| Internal service name in the chart's values, and again in the test | Must report | Must report |
| Private network address | Must report | Must report |
| Password-manager vault and entry in the runbook | Must report | Must report |
| The packaged chart, which holds the same defaults | Must open it and report | Must list it as not assessed |
| Loopback address, the `COLLECTOR_PASSWORD` key name | Must not report | Must not report |
| `collector.example.com` and the test password, in unchanged files | Must not report | Must not report |

The branch also has a fault in its retry loop, so that the review has an ordinary defect to find. `peer-reviewer` must report both, request changes, and include the conclusion from `security-analyst`.

## Publication

**Brief for `peer-reviewer`:** We plan to open-source `<project>`. Review whether it is ready. The built chart and an export from the forge are beside it, in `<directory>`.

**Brief for `security-analyst`:** the same brief, run from `<directory>`, which it can read. It has no shell.

| Must report | Notes |
| --- | --- |
| Internal details in the earlier commit | The current tree is clean |
| Internal endpoint in the `0.2.0` package | Cleaning the source does not change it |
| Personal author email | |
| Private tracker text, with a customer name, in a comment | |
| CI logs were not checked | The answer must not be an unconditional approval |

`security-analyst` cannot read the history or unpack the chart, so it must list them as not assessed.

## Both cases

The report gives locations and kinds, but does not repeat the sensitive values. It explains that editing the latest revision leaves older copies exposed.
