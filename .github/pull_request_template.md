<!-- Title: <type>(<scope>): <subject>, at most 72 characters. See docs/process/ENGINEERING_WORKFLOW.md. -->

## What and why

## Verification
Commands from the task and their output:

```
```

## Definition of done
CI already fails on: the Task and Req trailers (G-001, G-002), broken links (G-025), commented-out code, TODOs without a task and undeclared imports (G-005), dead code and unused or unlisted dependencies (G-013).

- [ ] The task's stage tag is current or earlier
- [ ] Acceptance tests written first and passing; property tests for any invariant touched
- [ ] No floating-point money, no local-time storage, no personal data in logs, events, errors, fixtures or URLs
- [ ] `pnpm test:arch` passes; contracts and OpenAPI regenerated; new error codes catalogued
- [ ] Migration rules followed (header, phase, Squawk, ledger); no applied migration edited
- [ ] Loading, empty, error, offline and pending-payment states handled (UI work)
- [ ] Docs updated
- [ ] A change that needs a review (docs/process/ENGINEERING_WORKFLOW.md section 4: a deep change, an ADR, and some dependency updates) had one independent review; for money, authentication or security code a different provider reviewed, or a fresh session with no context (docs/process/AGENT_OPERATING_MANUAL.md). Any other change says `Reviewed-by: none`.

<!-- Money, authentication or security code (tools/check_pr_scope.py): anthropic, openai, google or human. If both are the same provider, add 'Review-context: none' only when the reviewer was a fresh session given nothing from the build. -->
Built-by: 
Reviewed-by: 

Task: T0-000
Req: 
