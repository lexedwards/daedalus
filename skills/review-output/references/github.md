# GitHub

Post the review on the pull request as one review with inline comments, using the bundled script. It needs Node and an authenticated `gh`. Its path is relative to the skill's directory, not this file's. Run it with `--help` for the input format, options, and exit statuses.

```bash
node scripts/post-review.mjs [--repo <owner/name>] [--dry-run] <pr> <<'REVIEW'
{
  "commit": "<full SHA you reviewed>",
  "event": "request-changes",
  "body": "The summary",
  "comments": [
    { "path": "src/file.js", "start": 12, "line": 18, "body": "**blocking:** The problem, its consequence, and the next step." }
  ]
}
REVIEW
```

**Put each concern on the hunk it is about.** Every concern about specific lines is its own entry in `comments`, with its `suggestion` block when it has one, so the author can reply to, apply, and resolve it in place. Never gather concerns into `body`.

- **Missing work** still has a place: comment on the changed lines that create the need. For example, put a missing test on the new function.
- **A problem in unchanged code** goes on the changed lines that make it matter, and names the other file and line.
- **A repeated problem** gets its full comment on the first hunk and a short one on each of the others.

Keep `body` to the recommendation, what drives it in a sentence or two, and what you could not check. Mention a concern there only when it is about the whole change and no hunk fits. Do not list or repeat the inline comments.

1. **Hold back private findings.** If a finding is a disclosure of sensitive information, or a vulnerability in a repository that is or may become public, leave its details out, use `comment` rather than `approve`, and report it privately in your final message.
2. **Get the line numbers** with `--show-diff`. It prints the head commit and numbers every line you can comment on, without needing a checkout.
3. **Fill in the input.** Put a question about specific lines on its hunk too. Start each comment with its weight. `start` is optional for a single line. Set `event` to `approve`, `comment`, or `request-changes`, to match your recommendation.
4. **Check it with `--dry-run`.** GitHub accepts inline comments only within one hunk of the diff. The script lists the rest under `moved` and would put them in the body. Move each one to the nearest relevant lines in a hunk and check again, until `moved` is empty or no hunk fits.
5. **Post once.** If posting fails and you cannot tell whether it reached GitHub, look at the pull request before you try again.
6. **If the pull request has moved** (exit 3), review the new commits before you post.

GitHub does not let you approve or request changes on your own pull request. The script posts a comment instead and keeps your recommendation in the text.

Finish with a short final message: the review's link, the recommendation, and anything you held back or could not post. If you cannot post at all, return the full [report](report.md) and say why.

Post only this review. Do not merge, close, label, or resolve anything.
