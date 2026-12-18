# Business rules

Rules have stable IDs, a stage tag, one owning module and the configuration keys they use ([CONFIG_CATALOGUE.md](CONFIG_CATALOGUE.md)). Other modules may cite a rule; only the owner's SPEC.md defines its requirement. A threshold is defined once, by its config key, and specs refer to the key rather than repeating the number. A rule that changes stage is split into two IDs.

**Status:** `PROPOSED` (a working default; tests may use it, launch needs a decision), `TO CONFIRM` (waits for counsel, the accountant or a provider), `DECIDED (founder, YYYY-MM-DD)`, or `LEGAL-FIXED (source)` (set by law; the source is cited). Only the founder moves a rule to `DECIDED`. `python3 -I tools/check_docs.py` checks the columns, owners, keys and status words.

## Contents

- [Pricing and promotions](#pricing-and-promotions)
- [Cart and checkout](#cart-and-checkout)
- [Stock and catalogue](#stock-and-catalogue)
- [Orders](#orders)
- [Payments and refunds](#payments-and-refunds)
- [Returns](#returns)
- [Delivery](#delivery)
- [Fiscal](#fiscal)
- [Creators and attribution](#creators-and-attribution)
- [Stored value \[B\]](#stored-value-b)
- [Purchasing and quality](#purchasing-and-quality)
- [Privacy and security](#privacy-and-security)

## Pricing and promotions
| ID | Rule | Stage | Owner | Config | Status |
|---|---|---|---|---|---|
| BR-PRC-001 | Customer prices are VAT-inclusive and set in whole birr | 0 | pricing | PRICE_MUST_BE_WHOLE_BIRR | PROPOSED |
| BR-PRC-002 | Price validity periods per colour and market never overlap; the price at order time is snapshotted on the line | 0 | pricing | — | PROPOSED |
| BR-PRC-003 | A compare-at price must exceed the price and must have been the live price for a minimum period before it can be shown as the "was" price (policy proposal; no local rule found) | A | pricing | PRICE_COMPARE_AT_MIN_DAYS | PROPOSED |
| BR-PRC-004 | A price or promotion that sets a selling price below landed cost plus the margin floor (`MARGIN_FLOOR_BPS`) needs approval. Whether the floor applies to the price net of VAT or including VAT is TO CONFIRM with the accountant | A | pricing | MARGIN_FLOOR_BPS | TO CONFIRM |
| BR-PRC-005 | At most one creator code per order; codes do not stack with other codes; one automatic price promotion may combine with one code | A | promotions | PROMO_MAX_STACK | PROPOSED |
| BR-PRC-006 | Order-level discounts are allocated to lines by largest remainder pro rata to list gross | 0 | pricing | — | PROPOSED |
| BR-PRC-007 | Gift-card purchases are excluded from promotions and from creator commission | B | stored-value | — | PROPOSED |

## Cart and checkout
| ID | Rule | Stage | Owner | Config | Status |
|---|---|---|---|---|---|
| BR-CHK-001 | Quantity per size per cart is 1 to the configured maximum (allowed config range 1..20; hard DDL safety ceiling 20 per ADR-0037) | 0 | checkout | CART_MAX_QTY_PER_LINE | PROPOSED |
| BR-CHK-002 | Price, promotion and stock are re-validated on every cart change and at checkout; a changed total requires confirmation (`CART_PRICE_CHANGED`) | 0 | checkout | — | PROPOSED |
| BR-CHK-003 | Stock is reserved for a short time at checkout and converted only on verified payment | 0 | checkout | CHECKOUT_RESERVATION_TTL_MINUTES | PROPOSED |
| BR-CHK-004 | An order-review step precedes payment (customer can correct or withdraw) | 0 | checkout | — | PROPOSED |
| BR-CHK-005 | Checkout shows seller identity, total price including taxes and fees, delivery time and return policy | A | checkout | — | PROPOSED |
| BR-CHK-006 | When a basket exceeds a wallet limit the customer sees the limit and is offered another wallet, and split payment from Stage B (CHK-011) | A | checkout | — | PROPOSED |
| BR-CHK-007 | New accounts are capped on order value until their first delivered order | A | checkout | CHECKOUT_NEW_ACCOUNT_MAX_MINOR | PROPOSED |
| BR-CHK-008 | An order has at most one open payment intent | 0 | checkout | — | PROPOSED |
| BR-CHK-009 | No cash on delivery option exists anywhere | ALL | checkout | — | PROPOSED |

## Stock and catalogue
| ID | Rule | Stage | Owner | Config | Status |
|---|---|---|---|---|---|
| BR-STK-001 | Stock never goes negative; reservation uses a conditional update | 0 | inventory | — | PROPOSED |
| BR-STK-002 | Only accepted stock is sellable; B-grade stock appears only in the sale section with a condition note | A | inventory | — | PROPOSED |
| BR-STK-003 | Activation gate: accepted batch, approved real photos including required shots, verified measurements, known origin, catalogue review | A | catalogue | IMAGE_REQUIRED_SHOTS | PROPOSED |
| BR-STK-004 | A size with zero availability is hidden or shown sold out; a colour with no available size is hidden from lists | A | catalogue | — | PROPOSED |
| BR-STK-005 | Safety stock per size reduces availability | A | inventory | SAFETY_STOCK_PER_SIZE | PROPOSED |
| BR-STK-006 | Adjustments above the threshold and all write-offs need approval | A | inventory | STOCK_ADJUST_APPROVAL_QTY | PROPOSED |
| BR-STK-007 | Creator samples stay LOANED until returned or written off | A | inventory | SAMPLE_LOAN_DUE_DAYS | PROPOSED |
| BR-STK-008 | Measurements published to customers are those verified at receiving, in cm, with the measurement basis | A | catalogue | — | PROPOSED |
| BR-LOC-001 | A colour cannot be activated with unknown origin | A | catalogue | LOCAL_CONTENT_GUARD_MODE | PROPOSED |

## Orders
| ID | Rule | Stage | Owner | Config | Status |
|---|---|---|---|---|---|
| BR-ORD-001 | Order status is derived from its lines | 0 | orders | — | PROPOSED |
| BR-ORD-002 | No order is approved without verified payment | 0 | orders | — | PROPOSED |
| BR-ORD-003 | Customers may cancel until picking starts; after that an intercept is attempted | 0 | orders | — | PROPOSED |
| BR-ORD-004 | Orders are dispatched the same working day if approved before the cut-off, otherwise the next working day | A | orders | ORDER_CUTOFF_LOCAL_TIME | PROPOSED |
| BR-ORD-005 | An order that cannot be fulfilled within 30 days is cancelled and refunded; unavailable goods are refunded within 7 days | 0 | orders | ORDER_MAX_FULFILMENT_DAYS, UNAVAILABLE_REFUND_DAYS | PROPOSED |
| BR-ORD-006 | Delivery promises and SLA clocks skip configured holidays | A | orders | — | PROPOSED |

## Payments and refunds
| ID | Rule | Stage | Owner | Config | Status |
|---|---|---|---|---|---|
| BR-PAY-001 | Every payment is verified twice; amount and currency must equal the intent | 0 | payments | — | PROPOSED |
| BR-PAY-002 | A provider reference belongs to at most one intent | 0 | payments | — | PROPOSED |
| BR-PAY-003 | Customer-supplied screenshots or receipts are never proof | 0 | payments | — | PROPOSED |
| BR-PAY-004 | An UNKNOWN payment holds stock only up to the cap | 0 | payments | PAYMENT_UNKNOWN_HOLD_MAX_MINUTES | PROPOSED |
| BR-PAY-007 | A payment's deadline is its order's reservation expiry minus a margin, which is less than the reservation TTL and more than the timeout job's interval plus its verify time; only at the deadline can an unanswered payment become UNKNOWN | 0 | payments | PAYMENT_VERIFY_MARGIN_MINUTES | PROPOSED |
| BR-PAY-005 | Late success after expiry re-reserves or refunds automatically | 0 | payments | — | PROPOSED |
| BR-PAY-006 | A second provider with signed webhooks and a refund path is live before scale | B | payments | — | PROPOSED |
| BR-RFD-001 | Refunds go to the original payment method | 0 | payments | — | PROPOSED |
| BR-RFD-002 | Refunds never exceed captured amounts; partial refunds prorate per MONEY_AND_ROUNDING.md | 0 | payments | — | PROPOSED |
| BR-RFD-003 | Manual refunds and refunds above the threshold need approval | 0 | payments | REFUND_APPROVAL_THRESHOLD_MINOR | PROPOSED |
| BR-RFD-004 | Refund timing is risk-based: trusted customers on receipt, others after inspection. Which customers count as trusted is TO CONFIRM (a risk rule, decided before TA risk work) | A | payments | REFUND_TRIGGER_MODE | TO CONFIRM |
| BR-RFD-005 | Statutory refund timing is monitored (7 days unavailable goods; 30 days after a no-reason cancellation) | A | payments | — | PROPOSED |
| BR-RFD-006 | Store credit instead of a refund only if the customer chooses it | B | payments | — | PROPOSED |

## Returns
| ID | Rule | Stage | Owner | Config | Status |
|---|---|---|---|---|---|
| BR-RET-001 | Return window is configurable by category; pilot default 14 days | A | returns | RETURN_WINDOW_DAYS | PROPOSED |
| BR-RET-002 | The policy never goes below the statutory 7-day no-reason cancellation for suitable goods | A | returns | — | PROPOSED |
| BR-RET-003 | Defective, wrong or not-as-described items: free return and full refund | A | returns | — | PROPOSED |
| BR-RET-004 | Size problems are exchanged first, refunded second | A | returns | — | PROPOSED |
| BR-RET-005 | Eligibility: unworn, tags attached, original packaging; hygiene exclusions TO CONFIRM | A | returns | RETURN_EXCLUDED_CATEGORIES | TO CONFIRM |
| BR-RET-006 | Inspection grades A (as new), B (minor imperfection), C (needs cleaning), D (damaged) drive stock disposition | A | returns | — | PROPOSED |
| BR-RET-007 | Return reasons: unknown, dislike, too big, too small, value for money, delivery too late, not as imagined, wrong article, defective, plus "does not match photos" and "size chart wrong" | A | returns | — | PROPOSED |
| BR-RET-008 | Who pays return shipping is configurable: `STATUTORY_MINIMUM` (only what the law requires), `CUSTOMER_PAYS_CHANGE_OF_MIND_FREE_EXCHANGE` (exchanges are free within 14 days; the customer pays return shipping for a change of mind), or `FREE_RETURNS_30_DAYS` (all returns free for 30 days) | A | returns | RETURN_SHIPPING_POLICY | PROPOSED |

## Delivery
| ID | Rule | Stage | Owner | Config | Status |
|---|---|---|---|---|---|
| BR-DEL-001 | Delivery needs a reachable phone and a landmark | 0 | delivery | — | PROPOSED |
| BR-DEL-006 | Delivery also needs a map pin | A | delivery | — | PROPOSED |
| BR-DEL-002 | Delivery is confirmed by the one-time code; a staff override needs a reason and approval | 0 | delivery | DELIVERY_CODE_TTL_HOURS | PROPOSED |
| BR-DEL-003 | Zone fees are shown before payment; a free-delivery threshold is optional | A | delivery | DELIVERY_FREE_THRESHOLD_MINOR | PROPOSED |
| BR-DEL-004 | After the maximum failed attempts the parcel returns to the warehouse and the customer chooses redelivery or refund | A | delivery | DELIVERY_MAX_ATTEMPTS | PROPOSED |
| BR-DEL-005 | Windows are explicit start and end times; the traditional clock is never used | A | delivery | — | PROPOSED |

## Fiscal
| ID | Rule | Stage | Owner | Config | Status |
|---|---|---|---|---|---|
| BR-FIS-001 | One invoice per order (or shipment) and a credit note for every refund | 0 | invoicing | — | PROPOSED |
| BR-FIS-002 | Document totals equal the sum of lines and the amount paid; mismatch blocks issuing | 0 | invoicing | — | PROPOSED |
| BR-FIS-003 | Issue trigger and whether dispatch waits for registration are configuration | A | invoicing | FISCAL_ISSUE_TRIGGER, FISCAL_REQUIRE_REGISTRATION_BEFORE_DISPATCH | PROPOSED |
| BR-FIS-004 | Fiscal documents are immutable; corrections are new documents | 0 | invoicing | — | PROPOSED |
| BR-FIS-005 | Our numbering is gap-free per document type | 0 | invoicing | — | PROPOSED |

## Creators and attribution
| ID | Rule | Stage | Owner | Config | Status |
|---|---|---|---|---|---|
| BR-CRE-001 | A look needs at least one purchasable exact item, a valid content licence and creator approval | A | creators | LOOK_MIN_ITEMS | PROPOSED |
| BR-CRE-002 | A look with no available item is hidden automatically | A | creators | — | PROPOSED |
| BR-CRE-003 | Creators and people pictured are adults | A | creators | — | PROPOSED |
| BR-CRE-004 | Every look carries a disclosure label | A | creators | — | PROPOSED |
| BR-CRE-005 | Attribution: creator code beats the last touch within the window, which beats on-site look adds | A | attribution | ATTRIBUTION_WINDOW_DAYS | PROPOSED |
| BR-CRE-006 | Commission accrues on delivery, holds for the hold period, reverses on return; self-purchases earn nothing | B | attribution | COMMISSION_HOLD_DAYS | PROPOSED |
| BR-CRE-007 | Commission scope is look items only unless a contract says otherwise | B | attribution | — | PROPOSED |

## Stored value [B]
| ID | Rule | Stage | Owner | Config | Status |
|---|---|---|---|---|---|
| BR-SV-001 | Closed loop, single merchant, no cash-out | B | stored-value | GIFT_CARD_ALLOW_CASH_OUT | PROPOSED |
| BR-SV-002 | Gift cards cannot be bought with stored value | B | stored-value | — | PROPOSED |
| BR-SV-003 | Codes are stored hashed and shown once; lockout after repeated failures | B | stored-value | GIFT_CARD_CODE_MAX_FAILURES | PROPOSED |
| BR-SV-004 | Purchase limits per customer per day and month; review above a threshold | B | stored-value | GIFT_CARD_DAILY_PURCHASE_LIMIT_MINOR, GIFT_CARD_MONTHLY_PURCHASE_LIMIT_MINOR | PROPOSED |
| BR-SV-005 | Validity long by default; expiry and unredeemed-balance treatment TO CONFIRM | B | stored-value | GIFT_CARD_VALIDITY_MONTHS | TO CONFIRM |

## Purchasing and quality
| ID | Rule | Stage | Owner | Config | Status |
|---|---|---|---|---|---|
| BR-PUR-001 | Unplanned receipts are allowed; unknown items stay in QC until identified | A | purchasing | — | PROPOSED |
| BR-QC-001 | Inspection sample size and acceptance numbers come from the sampling plan for the lot size and defect class | A | receiving-qc | QC_DEFAULT_SAMPLING_PLAN | PROPOSED |
| BR-QC-002 | Concessions (selling with a disclosed imperfection) need approval above a value threshold | A | receiving-qc | CONCESSION_APPROVAL_THRESHOLD_MINOR | PROPOSED |
| BR-LC-001 | Landed cost is allocated per cost type by configured basis with exact conservation | A | purchasing | — | PROPOSED |

## Privacy and security
| ID | Rule | Stage | Owner | Config | Status |
|---|---|---|---|---|---|
| BR-PRV-001 | Personal data lives only in the vault; other schemas use pseudonymous ids | 0 | identity | — | PROPOSED |
| BR-PRV-002 | Erasure destroys the customer's key unless a legal hold applies | A | identity | — | PROPOSED |
| BR-SEC-001 | Maker-checker applies to manual refunds, large refunds and role changes | 0 | permissions | REFUND_APPROVAL_THRESHOLD_MINOR | PROPOSED |
| BR-SEC-005 | Maker-checker also applies to write-offs, large stock adjustments, below-cost prices and the execution of a privacy erasure | A | permissions | STOCK_ADJUST_APPROVAL_QTY, MARGIN_FLOOR_BPS | PROPOSED |
| BR-SEC-002 | OTP sends are limited per number, device and network | 0 | identity | OTP_MAX_SENDS_PER_NUMBER_PER_HOUR, OTP_MAX_SENDS_PER_IP_PER_HOUR, OTP_DAILY_CAP_PER_NUMBER | PROPOSED |
| BR-SEC-003 | A new device gets a limited session until step-up | 0 | identity | DEVICE_TRUST_COOLDOWN_HOURS | PROPOSED |
| BR-SEC-004 | Staff need non-SMS MFA and network restrictions | 0 | identity | — | PROPOSED |
