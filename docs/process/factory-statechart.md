# Factory state chart

Generated from [factory.yaml](../../factory/factory.yaml) by `node tools/factory/statechart.mjs --write`; do not edit it by hand. G-079 fails when it differs from the blueprint, so a change to the flow shows here as a change to the picture (factory/DECISIONS.md FD-009).

A run starts at `plan`. A return to implement counts against `loopLimit` (3).

```mermaid
stateDiagram-v2
  state "plan (founder gate)" as plan
  state "implement" as implement
  state "verify" as verify
  state "publish" as publish
  state "audit-tests" as audit_tests
  state "review" as review
  state "e2e" as e2e
  state "merge (founder gate)" as merge
  state "handoff" as handoff
  [*] --> plan
  plan --> plan : revise
  plan --> implement : pass
  implement --> verify : pass
  implement --> implement : fail
  verify --> implement : fail
  verify --> publish : pass
  publish --> implement : fail
  publish --> audit_tests : pass
  audit_tests --> implement : fail
  audit_tests --> review : pass
  review --> implement : fail
  review --> e2e : pass
  e2e --> implement : fail
  e2e --> merge : pass
  merge --> implement : revise
  merge --> implement : fail
  merge --> handoff : pass
  handoff --> [*]
```

## Edges

| From | Outcome | To | When |
|---|---|---|---|
| plan | revise | plan | The founder answered 'revise'. A scorer's grade never sends a plan back (factory/DECISIONS.md, FD-001 item 5). |
| plan | pass | implement | The plan passes the Definition of Ready and is approved or needs no approval. |
| implement | pass | verify | The attempt left a new, clean commit. |
| implement | fail | implement | The attempt left changes it did not commit. |
| verify | fail | implement | Any gate failed. |
| verify | pass | publish | Every gate passed. |
| publish | fail | implement | The push was refused or a required check failed on the head commit. |
| publish | pass | audit-tests | Every required check passed on the head commit. |
| audit-tests | fail | implement | A test is missing, weak or does not prove its criterion. |
| audit-tests | pass | review | The tests prove every acceptance criterion. |
| review | fail | implement | The verdict is CHANGES REQUESTED. |
| review | pass | e2e | The verdict is APPROVE or SHALLOW for the head commit. |
| e2e | fail | implement | A user flow failed or exploration broke the change. |
| e2e | pass | merge | Every flow passed and exploration found nothing, or no runnable app exists under apps/ yet. |
| merge | revise | implement | The founder answered 'revise'. |
| merge | fail | implement | The pull request's head is not the reviewed commit, or a required check is not green on it; the run goes back through every check. |
| merge | pass | handoff | The reviewed commit is merged. |
| handoff |  | end |  |

## Founder gates

| Stage | Gate | Opens when |
|---|---|---|
| plan | founder_plan | The plan will change a file covered by .github/CODEOWNERS, or it has an open question. |
| merge | founder_merge | The change touches a file covered by .github/CODEOWNERS. |
