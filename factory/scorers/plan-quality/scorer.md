---
name: Plan quality
description: Whether a plan can be built and checked without guessing.
stages: [plan]
labels:
  - value: testable
    score: 1
  - value: gaps
    score: 0.5
  - value: untestable
    score: 0
passingScore: 1
---
Grade the plan file the run's `plan` stage wrote.

- **testable**: every part of the task's acceptance and verification text maps to a criterion; every criterion cites its source and names a test or command and the wrong change it would catch; every open question is real, not a decision the documents already make.
- **gaps**: at least one criterion has no proof, no source or no `failsWhen`, or the `files` list misses a file the task needs.
- **untestable**: criteria that cannot be checked by a test or command, or a plan that invents a fact the documents do not state.
