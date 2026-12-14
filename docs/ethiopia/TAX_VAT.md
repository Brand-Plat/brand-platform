# Tax and VAT

Sources are summaries of tax laws and advisers' notes; the accountant confirms before launch. Status of each item is marked.

| Topic | Fact or assumption | Status |
|---|---|---|
| Standard VAT rate | 15% (VAT Proclamation 1341/2024 and regulation) | Reported by several advisers |
| Registration | Compulsory above ETB 2 million taxable turnover in 12 months; voluntary registration above ETB 1 million | Reported; TO CONFIRM |
| Prices to consumers | Must show the total price including taxes and fees (Proclamation 1205/2020 Art. 28) | Law |
| Apparel, shoes, bags, accessories | Assumed standard-rated | TO CONFIRM exemptions or special rates |
| Delivery fee | Assumed to follow the VAT treatment of the order | TO CONFIRM |
| Gift cards | Sale versus redemption VAT timing unknown | TO CONFIRM |
| Input VAT on imports | 15% on CIF + duty + excise; recoverable if registered and documents valid | TO CONFIRM recoverability |
| Withholding tax | Reported: 3% on domestic purchases of goods above ETB 20,000 and services above ETB 10,000 per transaction or contract; 30% without a TIN; applies to designated withholding agents | Whether we are an agent: TO CONFIRM |
| VAT withholding | Regime reduced from 100% to 50% of VAT for withholding agents (reported) | TO CONFIRM applicability |
| Small taxpayers | Category B gross-sales tax (2% to 9%) for small taxpayers; turnover tax repealed | Not applicable if we exceed thresholds; confirm |
| Cash limit | Payments above ETB 50,000 must be electronic or by cheque (reported) | Consistent with prepaid-only |

## Platform requirements
- VAT classes are data (`pricing.vat_rates`), assigned per category (`catalogue.categories.vat_class`), with validity dates; a rate change never edits history.
- VAT status of the company (registered or not) is configuration; if not registered, invoices carry no VAT lines.
- VAT computed only by `packages/domain-et` (MONEY_AND_ROUNDING.md).
- Input VAT on purchases tracked per cost line with a `recoverable` flag; recoverable amounts post to account 1200 (PAYMENT and LEDGER docs).
- Withholding is a configurable hook on supplier and creator payments (default off) that records tax ID, rate, threshold and a 30% no-TIN fallback; never applied until the accountant approves.
- Every tax-relevant document keeps the rate and legal basis used at the time.

## Open items
Exemptions and special rates for our categories; VAT-registration timeline; recoverability of import VAT; withholding-agent status; invoice timing for gift cards; period filing calendar (Ethiopian months) and who files.
