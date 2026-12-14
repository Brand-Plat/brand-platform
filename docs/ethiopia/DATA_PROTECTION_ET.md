# Data protection (Ethiopia)

Source: Personal Data Protection Proclamation No. 1321/2024 as described by legal summaries; counsel confirms (COMPLIANCE_REGISTER C-016 to C-020). The Communications Authority enforces; its registration directive and the list of "critical" personal data were not published when this was written.

| Requirement (as summarised) | Control |
|---|---|
| Controllers and processors register with the Authority before processing; certificates are time-limited | Registration plan and renewal reminders (X-011) |
| Informed, explicit, withdrawable consent; controller bears the burden of proof | Consent records (purpose, version, time, channel) |
| Data minimisation and purpose limitation | Fields justified in DATA_SCHEMA; analytics without personal data |
| Locally collected personal data stored in Ethiopia; critical data processed only locally; transfers allowed on stated grounds (for example proven adequacy, explicit consent); sensitive data transfers need prior approval | Residency rules in SECURITY_COMPLIANCE.md; no offshore personal data; open legal questions C-020 |
| Rights: access, rectification, erasure, objection | Workflows in PRIVACY_AND_RETENTION.md; vault and crypto-shredding |
| Breach notification within 72 hours | Runbook and monitoring |
| Data protection officer and impact assessments where required | Owner to confirm applicability |
| Processors under contract | Data-processing terms with hosting, payment, SMS, delivery and fiscal providers (X items) |
| Penalties include fines and imprisonment | Treat as strict |

Design decisions that follow: personal data in a vault with per-customer keys; pseudonymous ids everywhere else; first-party analytics; content-free push; no foreign SaaS for personal data; Google map loaded only in the customer's browser behind consent; staging and CI with synthetic data only.

Open: whether transient offshore processing, device tokens or encrypted offshore copies count as transfers; whether images of creators are sensitive; DPO requirement; exact retention and erasure exceptions; draft national data-governance law (approved for submission in September 2026; not in force) may add classification and sharing duties; monitor.
