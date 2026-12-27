# Factory state chart

Generated from [factory.yaml](../../factory/factory.yaml) by `node tools/factory/statechart.mjs --write`; do not edit it by hand. G-079 fails when it differs from the blueprint, so a change to the flow shows here as a change to the picture (factory/DECISIONS.md FD-009).

A run starts at `plan`. A return to implement counts against `loopLimit` (3).

```mermaid
stateDiagram-v2
  state "plan (founder gate)" as plan
  state "implement" as implement
  state "verify" as verify
  state "audit-tests" as audit_tests
  state "e2e" as e2e
  state "review" as review
  state "publish" as publish
  state "merge (founder gate)" as merge
  state "handoff" as handoff
  [*] --> plan
  plan --> plan : revise
  plan --> implement : pass
  implement --> verify : pass
  implement --> implement : fail
  verify --> implement : fail
  verify --> audit_tests : pass
  audit_tests --> implement : fail
  audit_tests --> e2e : pass
  e2e --> implement : fail
  e2e --> review : pass
  review --> implement : fail
  review --> publish : pass
  publish --> implement : fail
  publish --> merge : pass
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
| verify | pass | audit-tests | Every gate passed. |
| audit-tests | fail | implement | A criterion could break with every test passing, or a test breaks a stated rule (factory/DECISIONS.md, FD-016). |
| audit-tests | pass | e2e | The tests prove every acceptance criterion. |
| e2e | fail | implement | A user flow failed or exploration broke the change. |
| e2e | pass | review | Every flow passed and exploration found nothing, or no runnable app exists under apps/ yet (NO-APP), or an app exists without an e2e suite (NO-SUITE). |
| review | fail | implement | A requirement, a written rule or a founder decision is broken, or real use goes wrong and no other check catches it, or money, stock, sign-in, permissions, privacy or fiscal records can go wrong (factory/DECISIONS.md, FD-017). |
| review | pass | publish | The verdict is APPROVE or SHALLOW for the head commit. |
| publish | fail | implement | The push was refused or a required check failed on the head commit. |
| publish | pass | merge | Every required check passed on the head commit. |
| merge | revise | implement | The founder answered 'revise'. |
| merge | fail | implement | The pull request's head is not the reviewed commit, or a required check is not green on it; the run goes back through every check. |
| merge | pass | handoff | The reviewed commit is merged. |
| handoff |  | end |  |

## Founder gates

| Stage | Gate | Opens when |
|---|---|---|
| plan | founder_plan | The plan will change a file covered by .github/CODEOWNERS, it needs an edit only the founder can make, or it has an open question. |
| merge | founder_merge | The change touches a file covered by .github/CODEOWNERS. |
