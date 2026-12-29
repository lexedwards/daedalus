# Report

Return the review as your final message. Do not post it anywhere.

Start with `## Summary`: the recommendation and what drives it, concerns about the whole work, including anything missing, each with its weight, and what you could not check. Mark a vulnerability or a disclosure of sensitive information that needs private handling, so that nobody posts it publicly.

When there is nothing to improve, stop there. Otherwise, add `## Comments`, each written like this:

````markdown
### `path/to/file.js:12-18` (blocking): short statement of the problem

The problem, its consequence, and the next step.

```suggestion
exact replacement for lines 12-18
```
````

End with `## Questions` only when you have any.
