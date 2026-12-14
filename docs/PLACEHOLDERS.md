# Placeholders (one-way doors, settle before store accounts and public launch)

| Placeholder | Where used | Why it is a one-way door | Owner | Status |
|---|---|---|---|---|
| `<BRAND>` | Docs, UI copy, SMS sender, receipts, invoices | Trademark, legal entity name, store listings | Founder | OPEN |
| `<DOMAIN>` | URLs, cookies, CORS, deep links, email DNS | Cookies, universal links and app-site association are domain-bound | Founder | OPEN |
| Android package name `com.<brand>.shop` | Play Console, app signing | Cannot change after first publish | Founder | OPEN |
| iOS bundle ID `com.<brand>.shop` | App Store Connect, push | Cannot change after first publish | Founder | OPEN |
| Deep-link domain | Mobile app links | Tied to domain and association files | Founder | OPEN |
| Legal entity name, TIN, registered address | Invoices, terms, privacy notice | Printed on every fiscal document | Founder + accountant | OPEN |
| Support phone and email | Policies, SMS templates | Customer-facing | Founder | OPEN |
| `<LEGAL_ENTITY>`, `<ADDRESS>`, `<TIN>`, `<SUPPORT_PHONE>`, `<SUPPORT_EMAIL>`, `<DATE>` | The three policy pages (docs/product/POLICY_PAGES.md) and the email templates | Legal identity and the policy effective date are shown to every customer and stored with each order | Founder + accountant | OPEN |
| `[TO CONFIRM: ...]` markers | Policy page drafts | Each marks a legal fact counsel must settle before the page goes live | Counsel | OPEN |
| `<PREVIEW_DOMAIN>` | Per-pull-request previews (docs/architecture/ENVIRONMENTS.md) | Must be a different registrable domain from `<DOMAIN>` so cookies and HSTS cannot cross; hard to move once links are shared | Founder | OPEN |
| `<BOT_IDENTITY>` | The machine identity agent pull requests are opened from (docs/process/ENGINEERING_WORKFLOW.md section 4); the founder's handle is already in `.github/CODEOWNERS` | The ruleset's code-owner review needs an author other than the founder | Founder | RESOLVED 2026-12-14: the GitHub account `MakeMoneyOnly` (write access, not a code owner) |
| `<MAPS_ORIGINS>`, `<MEDIA_ORIGIN>` | Content security policy (docs/security/SECURITY_TESTING.md section 5) | Decided by S-004 and MEDIA.md; a wrong value breaks the address-pin screen or images | Founder | OPEN |
| SMS sender ID | SMS gateway registration | Registration lead time | Founder | OPEN |

## Rules
- Docs and code use the placeholder literally. Never invent a brand name, domain or identifier.
- CI check (task T0-016): release builds fail if `<BRAND>`, `<DOMAIN>`, `com.<brand>`, any other placeholder in this table or the text `[TO CONFIRM` appear in artifacts or in published page content. Development and staging builds are exempt.
- When a value is chosen, replace it in one commit and record it in an ADR.
