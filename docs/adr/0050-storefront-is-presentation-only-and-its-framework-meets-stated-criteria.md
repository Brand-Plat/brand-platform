# ADR-0050: Storefront is presentation-only, and its framework meets stated criteria

Status: Proposed
Stage: 0
Date: 2026-12-18
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: T0-070

## Context
The storefront is built outside this repository and imported into `apps/storefront` by T0-017. `TECH_STACK.md` lists Next.js for it because that is what the imported code uses, not because a decision with criteria chose it. If the storefront also computed prices, VAT or stock, those rules would live in two places, and the server's would no longer be the only one that counts. T0-070 asks for two decisions: the storefront holds no business rules, and its framework is ratified against stated criteria rather than because code exists.

## Decision
1. **Presentation-only.** `apps/storefront` holds no business rules: no prices, VAT, stock, payment state or eligibility are computed or decided there. It shows what the API returns, and it reads and changes state only through the API contracts in `packages/contracts`.
2. **Criteria for the storefront framework.** Any framework the storefront uses must meet each of these now. Each criterion comes from the document cited with it:
   1. It can be self-hosted in Ethiopia (ADR-0015; `TECH_STACK.md` Storefront row; the host itself is chosen in S-002) and runs on Node.js at the version ADR-0045 pins.
   2. It is written in TypeScript in strict mode on the repository toolchain (ADR-0003, superseded by ADR-0045, which keeps strict mode).
   3. It meets the requirements in `docs/testing/TESTING_GUIDE.md` "Storefront performance", checked by `pnpm check:budgets` (gate G-040). G-040 is built by T0-059 after T0-017, so T0-017 records this criterion as pending G-040, and T0-059 checks it (founder decision, 2026-12-18).
   4. It serves images from its own origin, with no offshore image service (ADR-0044, judged by that intent rather than by `next/image`).
   5. Its code is formatted and linted by Biome (ADR-0031).
   6. It uses no experimental features in production (ADR-0052).
   7. It works as an installable web app (`TECH_STACK.md` Storefront row).
3. **No framework is ratified yet.** This ADR does not ratify Next.js. T0-017 checks the founder's new storefront against the criteria in item 2 and records the result in `docs/testing/VERIFICATION_LOG.md`, and this ADR may be accepted after that, with criterion 3 still pending G-040.
4. **How criterion 3 is recorded.** T0-059 records each of the three requirements of "Storefront performance" (interaction, hydration, images) separately in `docs/testing/VERIFICATION_LOG.md`, as met, not met or pending, naming the task that completes each (T0-056 for the home-page interaction, T0-058 for images). Criterion 3 is met only when G-040 passes every requirement on the home, product and bag pages (founder decision, 2026-12-18).

## Enforcement
- The presentation-only rule (item 1) is enforced by review until G-015 (`pnpm test:arch`, T0-011) can stop `apps/storefront` from importing domain packages; T0-137 adds that rule.
- Criterion 3 is enforced by G-040; criterion 5 by G-008 (`pnpm exec biome ci`); criterion 2 by G-006 (`node tools/check-tsconfig.mjs`); criterion 6 as ADR-0052 says. Criteria 1, 4 and 7 are checked by the T0-017 review; criterion 1 needs a host, and T0-137 adds static checks for criteria 4 (image loader, remote patterns, CSP) and 7 (a web app manifest in the build output).

## Consequences
- A business rule found in the storefront is a defect to move behind the API, not a pattern to follow.
- A screen that needs a value the API does not return waits for a contract change; it does not derive the value itself. Formatting a value for display (the shared money formatter, East Africa Time and the Ethiopian calendar helpers) is presentation, not a business rule.
- T0-017 gains a check against item 2. If the imported storefront fails a criterion, the founder decides whether to fix the storefront or change this proposal before it is accepted.

## Revisit trigger
The T0-017 result against the criteria in item 2; or criterion 3 still not met once T0-056, T0-058 and T0-059 are done, in which case the founder decides.
