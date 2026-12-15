---
name: Task outcome
description: Whether a whole run delivered its task cleanly.
scopeMode: task
labels:
  - value: clean
    score: 1
  - value: rework
    score: 0.6
  - value: escalated
    score: 0
passingScore: 0.6
---
Grade the whole run record for one task.

- **clean**: merged at the reviewed SHA with every check green, no more than one return to `implement`, and the Definition of Done passed at handoff.
- **rework**: merged cleanly, but after two or more returns to `implement`, or a founder 'revise'.
- **escalated**: the run hit the loop limit, stopped for the founder, or the merged commit later needed a fix for something the run should have caught.
