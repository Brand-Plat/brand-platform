# OpenBao unseal and key recovery

- **Owner:** Security / Key custodian lead
- **Environment:** Onshore OpenBao KMS (staging and production)
- **Version:** 0.1.0
- **Last validated:** Never (Stage 0 baseline)
- **Validation state:** Unvalidated — illustrative
- **Exercise report:** None yet (file under [drill-reports/README.md](drill-reports/README.md))

**Trigger:** OpenBao restarted or sealed; key holder change; quarterly drill

**Roles:** Two of the key-share holders (Shamir shares are split across people and places)

**Drill frequency:** Quarterly drill; after any holder leaves

## Preconditions
- Share holders are reachable; the audit trail of share custody is current.

## Steps
> Note: Procedures and commands below are **illustrative** until the hosting target is chosen and validated by a drill.

1. Confirm the cause of sealing (restart, host move, manual).
2. Each holder submits their share in a separate session; never paste shares into chat or tickets.
3. When the threshold is reached OpenBao unseals; check status and that the application's authentication works.
4. Re-enable any paused workers; check that the application can read secrets and sign data keys (a test encrypt and decrypt of a synthetic value).
5. Record who participated and when. Rotate any share that was exposed.

## Verification
- Application health is green; KeyManager test passes; audit log shows the unseal.

## Rollback
- If a share is lost, use the recovery procedure documented at the time of initialisation; if the threshold cannot be reached, the encrypted data is unrecoverable by design, so keep an offline, tested recovery copy of shares in separate custody.

## Record
Write the date (UTC), who, timings, what was different from this text, and the fixes. File the report under [`drill-reports/README.md`](drill-reports/README.md) without embedding logs inline in this runbook.
