# Glossary (ubiquitous language)

Catalogue identity terms (Product, Variant, Offer and Availability): accepted under ADR-0032 on 2026-12-01. Other terms retain their existing status.

Use these terms exactly in code, docs, UI copy and tests.

## Contents

- [Terminology status model](#terminology-status-model)
- [Commerce](#commerce)
- [Stock and purchasing](#stock-and-purchasing)
- [Creators](#creators)
- [Money and tax](#money-and-tax)
- [Ethiopia](#ethiopia)
- [Engineering](#engineering)
- [Historical and forbidden terms](#historical-and-forbidden-terms)

## Terminology status model
Every term in active documentation falls under one of four statuses:
- **`canonical` (Accepted / Canonical)**: required current spelling and meaning in active specs, architecture, contracts, and UI copy (for example `Product`, `Variant`, `Offer` per ADR-0032, `Saved items`, `Checkout`).
- **`alias` (Deprecated / Alias)**: recognized in older docs, physical table names, or research (`wishlist` as an alias for `Saved items`; `Product model`, `Colour (config)`, `Size (simple)` as legacy/table-tier aliases for `Product`, `Variant`, `Offer`), but not used for new active documentation.
- **`historical` (Historical)**: allowed only inside explicitly historical or research material (archived records outside this repository).
- **`forbidden` (Forbidden)**: prohibited as an active product capability or actor (marketplace sellers, seller portals, supplier APIs, competing offers, marketplace payouts, creator-submitted content, avatar/body-image AI, pay-later, cash on delivery, multi-market). Explicit negative statements (such as "no cash on delivery" or "no marketplace") remain allowed.

Ownership and seller vocabulary rules:
- `Offer` (`offerId`) is our own-stock size read model, never a competing marketplace-seller offer.
- `social` owns follows (`SOC-001..003`); `fit` owns fit feedback (`FIT-001..003`); `reviews` owns reviews (`REV-001..006`); `saved-items` owns saved items and boards (`SAV-001..005`).
- `creator-supplied images` describes staff-mediated upload with a content licence (`CRT-010`); `creator-submitted content` remains a forbidden capability.
- `supplier` and procurement `seller` are allowed for manual purchasing records (`PUR-001`, `QC-011`). Consumer-law `seller identity` (`CHK-009`, Art. 28) refers to our legal entity and is allowed.

## Commerce
| Term | Status | Meaning |
|---|---|---|
| Product (`productId`) | `canonical` | Contract and active documentation name for a style; holds brand, outline (article type), age group, gender audience, size chart (backed by physical table `catalogue.product_models`, ADR-0032) |
| Variant (`variantId`) | `canonical` | Contract and active documentation name for a customer-visible colour with its own images and URL; holds season and origin; price attaches here (backed by physical table `catalogue.product_colours`, ADR-0032) |
| Offer (`offerId`) | `canonical` | Contract and active documentation name for one purchasable size of one colour; stock, bag lines and order lines attach here. It is a storefront read-model of our own size row, **not** a marketplace seller offer: no seller, condition, channel or competing offers exist (ADR-0032; backed by physical table `catalogue.product_sizes`) |
| Availability | `canonical` | Purchasable state of an Offer: `IN_STOCK`, `LOW`, or `OUT`; never raw stock counts (ADR-0032) |
| Product model | `alias` | Legacy or physical-table term for `Product` (`productId`); use `Product` in active contracts and specs except when naming `catalogue.product_models` (ADR-0032) |
| Colour (config) | `alias` | Earlier term for `Variant` (`variantId`); use `Variant` in active contracts and specs except when naming `catalogue.product_colours` (ADR-0032) |
| Size (simple) | `alias` | Earlier term for `Offer` (`offerId`); use `Offer` in active contracts and specs except when naming `catalogue.product_sizes` (ADR-0032) |
| Own brand | `canonical` | A brand owned by the company |
| Origin | `canonical` | Country and class of manufacture used for the local-content report (`ethiopia_made`, `ethiopia_finished`, `imported`, `unknown`) |
| Saved items | `canonical` | Customer-saved variants and boards owned by `saved-items` (`SAV-001..005`, `CAT-017`) |
| Wishlist | `alias` | Deprecated alias for `Saved items`; do not use in new active documentation |
| Seller identity | `canonical` | Consumer-law disclosure of our own legal entity, TIN, and address at checkout (`CHK-009`, Art. 28); never implies a marketplace |
| First-party seller | `canonical` | Our own legal entity selling our own bought-by-hand stock in Ethiopian legal and tax contexts |
| Sales order | `canonical` | The customer's order |
| Fulfilment order | `canonical` | Warehouse work for a sales order from one stock location; default one per sales order |
| Line | `canonical` | One size on an order; carries state and price snapshot |
| Price snapshot | `canonical` | Price, discount, VAT and final amount frozen on the order line at order time |
| Reservation | `canonical` | Short hold on stock during checkout (TTL) |
| Allocation | `canonical` | Stock committed to an approved order |
| ATP | `canonical` | Available to promise: on hand minus allocated, reserved, safety stock |
| Delivery code | `canonical` | One-time code the customer gives the rider; proves handover |
| Return grade | `canonical` | A (as new), B (minor imperfection), C (needs cleaning), D (damaged or defective) |
| B-grade | `canonical` | Sellable stock with a disclosed imperfection |

## Stock and purchasing
| Term | Status | Meaning |
|---|---|---|
| Purchase | `canonical` | A buy made by hand from a supplier or online store, logged in the platform (`PUR-001`) |
| Supplier | `canonical` | External vendor or store from whom we manually purchase our own stock (`PUR-001`, `QC-011`); never an integrated marketplace seller |
| Procurement seller | `canonical` | Free-text `seller` field on a manual purchase record (`PUR-001`, `QC-011`); identifies the external vendor we bought stock from, never a marketplace actor |
| Inbound parcel | `canonical` | A physical parcel with a tracking number belonging to a purchase |
| Receipt | `canonical` | Recording of goods arriving at the warehouse |
| Batch | `canonical` | Items received together; carries landed unit cost |
| Inspection | `canonical` | Quality check against a sampling plan and specification |
| Landed cost | `canonical` | Goods cost plus freight, insurance, duty, surtax, VAT where not recoverable, clearing and handling |
| Quarantine | `canonical` | Stock held out of sale pending decision |
| Loaned | `canonical` | Stock sent to a creator as a sample |

## Creators
| Term | Status | Meaning |
|---|---|---|
| Creator | `canonical` | Fashion creator or model with a public profile |
| Look | `canonical` | An outfit post built by staff from catalogue items, with the size the creator wears |
| Closet | `canonical` | Items from a creator's looks plus manual picks |
| Creator-supplied images | `canonical` | Staff-mediated upload of creator images with a content licence (`CRT-010`); creators never upload directly |
| Attribution touch | `canonical` | A recorded click, code use or on-site look interaction |
| Commission entry | `canonical` | Money owed to a creator for an attributed order line; reverses on return |
| Statement and payout | `canonical` | Periodic summary of entries and the payment made |

## Money and tax
| Term | Status | Meaning |
|---|---|---|
| ETB, birr | `canonical` | Ethiopian currency |
| Santim | `canonical` | One hundredth of a birr; the minor unit stored as an integer |
| VAT | `canonical` | Value added tax; 15% standard rate (confirm exemptions with the accountant) |
| TIN | `canonical` | Tax identification number |
| IRN, RRN | `canonical` | Invoice registration number and receipt registration number issued by the tax authority's system |
| Credit note | `canonical` | Document reversing part or all of an invoice |
| Stored value | `canonical` | Gift card or store credit balance (closed loop) |
| Journal entry | `canonical` | Balanced set of ledger lines for one business event |
| Crypto-shredding | `canonical` | Erasing personal data by destroying its encryption key |

## Ethiopia
| Term | Status | Meaning |
|---|---|---|
| Sub-city (kifle ketema) | `canonical` | Large administrative division of Addis Ababa |
| Woreda | `canonical` | District-level administrative unit |
| Kebele | `canonical` | Neighbourhood-level (ward) administrative unit |
| Landmark | `canonical` | Free-text description of a nearby known place used for delivery |
| Pin | `canonical` | Latitude and longitude chosen on the map |
| E.C. | `canonical` | Ethiopian calendar; thirteen months; different year numbering from the Gregorian calendar |
| EAT | `canonical` | East Africa Time, UTC+3, no daylight saving |
| Telebirr, CBE Birr, M-Pesa | `canonical` | Mobile-money wallets used as payment methods |
| Fayda | `canonical` | National digital ID (not used for customers) |
| ECA | `canonical` | Ethiopian Communications Authority (data-protection registration) |
| MoR | `canonical` | Ministry of Revenues (tax and e-invoicing) |

## Engineering
| Term | Status | Meaning |
|---|---|---|
| Stage | `canonical` | 0, A to E architecture stages tied to product phases |
| Seam | `canonical` | Interface that lets a component be swapped later |
| One-way door | `canonical` | Decision expensive or impossible to reverse |
| Outbox, inbox | `canonical` | Tables that make event publishing and consuming reliable and idempotent |
| Maker-checker | `canonical` | Two-person approval for sensitive actions |
| Oracle test | `canonical` | Behaviour test validated against a reference system before being applied to our code |

## Historical and forbidden terms
| Term | Status | Meaning |
|---|---|---|
| Marketplace seller / third-party seller | `forbidden` | Third-party merchant listing or selling on the platform. Prohibited: we sell only our own bought-by-hand stock |
| Seller portal / vendor portal | `forbidden` | Self-service portal for external sellers or suppliers. Prohibited |
| Supplier API | `forbidden` | Automated external supplier integration API. Prohibited: purchases are logged manually |
| Competing offers | `forbidden` | Multiple seller offers on one product or variant. Prohibited: `Offer` is our own-stock size read model only (ADR-0032) |
| Marketplace payouts / marketplace commissions | `forbidden` | Settlements or commissions paid to third-party sellers. Prohibited |
| Creator-submitted content | `forbidden` | Direct content upload or tagging by creators. Prohibited: creator looks are admin-curated only |
| Avatar / body-image AI | `forbidden` | AI-generated body or try-on avatars. Prohibited |
| Cash on delivery (COD) | `forbidden` | Pay-on-delivery option. Prohibited: prepaid only (ADR-0027) |
| Pay-later / BNPL | `forbidden` | Deferred payment or buy-now-pay-later credit. Prohibited: prepaid only |
| Multi-market / multi-currency | `forbidden` | Operating outside `ET-AA` or `ETB`. Prohibited: single market and single currency only (ADR-0028) |
