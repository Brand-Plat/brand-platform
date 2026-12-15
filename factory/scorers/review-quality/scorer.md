---
name: Review quality
description: Whether a review checked the change rather than restating it.
stages: [review]
labels:
  - value: rigorous
    score: 1
  - value: shallow
    score: 0.4
  - value: unsupported
    score: 0
passingScore: 1
---
Grade the `review.md` the run's `review` stage wrote, against the diff it reviewed.

- **rigorous**: the verdict names the head SHA; each finding cites a file and line and says how to show the failure; the review checked the acceptance criteria and the Definition of Done item by item and tried at least the boundaries and failure paths the change has.
- **shallow**: correct as far as it goes, but it restates the diff, skips criteria, or approves without trying to break anything.
- **unsupported**: a finding that is wrong about the code, a verdict for a different SHA, or an APPROVE with an unresolved blocker or should-fix.
