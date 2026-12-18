<!-- Title: <type>(<scope>): <subject>, at most 72 characters. See docs/process/ENGINEERING_WORKFLOW.md. -->

## What and why

## Verification
Commands from the task and their output:

```
```

## Definition of done
- [ ] Task ID and requirement IDs below; stage tag is current or earlier
- [ ] Acceptance tests written first and passing; property tests for any invariant touched
- [ ] No floating-point money, no local-time storage, no personal data in logs, events, errors, fixtures or URLs
- [ ] `pnpm test:arch` passes; contracts and OpenAPI regenerated; new error codes catalogued
- [ ] Migration rules followed (header, phase, Squawk, ledger); no applied migration edited
- [ ] Loading, empty, error, offline and pending-payment states handled (UI work)
- [ ] Docs updated and links resolve
- [ ] No dead code, no commented-out code, no TODO without a task ID, no unused or unlisted dependency
- [ ] A deep change (money, authentication, privacy or migration paths, or five or more files outside docs/) had one independent review; for money, authentication or security code a different provider reviewed, or a fresh session with no context (docs/process/AGENT_OPERATING_MANUAL.md). Any other change says `Reviewed-by: none`.

<!-- Money, authentication or security code (tools/check_pr_scope.py): anthropic, openai, google or human. If both are the same provider, add 'Review-context: none' only when the reviewer was a fresh session given nothing from the build. -->
Built-by: 
Reviewed-by: 

Task: T0-000
Req: 
