# Runbooks

Each runbook has metadata (`Owner`, `Environment`, `Version`, `Last validated`, `Validation state`, `Exercise report`), trigger, roles, preconditions, steps, verification, rollback, and drill frequency. Commands in steps are **illustrative** until the hosting target is chosen and the first drill validates them. After every real use or drill, file a short report under [`drill-reports/README.md`](drill-reports/README.md) — never embed drill logs inside canonical runbook files.

## Canonical runbooks

| Runbook | Trigger | Validation state |
|---|---|---|
| [Deploy and roll back the application](deploy-and-rollback.md) | Every release; any failed release | Unvalidated — illustrative |
| [Promote the replica to primary (planned or emergency)](database-promotion.md) | Primary lost or unrecoverable; planned maintenance; drill | Unvalidated — illustrative |
| [Point-in-time restore of PostgreSQL](pitr-restore.md) | Data corruption, wrong migration, accidental deletion, monthly drill | Unvalidated — illustrative |
| [OpenBao unseal and key recovery](openbao-unseal.md) | OpenBao restarted or sealed; key holder change; quarterly drill | Unvalidated — illustrative |
| [Payment provider outage or degradation](payment-provider-outage.md) | Provider errors, timeouts, webhook delays, wallet or bank outage | Unvalidated — illustrative |
| [Personal data breach: 72-hour notification](breach-72-hours.md) | Suspected or confirmed loss, exposure or unauthorised access of personal data | Unvalidated — illustrative |
| [TLS certificate renewal failure or expiry](certificate-renewal.md) | Expiry alert (30, 14, 7, 3 days), failed automatic renewal, wrong certificate | Unvalidated — illustrative |
| [Fraud spike, payout freeze and pause-all-looks](fraud-spike-and-payout-freeze.md) | Sudden rise in failed or reviewed orders, promo or gift-code abuse, suspicious creator activity | Unvalidated — illustrative |
| [Site power loss or hosting provider outage](power-or-provider-outage.md) | Warehouse or office power cut; hosting provider incident | Unvalidated — illustrative |
| [International link outage and break-glass hotfix](international-link-outage-hotfix.md) | International upstream link outage blocking offshore Git/registries during an urgent production fix | Tabletop validated; live procedure unvalidated — illustrative |

## Drill reports and separation

- [Runbook drill reports](drill-reports/README.md) — Dedicated index for runbook drill exercise reports, kept separate from canonical runbook procedures.
