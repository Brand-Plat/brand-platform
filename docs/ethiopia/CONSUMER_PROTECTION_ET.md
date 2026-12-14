# Consumer protection (Electronic Transactions Proclamation No. 1205/2020)

Article numbers are from the gazetted text read during research; counsel confirms interpretation. Each obligation maps to features and tests.

| Article | Obligation | Feature | Stage | Test |
|---|---|---|---|---|
| 28(1) | Disclose business identity, address, total price including taxes and fees, delivery time, return and refund policy, payment methods, privacy and security policy before the order | Product and checkout pages show seller details and policies; price shown VAT-inclusive with delivery and fees | A | Snapshot tests of required elements; publishing blocked if a required policy is missing |
| 28(2) | Customer can review, correct and withdraw before confirming | Order review step before payment | 0 | E2E: review, edit, back out |
| 28(3)–(4) | If requirements not met, 14-day cancellation and refund less direct return cost | Listing completeness gate; policy engine marks orders from incomplete listings | A | Rule tests |
| 28(5)–(6) | Secure payment system; supplier liable for insecure system | Verified providers; no card data; security controls | 0 | Security gates |
| 29 | 7-day no-reason cancellation for suitable goods; refund within 30 days less direct return cost | Return policy rules with a statutory floor; refund SLA monitor | A | Policy tests; SLA alerts |
| 30 | Unsolicited messages: opt-out and disclosure of source | Consent records, unsubscribe in every marketing message | A | Message template tests |
| 31 | Execute orders within 30 days (or agreed period); customer may cancel on notice if late; refund within 7 days if goods unavailable | Order SLA monitor; auto-cancel and refund on stock exception | 0 | Time-travel tests |
| 32–33 | Foreign law and contract terms cannot waive consumer rights | Terms reviewed by counsel; no waiver clauses | A | Legal review |
| 34 | Complaints to the Ministry | Complaint handling: support cases with a complaint type, records, response times | A | Process tests |
| 41(4) | Local products at least 50% of the offer (definition and measure undefined) | Origin tags and reports (LOCAL_CONTENT.md) | 0/A | Report tests |
| 41–42 | Platform-operator duties (seller verification, dispute mechanism, arbitration) | Likely not applicable to a first-party seller | — | Counsel |

Policy defaults are business choices above these floors (return window options in BUSINESS_RULES.md).
