# Payments and ledger

## Provider interface [0]
```ts
interface PaymentProvider {
  readonly capabilities: {
    supportsRefund: boolean; refundMode: 'AUTOMATIC'|'DELAYED'|'MANUAL';
    webhookSigned: boolean; supportsLookup: boolean; supportsPayout: boolean;
    asyncConfirmation: boolean; maxAmountMinor?: number;
  };
  initiate(req: InitiateRequest): Promise<InitiateResult>;     // returns providerRef and the customer action (redirect or USSD push)
  verify(providerRef: string): Promise<VerifyResult>;          // definitive status, amount, currency
  refund(req: RefundRequest): Promise<RefundResult>;
  parseWebhook(headers: Headers, body: Buffer): ParsedWebhook; // signature check where supported
  payout?(req: PayoutRequest): Promise<PayoutResult>;          // [B]
}
```
Adapters: Chapa [0 sandbox, A live]; second provider [B] (must sign webhooks and have a refund path; direct Telebirr is the candidate once the merchant account exists); bank-transfer provider [A] (manual matching, `refundMode MANUAL`). ArifPay is secondary: reported without a refund API and with unsigned webhooks, so refunds are MANUAL and lookup is mandatory.

## Lifecycle [0]
See STATE_MACHINES.md §4 and CONSISTENCY_AND_SAGAS.md §2. Rules: verify twice; amount and currency must match; one provider reference per intent; customer-supplied screenshots are never proof; wallet limits and second-factor thresholds produce `PAYMENT_WALLET_LIMIT_EXCEEDED` with bank-transfer or split options (split tender depth [B]); `UNKNOWN` holds stock with a cap.

## Reconciliation [A basic, B engine]
Daily: orders ↔ payment intents; intents ↔ provider transactions (reference and amount); provider settlements ↔ bank statement lines (settlement lag unknown; budget T+1 to T+2); ledger control totals; unmatched items become exceptions with owner and SLA (unmatched payment after 48 hours alert). Provider fee records post to `6010 PAYMENT_FEES`.

## Ledger [0]
Double entry, integer santim, append-only, idempotent posting by (`eventType`, `sourceRef`), balanced per entry (constraint trigger), periods that can be closed and locked, every line carries `type` and `subtype`. The ledger is an operational subledger and exports journals (CSV, JSON) to the accountant's software; it does not replace accounting software.

### Chart of accounts (codes are stable; names may change)
| Code | Name | Type | Normal |
|---|---|---|---|
| 1010 | BANK | Asset | Debit |
| 1020 | PSP_CLEARING | Asset | Debit |
| 1100 | INVENTORY | Asset | Debit |
| 1110 | INVENTORY_IN_TRANSIT | Asset | Debit |
| 1200 | VAT_INPUT_RECOVERABLE | Asset | Debit |
| 1300 | DISPUTES_RECEIVABLE [B] | Asset | Debit |
| 2010 | CUSTOMER_PREPAYMENTS | Liability | Credit |
| 2020 | REFUNDS_PAYABLE | Liability | Credit |
| 2030 | PURCHASES_CLEARING | Liability | Credit |
| 2100 | VAT_OUTPUT | Liability | Credit |
| 2200 | GIFT_CARD_LIABILITY [B] | Liability | Credit |
| 2210 | STORE_CREDIT_LIABILITY [B] | Liability | Credit |
| 2300 | CREATOR_PAYABLE [B] | Liability | Credit |
| 2400 | WITHHOLDING_PAYABLE [B] | Liability | Credit |
| 4010 | REVENUE_MERCHANDISE | Revenue | Credit |
| 4020 | REVENUE_DELIVERY | Revenue | Credit |
| 4900 | DISCOUNTS | Contra revenue | Debit |
| 4910 | RETURNS | Contra revenue | Debit |
| 5010 | COGS | Expense | Debit |
| 5020 | INVENTORY_WRITEDOWN | Expense | Debit |
| 5030 | SHRINKAGE | Expense | Debit |
| 5040 | LANDED_COST_VARIANCE | Expense | Debit |
| 6010 | PAYMENT_FEES | Expense | Debit |
| 6020 | DELIVERY_COST | Expense | Debit |
| 6030 | CREATOR_COMMISSION_EXPENSE [B] | Expense | Debit |
| 6040 | CREATOR_FIXED_FEE_EXPENSE [B] | Expense | Debit |

### Posting rules (G = gross paid, N = net, V = VAT; amounts from price snapshots)
| Event | Debit | Credit |
|---|---|---|
| `payment.captured` | 1020 G | 2010 G |
| Provider fee F | 6010 F | 1020 F |
| Settlement received S | 1010 S | 1020 S |
| Line delivered (revenue recognition at delivery) | 2010 G; 4900 ND (net discount) | 4010 NL (net list); 2100 V |
| Delivery fee delivered | 2010 gross | 4020 net; 2100 VAT |
| COGS at delivery | 5010 cost | 1100 cost |
| Cancel after payment, before delivery | 2010 G | 2020 G |
| Return refund approved | 4910 NR; 2100 VR | 2020 R |
| Refund succeeded | 2020 | 1020 |
| Returned item restocked (grade A/B/C) | 1100 cost | 5010 cost |
| Returned item written off (grade D) | 5020 cost | 5010 cost |
| Purchase received (landed cost finalised, recoverable VAT split) | 1100 cost excl recoverable VAT; 1200 recoverable VAT | 2030 total |
| Landed-cost variance after clearance | 5040 or 2030 | 2030 or 5040 |
| Stock write-off, shrinkage | 5020 / 5030 | 1100 |
| Gift card sold [B] | 1020 | 2200 |
| Gift card redeemed [B] | 2200 | 2010 |
| Commission accrued [B] | 6030 | 2300 |
Revenue recognition at delivery and the cost method (weighted average landed cost) are design choices to confirm with the accountant; both are configuration (`LEDGER_REVENUE_TRIGGER`, `LEDGER_COST_METHOD`). Rounding follows ../ethiopia/MONEY_AND_ROUNDING.md.

### Invariants and jobs [0]
Entries balance; postings idempotent; periods immutable once locked; nightly job recomputes balances from lines and compares with control totals; stock valuation equals account 1100; stored-value balances equal 2200 and 2210 [B]; customer prepayments equal captured minus recognised minus refunded.

## Stored value [B]
Closed loop, single merchant, no cash-out, no purchase of gift cards with stored value, hashed codes, per-customer and daily purchase limits, redemption lockouts, `stored_value_entries` append-only; policy table holds expiry, amounts and VAT timing (legal items unresolved, see COMPLIANCE_REGISTER C-021).

## Creator payouts [B]
Payable accrues on delivery, held for the hold period, becomes payable, paid in batches through the aggregator's transfer feature (batches of up to 100, paced, approvals required, name verification before the first payout). Withholding tax and creator invoices are configuration hooks, off until tax advice.

## Tests
Property tests for balance, idempotency and refund bounds; known-answer vectors for VAT and proration; settlement matching fixtures; replay tests; invariant jobs against seeded scenarios.
