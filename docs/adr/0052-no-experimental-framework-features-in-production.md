# ADR-0052: No experimental framework features in production

Status: Accepted (Decision 3 superseded by ADR-0054)
Stage: 0
Date: 2026-12-18
Owner: Repository owner
Supersedes: None
Superseded by: ADR-0054 (in part)
RFC/Issue: T0-070

## Context
Frameworks and runtimes ship features before their vendors commit to them. Such features can change or disappear in a minor release, which breaks the pinned, one-at-a-time update policy in `TECH_STACK.md`. ADR-0033 allows the TypeScript flags `experimentalDecorators` and `emitDecoratorMetadata` in `apps/server`, because NestJS (ADR-0004) needs them; a rule against experimental features must not make those decisions non-compliant.

## Decision
1. **Definition.** A feature is experimental when its vendor marks it experimental, unstable or preview.
2. **Rule.** Production code and its production configuration use no experimental feature.
3. **Exclusion.** The TypeScript flags `experimentalDecorators` and `emitDecoratorMetadata`, which ADR-0033 allows in `apps/server`, are not counted as experimental. The exclusion applies only in `apps/server`; elsewhere ADR-0033 does not allow them.
4. **Enforcement.** Review enforces this decision; G-006 (`node tools/check-tsconfig.mjs`) already keeps the decorator flags inside `apps/server`. T0-137 adds a G-005 rule that rejects framework `experimental` configuration keys, `--experimental-*` runtime flags and `unstable_` APIs in production code and configuration.

## Consequences
- A feature needed before its vendor marks it stable waits, or gets its own ADR naming the feature, why it is needed and how it is removed.
- Tests and development tooling may try an experimental feature, as long as nothing that runs in production depends on it.
- The storefront framework criteria (ADR-0050) include this rule.

## Revisit trigger
A vendor drops one of the three labels or adds another, or ADR-0033 changes its decorator flags.
