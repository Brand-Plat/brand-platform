# Privacy, retention and erasure

Stage tags: identity vault and pseudonymous ids [0]; retention jobs and erasure workflow [A]; consent tooling depth [C]. Statements about the law (Personal Data Protection Proclamation 1321/2024 and related rules) come from legal summaries; counsel confirms. Open items are marked **TO CONFIRM**.

## Principles
Collect the minimum. Keep personal data in Ethiopia. Separate who a person is from what happened (identity vs transactions). Make deletion possible without breaking financial records.

## Design [0]
1. **Identity vault** (schema `identity_vault`): names, phone, email, addresses, pin coordinates, delivery notes, device identifiers. Each field encrypted with a **per-customer data key** wrapped by OpenBao transit.
2. **Pseudonymous customer id** (`customer_ref`): used in orders, payments, ledger, events, logs. Only the vault maps it to a person.
3. **Fiscal documents** may legally need buyer details. Store what the rules require inside the invoice record (TO CONFIRM which fields for B2C), encrypted with the same customer key where law allows, otherwise retained under the fiscal retention class.
4. **Erasure = key destruction** plus removal of plaintext copies (vault rows, search documents, caches, exports). Transactional and financial records remain, de-identified.
5. **Legal hold** flag on a customer or order blocks erasure and deletion while a dispute, investigation or audit is open.
6. **Consent records** (purpose, version, timestamp, channel) for marketing, analytics cookies, notifications, map loading.

## Retention schedule (periods are proposals; TO CONFIRM with counsel and accountant)
| Data class | Proposed retention | Basis |
|---|---|---|
| Tax invoices, credit notes, fiscal logs | TO CONFIRM (expect multiple years; use the longest applicable) | Tax law |
| Ledger and payment records | At least 10 years | Financial records and AML guidance |
| Order records (de-identified after erasure) | Same as ledger | Accounting |
| Identity vault, active account | While account active, then 12 months after closure unless a hold applies | Service |
| Identity vault after erasure request | Key destroyed within the legal response period | Data-subject right |
| Support cases and notes | 24 months, then de-identify | Service quality |
| Delivery proof (code entry, tracking) | Order retention | Disputes |
| Analytics events (pseudonymous) | Raw 12–24 months, then archive aggregated | Product analytics |
| Logs | 30–90 days; security logs 12 months | Operations |
| OTP and device-binding records | 90 days | Security |
| Creator contracts, licences, photos | Term plus 5 years (TO CONFIRM) | Rights management |
| Marketing consent records | Life of consent plus 3 years | Proof |

## Workflows
- **Access request:** verify identity (OTP plus device), export vault data and linked pseudonymous records in a machine-readable file, log the request and response time.
- **Erasure request:** check legal holds; check fiscal retention; destroy key; purge plaintext copies; record what was retained and why; confirm to the customer.
- **Rectification:** update vault rows; do not alter issued fiscal documents (issue credit and debit notes instead).
- **Breach:** 72-hour notification path to the Communications Authority, with customer notification rules, in [`breach-72-hours.md`](../ops/runbooks/breach-72-hours.md).
- **Registration:** controller and processor registration with the Communications Authority when its directive is published; track in COMPLIANCE_REGISTER.

## Key hierarchy (OpenBao transit)
Root keys held under Shamir shares. Separate keys: customer-data wrapping key; backup encryption key; analytics pseudonymisation key; gift-card code hashing pepper. Rotation procedures documented; per-customer keys are never exported.

## Open legal questions to add to the counsel list
1. Does encrypted data held offshore count as a transfer if keys are onshore? (Design assumes no offshore copies until answered.)
2. Do device tokens sent to push services count as transferred personal data?
3. Are body or face images sensitive data? (Creator photos only; no customer images are collected.)
4. Exact erasure exceptions for tax and financial records, and retention periods.
5. Whether a data-protection officer is required and what must be registered.
