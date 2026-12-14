# Payments in Ethiopia

Evidence is from provider documentation (Chapa, community SDKs for Telebirr and ArifPay), regulator and market reports (2024–2026), and law-firm summaries. Fees, settlement and many limits are unpublished and need written quotes (X-003).

## Methods and providers
| Method | Route | Notes |
|---|---|---|
| Telebirr, CBE Birr, M-Pesa, bank wallets | Through an aggregator at launch | Wallet confirmation is asynchronous (USSD push or redirect); can lag |
| Telebirr direct | Remote (API) merchant account with Ethio Telecom after approval | A facilitation fee applies to remote payments; rate unpublished; candidate second provider |
| Bank transfer | Unique reference per order; manual matching at launch | Never accept screenshots |
| Cards | Later, through an acquirer or aggregator | International card acceptance started its first phase in 2026 |
| Deferred payment, cash on delivery | Not offered | |

## Provider capabilities (verify in sandbox)
| Provider | Refund API | Signed webhooks | Payout | Notes |
|---|---|---|---|---|
| Chapa | Yes (by transaction reference; draws on balance; its fees are not returned) | Yes | Yes (bank and wallet; bulk batches up to 100 paced; OTP or signed server approval) | Licensed as a gateway; fees and settlement conflict across sources |
| Telebirr (direct) | Yes in community SDKs (unique refund request number) | Notify URL | n/a | Official terms unread |
| ArifPay | None found | **Unsigned** | B2C and wallet-to-bank in SDKs | Use lookup to verify; refunds manual |

## Limits that shape checkout (reported)
Level 2 wallet: ETB 300,000 per day total; merchant QR payments ETB 250,000 per day; second factor above ETB 5,000 per transaction; Level 1 wallet ETB 20,000 per day turnover. Checkout must explain a limit and offer bank transfer or split payment. Provider-specific caps (for example a per-payment cap at the aggregator) are read from provider capabilities.

## Flows
1. Customer chooses a method; intent created; provider initiated with order reference and our notify URL.
2. Wallet prompt or redirect; customer confirms with PIN.
3. Webhook (signed or not) arrives; we verify by lookup then by the provider's verify call; amount and currency must match.
4. Order approved; ledger posted; SMS sent.
5. Timeout: intent becomes UNKNOWN, re-verified on a schedule (1, 2, 5, 10, 30 minutes, then hourly); stock held up to `PAYMENT_UNKNOWN_HOLD_MAX_MINUTES`.
6. Late success after expiry: re-reserve or automatic refund.

## Refunds
Original method only. Chapa: API with status check; balance must cover it (refund reserve monitoring). Direct Telebirr: SDK-reported refund; confirm in sandbox. ArifPay and bank transfer: MANUAL_REQUIRED with deadline alerts; approvals through maker-checker. Statutory timing: 7 days if goods unavailable; up to 30 days after a 7-day no-reason cancellation.

## Reconciliation and settlement
Daily matching of orders, intents, provider transactions and settlements; settlement timing unconfirmed (T+1 to T+2 reported); fees posted to `6010`; refund reserve balance tracked; exceptions have owners and SLAs.

## Fraud signals specific to this market
Fake or edited receipts (never trusted); reused references; amount mismatches; SIM swap and recycled numbers; wallet account holder name mismatch with delivery contact (provider data permitting); bursts of small orders; new-account high-value orders; gift-card laundering patterns [B].

## Provider onboarding checklist (X-003)
Business licence, TIN and bank account; merchant agreement; sandbox credentials; webhook URLs and secrets; fee and settlement schedule in writing; refund and dispute terms; limits; uptime and support SLAs; data-processing terms (personal data stays in Ethiopia where possible; confirm provider hosting).
