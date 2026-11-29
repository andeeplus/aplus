---
'aplus': patch
---

final-review: pass `ready to ship` only when the checks are green and no counted `easy` or `rework` finding and no design decision is open, so the change meets code-quality's standard. Reviewers and the second opinion start from the change, the issue, spec or request, and the project instructions alone. Rework is fixed in the change, and a design decision ends the gate with options for the user. Findings apply only to what the change adds or rewrites, at a `balanced` (default) or `strict` posture stamped with the verdict, and the gate ends in bounded steps: one fix pass, one re-check where only findings the fixes introduced or left unfixed, and correctness bugs in the change, count, and the second opinion's rounds. A stamped `not ready` is not reused. A new `scan` command lists added lines that match workaround patterns across languages, as leads for the quality reviewer; a project tunes them in `.final-review-scan`, read at the merge base.
