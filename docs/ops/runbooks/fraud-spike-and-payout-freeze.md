# Fraud spike, payout freeze and pause-all-looks

- **Owner:** Risk owner and Finance owner
- **Environment:** Production (back-office and storefront flags)
- **Version:** 0.1.0
- **Last validated:** Never (Stage 0 baseline)
- **Validation state:** Unvalidated — illustrative
- **Exercise report:** None yet (file under [drill-reports/README.md](drill-reports/README.md))

**Trigger:** Sudden rise in failed or reviewed orders, promo or gift-code abuse, suspicious creator activity

**Roles:** Risk owner and finance owner; second person for freezes

**Drill frequency:** Semi-annual exercise

## Preconditions
- Risk dashboards and rule dry-run (RSK-006) available; freeze switches exist as flags.

## Steps
> Note: Procedures and controls below are **illustrative** until validated by a drill exercise.

1. Confirm the pattern from risk decisions (rule ids, signals) without opening personal data.
2. Tighten rules or lower the new-account cap through configuration (audited); raise step-up requirements.
3. Freeze what is exposed: gift-card purchases, a promotion, a creator code; at Stage B freeze payout batches (maker-checker) until reviewed.
4. If creator content is the vector, pause all looks with the switch; the storefront hides them without a deploy.
5. Review held orders in the queue; label outcomes to improve rules.
6. Lift freezes one at a time; document cause and learnings.

## Verification
- Freeze flags show in the audit log; held orders cleared; fraud rate back to baseline.

## Rollback
- Each freeze is a flag; unfreezing restores behaviour.

## Record
Write the date (UTC), who, timings, what was different from this text, and the fixes. File the report under [`drill-reports/README.md`](drill-reports/README.md) without embedding logs inline in this runbook.
