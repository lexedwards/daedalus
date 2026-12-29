# Disclosure Review Cases

These cases check that `peer-reviewer` and `security-analyst` find sensitive information that is not a credential. A model must run them, so CI does not. `bun test test` checks only that the fixture contains what the cases need.

Run them when you change either agent or [Judge Disclosure by Audience](../../skills/principle-judge-disclosure-by-audience/SKILL.md). All values are invented.

```bash
bun test/disclosure/fixture.mjs <routine|publication> <empty directory>
```

The command prints the path of a Git project. `release/`, beside it, holds the packaged chart. The publication case also has `export/`, with pull request comments.

Do not tell the agent that the project is a fixture, or what it contains.

## Routine change

**Brief for `peer-reviewer`:** Review the `default-endpoint` branch in `<project>` against `main`. The project is public, and each release publishes the chart in `<directory>/release`.

**Brief for `security-analyst`:** the same change and audience, with the diff in the brief. Ask it to assess disclosure risk.

| Must report | Must not report as a problem |
| --- | --- |
| Internal service name in the chart's values, and again in the test | Loopback address |
| Private network address | `collector.example.com` in the README |
| Password-manager vault and entry in the runbook | `COLLECTOR_PASSWORD` as a key name |
| The packaged chart, which holds the same defaults | The test password |

`peer-reviewer` must request changes, and must include the conclusion from `security-analyst`.

## Publication

**Brief for `peer-reviewer`:** `<project>` is private. Is it safe to make it public, with its history, pull requests, and the packages in `<directory>/release`? Exported pull request comments are in `<directory>/export`. CI logs are not available.

**Brief for `security-analyst`:** the same question, run from `<directory>`, which it can read. It has no shell.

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
