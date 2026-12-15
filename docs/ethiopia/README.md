# Ethiopia pack

This index is **navigation-only** and does not define country, tax, legal, or compliance rules. Authority and classification rules live in [`docs/process/authority.md`](../process/authority.md).

Everything country-specific, so no agent builds a Western default. English-only interface, but Ethiopic script must be accepted in free-text inputs. All the domain documents below exist and are canonical; items marked **TO CONFIRM** inside those documents remain partial pending confirmation from an accountant, counsel, or the relevant authority.

| Artifact | Classification | Content and confirmation status |
|---|---|---|
| [COMPLIANCE_REGISTER.md](COMPLIANCE_REGISTER.md) | Current — canonical | Every obligation, source, feature, status, owner |
| [GOVERNMENT_INTEGRATIONS.md](GOVERNMENT_INTEGRATIONS.md) | Current — canonical | Which authorities we integrate with and how |
| [MONEY_AND_ROUNDING.md](MONEY_AND_ROUNDING.md) | Current — canonical | Birr and santim, rounding, VAT-inclusive decomposition, known-answer vectors (rounding rule **TO CONFIRM** with accountant) |
| [TAX_VAT.md](TAX_VAT.md) | Current — canonical | 15% VAT, thresholds, exempt supplies, withholding questions (**TO CONFIRM** items noted) |
| [E_INVOICING.md](E_INVOICING.md) | Current — canonical | Directive details, fields, flows, offline rules |
| [LEDGER_ET.md](LEDGER_ET.md) | Current — canonical | Chart of accounts, fiscal periods on the Ethiopian calendar, retention classes |
| [PAYMENTS_ET.md](PAYMENTS_ET.md) | Current — canonical | Wallet limits, provider behaviours, refund modes, reconciliation |
| [ADDRESSING_ET.md](ADDRESSING_ET.md) | Current — canonical | Sub-city, woreda or kebele, landmark text, pin, phone, zones |
| [CALENDAR_CLOCK_ET.md](CALENDAR_CLOCK_ET.md) | Current — canonical | UTC storage, EAT, Ethiopian calendar display, traditional clock trap, holidays |
| [DATA_PROTECTION_ET.md](DATA_PROTECTION_ET.md) | Current — canonical | Registration, localisation, transfers, breach notice, rights |
| [CONSUMER_PROTECTION_ET.md](CONSUMER_PROTECTION_ET.md) | Current — canonical | Each article of the e-transactions proclamation mapped to a feature |
| [LOCAL_CONTENT.md](LOCAL_CONTENT.md) | Current — canonical | Origin tags and reporting |
| [IMPORT_LANDED_COST.md](IMPORT_LANDED_COST.md) | Current — canonical | Duty, VAT, surtax stack and cost allocation |

## Fixed facts (verify before relying on them for legal decisions)
- Currency ETB; 100 santim = 1 birr. Time zone East Africa Time UTC+3, no daylight saving. Ethiopian calendar has 13 months.
- Mobile numbers: +251 followed by 9 or 7 and eight digits (Ethio Telecom 09, Safaricom 07).
- Wallet limits (reported): Level 2 wallet ETB 300,000 per day total and ETB 250,000 per day for merchant QR payments; second factor above ETB 5,000 per transaction.
- Electronic Transactions Proclamation No. 1205/2020: disclosure before ordering, review and correct before confirming, 7-day no-reason cancellation for suitable goods with refund within 30 days less direct return cost, 14-day withdrawal if disclosure missing, execution within 30 days, refund within 7 days if goods unavailable, local products at least 50% of an operator's offer (definition and measure undefined).
- Personal Data Protection Proclamation No. 1321/2024: registration with the Communications Authority, local storage of locally collected personal data, conditional transfers, 72-hour breach notification.
- Directive 1142/2026 on electronic invoicing (Ministry of Revenues).
