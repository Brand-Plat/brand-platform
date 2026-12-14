# Ledger (Ethiopia specifics)

Mechanics are in ../architecture/PAYMENTS_AND_LEDGER.md. This file captures country-specific rules.

## Calendar and periods
- Ledger periods are rows with explicit UTC start and end instants and a `fiscal_label`; labels use Ethiopian months (30 days each, plus Pagume of 5 or 6 days) so the accountant can close by Ethiopian month.
- Ethiopia's fiscal year is reported to start in Hamle (early July) rather than on 1 January (TO CONFIRM exact dates with the accountant); the periods table must support a year that does not align with the Gregorian year.
- Closing: accountant reviews, status OPEN → CLOSED → LOCKED; posting into a locked period is rejected; corrections post into the current open period with a reference.
- Time: instants in UTC; period assignment uses the East Africa Time local date.

## Chart of accounts
Defined in the architecture file (codes 1010 … 6040). The accountant may rename or add accounts; codes in use by posting rules do not change. A mapping table exports our codes to the accountant's chart.

## Currency
Single currency ETB. Foreign amounts exist only on purchase cost records (rate snapshot); no foreign-currency ledger lines.

## Retention classes (periods TO CONFIRM)
Fiscal documents; ledger and payment records (at least 10 years proposed from AML guidance); order records; privacy-sensitive data (separate rules in PRIVACY_AND_RETENTION.md). Ledger data holds no direct personal identifiers (pseudonymous customer ids only), so erasure requests do not touch it.

## Exports
CSV and JSON journals by period with account mapping; trial balance; subledger reports (customer prepayments, refunds payable, inventory valuation, VAT output and input, gift cards [B], creators payable [B]); reconciliation report. Exports are generated into the private bucket and logged.

## Special treatments to confirm
Revenue recognition at delivery; discount presentation; import VAT recoverability; landed-cost capitalisation; write-down policy for aged stock; VAT timing for gift cards; withholding payable [B]; stored-value breakage [B].

## Tests
Period boundary tests using Ethiopian month ends; lock enforcement; export totals equal ledger totals; trial balance equals zero; mapping completeness.
