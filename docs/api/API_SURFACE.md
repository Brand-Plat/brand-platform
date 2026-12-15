# API surface (inventory)

Paths follow API_GUIDELINES.md (kebab-case plural, no verbs where avoidable, no URL versioning; every route sits under the `/api` gateway prefix, which is not repeated below; JSON names are camelCase, ADR-0030). `I` = Idempotency-Key required. Auth: P public, C customer session, S staff session (+ permission), W warehouse device session, H provider webhook (signature or lookup), K service. Stage = first stage.

## Contents

- [Customer API](#customer-api)
- [Staff API (back-office)](#staff-api-back-office)
- [Warehouse API](#warehouse-api)
- [Webhooks and callbacks in](#webhooks-and-callbacks-in)
- [Health](#health)
- [Routes with full contracts](#routes-with-full-contracts)

## Customer API
| Method and path | Module | Auth | I | Stage |
|---|---|---|---|---|
| POST /otp-challenges | identity | P | I | 0 |
| POST /sessions | identity | P | I | 0 |
| DELETE /sessions/current | identity | C | | 0 |
| GET /me | identity | C | | 0 |
| PATCH /me | identity | C | I | A |
| GET/POST/PATCH/DELETE /me/addresses | identity | C | I | A |
| POST /me/privacy-requests | identity | C | I | A |
| GET /categories | catalogue | P | | 0 |
| GET /product-colours (search, filters, cursor) | search | P | | A |
| GET /products/{productId} (product detail: variants[] each with offers[]) | catalogue | P | | 0 |
| GET /product-colours/{variantId}, GET /product-colours/by-slug/{slug} (variant read: ids, price, offers[], sibling variants) | catalogue | P | | 0 |
| POST /offers:resolve, POST /variants:resolve (bulk id resolution for bag, orders, saved items) | catalogue | P/C | | 0 |
| GET /search-suggestions | search | P | | A |
| GET /creators, /creators/{handle}, /creators/{handle}/looks, /creators/{handle}/closet | creators | P | | A |
| GET /looks/{id} | creators | P | | A |
| GET /pages/{slug}, GET /config/public | content, config | P | | A |
| GET/PUT /carts/current, PUT /carts/current/lines/{offerId} | checkout | P/C | I | 0 |
| POST /checkout-sessions | checkout | C | I | 0 |
| POST /orders (place order from checkout session) | orders | C | I | 0 |
| GET /orders, GET /orders/{id} | orders | C | | 0 |
| POST /orders/{id}/cancellations | orders | C | I | 0 |
| GET /orders/{id}/payment-status | payments | C | | 0 |
| POST /payment-intents/{id}/actions (retry or change method) | payments | C | I | A |
| GET /orders/{id}/invoices | invoicing | C | | A |
| GET /orders/{id}/delivery | delivery | C | | A |
| POST /orders/{id}/returns, GET /returns/{id} | returns | C | I | A |
| POST /attribution-touches | attribution | P | I | A |
| POST /events (analytics intake, consented) | analytics-events | P | | A |
| POST /support-cases, GET /support-cases/{id} | support | C | I | A |

## Staff API (back-office)
These tables are the original overview. Each route is defined field by field in the generated section "Routes with full contracts" below, which is authoritative for paths, permissions and stages; this overview uses `CRUD` as shorthand only.
| Method and path | Module | Permission | I | Stage |
|---|---|---|---|---|
| POST /staff-sessions, /staff-sessions/mfa | identity | — | I | 0 |
| CRUD /product-models, /product-colours, /product-sizes | catalogue | catalogue.edit | I | 0 |
| POST /product-colours/{id}/activation | catalogue | catalogue.activate | I | A |
| PUT /product-colours/{id}/prices | pricing | pricing.edit (below cost needs approval) | I | 0 |
| GET /stock-levels, POST /stock-adjustments | inventory | inventory.adjust (+approval) | I | 0 |
| CRUD /purchases, /inbound-parcels, POST /purchases/{id}/costs | purchasing | purchasing.manage | I | A |
| POST /receipts, /inspections, /batches/{id}/decisions | receiving-qc | qc.receive, qc.inspect | I | A |
| GET /orders, GET /orders/{id}, POST /orders/{id}/interventions | orders | orders.view/orders.intervene | I | 0 |
| POST /refunds, GET /refunds, POST /approvals/{id}/decisions | payments, permissions | orders.refund.request/approve | I | 0 |
| GET /reconciliation-exceptions | payments | finance.view | | A |
| GET /journal-entries, POST /period-locks, GET /exports/journals | ledger | finance.view, finance.period.lock, finance.export | I | 0/A |
| GET /fiscal-documents, POST /fiscal-documents/{id}/retry | invoicing | finance.fiscal | I | 0 |
| CRUD /creators, /looks, POST /looks/{id}/publication | creators | creators.manage, creators.look.edit, creators.look.publish | I | A |
| CRUD /pages, /blocks, POST /pages/{id}/publication | content | content.edit, content.publish | I | A |
| CRUD /support-cases, POST /view-as-sessions | support | support.case, support.view_as | I | A |
| CRUD /roles, /staff-roles | permissions | admin.roles | I | 0 |
| CRUD /feature-flags, /config-values | config | admin.config | I | 0 |
| GET /audit-log | permissions | audit.view | | 0 |

## Warehouse API
| Method and path | Module | Auth | I | Stage |
|---|---|---|---|---|
| GET /warehouse-tasks | warehouse | W | | A |
| POST /scans (client scan id; offline batches accepted) | warehouse | W | I | A |
| POST /pick-confirmations, /pack-confirmations, /handover-confirmations | warehouse, orders | W | I | A |
| POST /returns/{id}/receipts | returns | W | I | A |
| POST /cycle-counts | inventory | W | I | A |

## Webhooks and callbacks in
| Path | Source | Auth | Stage |
|---|---|---|---|
| POST /webhooks/payments/chapa | Chapa | H | 0 |
| POST /webhooks/payments/{provider} | second provider | H | B |
| POST /webhooks/delivery/{partner} | delivery partner | H | A (if offered) |
| POST /webhooks/fiscal/{provider} | fiscal provider | H | A (if offered) |

## Health
GET /health/live, GET /health/ready (internal only).

## Routes with full contracts

Every route below is defined field by field in `docs/api/contracts/` (see its README for types and rules). Rows are generated from those files; change the contract file, not this table. Auth tokens as above; for staff routes the column shows the permission.

### Customer and public routes

| Method and path | Module | Auth or permission | I | Stage | Contract |
|---|---|---|---|---|---|
| PUT /carts/current/promo-code | promotions | A | I | A | [promotions.md](contracts/promotions.md) |
| DELETE /carts/current/promo-code | promotions | A |  | A | [promotions.md](contracts/promotions.md) |
| POST /step-up-verifications | risk | C | I | A | [risk.md](contracts/risk.md) |
| GET /me/notification-preferences | notifications | C |  | A | [notifications.md](contracts/notifications.md) |
| PUT /me/notification-preferences | notifications | C | I | A | [notifications.md](contracts/notifications.md) |
| GET /me/consents | notifications | C |  | A | [notifications.md](contracts/notifications.md) |
| POST /me/consents | notifications | C | I | A | [notifications.md](contracts/notifications.md) |
| DELETE /me/consents/{consentId} | notifications | C |  | A | [notifications.md](contracts/notifications.md) |
| POST /unsubscriptions | notifications | P | I | A | [notifications.md](contracts/notifications.md) |
| GET /me/commission-statements | attribution | C |  | B | [attribution-and-creator-payouts.md](contracts/attribution-and-creator-payouts.md) |
| PUT /carts/current/gift-card-lines/{lineId} | stored-value | C | I | B | [stored-value.md](contracts/stored-value.md) |
| DELETE /carts/current/gift-card-lines/{lineId} | stored-value | C |  | B | [stored-value.md](contracts/stored-value.md) |
| GET /me/gift-cards | stored-value | C |  | B | [stored-value.md](contracts/stored-value.md) |
| POST /gift-card-redemptions | stored-value | C | I | B | [stored-value.md](contracts/stored-value.md) |
| PUT /carts/current/gift-card-payment | stored-value | C | I | B | [stored-value.md](contracts/stored-value.md) |
| GET /loyalty-accounts/me | stored-value | C |  | E | [stored-value.md](contracts/stored-value.md) |
| GET /products/{productId}/reviews | reviews | P |  | C | [stage-c.md](contracts/stage-c.md) |
| POST /products/{productId}/reviews | reviews | C | I | C | [stage-c.md](contracts/stage-c.md) |
| PATCH /reviews/{reviewId} | reviews | C | I | C | [stage-c.md](contracts/stage-c.md) |
| DELETE /reviews/{reviewId} | reviews | C |  | C | [stage-c.md](contracts/stage-c.md) |
| POST /reviews/{reviewId}/votes | reviews | C | I | C | [stage-c.md](contracts/stage-c.md) |
| POST /reviews/{reviewId}/reports | reviews | C | I | C | [stage-c.md](contracts/stage-c.md) |
| GET /me/saved-items | saved-items | C |  | C | [stage-c.md](contracts/stage-c.md) |
| PUT /me/saved-items/{variantId} | saved-items | C | I | C | [stage-c.md](contracts/stage-c.md) |
| DELETE /me/saved-items/{variantId} | saved-items | C |  | C | [stage-c.md](contracts/stage-c.md) |
| POST /me/saved-items/merges | saved-items | C | I | C | [stage-c.md](contracts/stage-c.md) |
| GET /me/boards | saved-items | C |  | C | [stage-c.md](contracts/stage-c.md) |
| POST /me/boards | saved-items | C | I | C | [stage-c.md](contracts/stage-c.md) |
| PATCH /me/boards/{boardId} | saved-items | C | I | C | [stage-c.md](contracts/stage-c.md) |
| DELETE /me/boards/{boardId} | saved-items | C |  | C | [stage-c.md](contracts/stage-c.md) |
| GET /boards/{shareToken} | saved-items | P |  | E | [stage-c.md](contracts/stage-c.md) |
| POST /me/boards/{boardId}/shares | saved-items | C | I | E | [stage-c.md](contracts/stage-c.md) |
| DELETE /me/boards/{boardId}/shares | saved-items | C |  | E | [stage-c.md](contracts/stage-c.md) |
| GET /me/follows | social | C |  | C | [stage-c.md](contracts/stage-c.md) |
| PUT /me/follows/{creatorId} | social | C | I | C | [stage-c.md](contracts/stage-c.md) |
| DELETE /me/follows/{creatorId} | social | C |  | C | [stage-c.md](contracts/stage-c.md) |
| GET /me/feed | social | C |  | C | [stage-c.md](contracts/stage-c.md) |
| GET /products/{productId}/fit-summary | fit | P |  | C | [stage-c.md](contracts/stage-c.md) |
| POST /fit-feedback | fit | C | I | C | [stage-c.md](contracts/stage-c.md) |
| GET /products/{productId}/recommended-size | fit | A |  | C | [stage-c.md](contracts/stage-c.md) |
| GET /products/{productId}/related | recommendations | P |  | C | [stage-c.md](contracts/stage-c.md) |
| GET /me/recommendations | recommendations | C |  | C | [stage-c.md](contracts/stage-c.md) |
| GET /me/privacy-consents | identity | C |  | C | [stage-c.md](contracts/stage-c.md) |
| PUT /me/privacy-consents/{purpose} | identity | C | I | C | [stage-c.md](contracts/stage-c.md) |
| GET /me/creator-dashboard | creators | C |  | D | [stage-d-and-e.md](contracts/stage-d-and-e.md) |
| POST /otp-challenges | identity | P | I | 0 | [core-customer.md](contracts/core-customer.md) |
| POST /sessions | identity | P | I | 0 | [core-customer.md](contracts/core-customer.md) |
| DELETE /sessions/current | identity | C |  | 0 | [core-customer.md](contracts/core-customer.md) |
| GET /me | identity | C |  | 0 | [core-customer.md](contracts/core-customer.md) |
| PATCH /me | identity | C | I | A | [core-customer.md](contracts/core-customer.md) |
| POST /me/phone-changes | identity | C | I | A | [core-customer.md](contracts/core-customer.md) |
| GET /me/addresses | identity | C |  | A | [core-customer.md](contracts/core-customer.md) |
| POST /me/addresses | identity | C | I | A | [core-customer.md](contracts/core-customer.md) |
| PATCH /me/addresses/{addressId} | identity | C | I | A | [core-customer.md](contracts/core-customer.md) |
| DELETE /me/addresses/{addressId} | identity | C |  | A | [core-customer.md](contracts/core-customer.md) |
| POST /me/privacy-requests | identity | C | I | A | [core-customer.md](contracts/core-customer.md) |
| GET /me/privacy-requests | identity | C |  | A | [core-customer.md](contracts/core-customer.md) |
| GET /categories | catalogue | P |  | 0 | [core-customer.md](contracts/core-customer.md) |
| GET /products/{productId} | catalogue | P |  | 0 | [core-customer.md](contracts/core-customer.md) |
| GET /product-colours/{variantId} | catalogue | P |  | 0 | [core-customer.md](contracts/core-customer.md) |
| GET /product-colours/by-slug/{slug} | catalogue | P |  | 0 | [core-customer.md](contracts/core-customer.md) |
| POST /offers:resolve | catalogue | A |  | 0 | [core-customer.md](contracts/core-customer.md) |
| POST /variants:resolve | catalogue | A |  | 0 | [core-customer.md](contracts/core-customer.md) |
| GET /product-colours | search | P |  | A | [core-customer.md](contracts/core-customer.md) |
| GET /search-suggestions | search | P |  | A | [core-customer.md](contracts/core-customer.md) |
| GET /creators | creators | P |  | A | [core-customer.md](contracts/core-customer.md) |
| GET /creators/{handle} | creators | P |  | A | [core-customer.md](contracts/core-customer.md) |
| GET /creators/{handle}/looks | creators | P |  | A | [core-customer.md](contracts/core-customer.md) |
| GET /creators/{handle}/closet | creators | P |  | A | [core-customer.md](contracts/core-customer.md) |
| GET /looks/{lookId} | creators | P |  | A | [core-customer.md](contracts/core-customer.md) |
| GET /pages/{slug} | content | P |  | A | [core-customer.md](contracts/core-customer.md) |
| GET /config/public | config | P |  | A | [core-customer.md](contracts/core-customer.md) |
| GET /carts/current | checkout | A |  | 0 | [core-customer.md](contracts/core-customer.md) |
| PUT /carts/current/lines/{offerId} | checkout | A | I | 0 | [core-customer.md](contracts/core-customer.md) |
| POST /checkout-sessions | checkout | C | I | 0 | [core-customer.md](contracts/core-customer.md) |
| POST /orders | orders | C | I | 0 | [core-customer.md](contracts/core-customer.md) |
| GET /orders | orders | C |  | 0 | [core-customer.md](contracts/core-customer.md) |
| GET /orders/{orderId} | orders | C |  | 0 | [core-customer.md](contracts/core-customer.md) |
| POST /orders/{orderId}/cancellations | orders | C | I | 0 | [core-customer.md](contracts/core-customer.md) |
| GET /orders/{orderId}/payment-status | payments | C |  | 0 | [core-customer.md](contracts/core-customer.md) |
| POST /payment-intents/{intentId}/actions | payments | C | I | A | [core-customer.md](contracts/core-customer.md) |
| GET /orders/{orderId}/invoices | invoicing | C |  | A | [core-customer.md](contracts/core-customer.md) |
| GET /orders/{orderId}/delivery | delivery | C |  | A | [core-customer.md](contracts/core-customer.md) |
| POST /orders/{orderId}/returns | returns | C | I | A | [core-customer.md](contracts/core-customer.md) |
| GET /me/returns/{returnId} | returns | C |  | A | [core-customer.md](contracts/core-customer.md) |
| POST /attribution-touches | attribution | P | I | A | [core-customer.md](contracts/core-customer.md) |
| POST /events | analytics-events | P |  | A | [core-customer.md](contracts/core-customer.md) |
| POST /support-cases | support | C | I | A | [core-customer.md](contracts/core-customer.md) |
| GET /support-cases/{caseId} | support | C |  | A | [core-customer.md](contracts/core-customer.md) |
| POST /support-cases/{caseId}/messages | support | C | I | A | [core-customer.md](contracts/core-customer.md) |
| POST /staff-sessions | identity | P | I | 0 | [core-staff-1.md](contracts/core-staff-1.md) |
| POST /staff-sessions/mfa | identity | P | I | 0 | [core-staff-1.md](contracts/core-staff-1.md) |
| GET /warehouse-tasks | warehouse | W |  | A | [core-ops.md](contracts/core-ops.md) |
| POST /warehouse-tasks/claims | warehouse | W | I | A | [core-ops.md](contracts/core-ops.md) |
| POST /scans | warehouse | W | I | A | [core-ops.md](contracts/core-ops.md) |
| POST /pick-confirmations | warehouse | W | I | A | [core-ops.md](contracts/core-ops.md) |
| POST /pack-confirmations | warehouse | W | I | A | [core-ops.md](contracts/core-ops.md) |
| POST /handover-confirmations | warehouse | W | I | A | [core-ops.md](contracts/core-ops.md) |
| POST /returns/{returnId}/receipts | returns | W | I | A | [core-ops.md](contracts/core-ops.md) |
| POST /cycle-counts | inventory | W | I | A | [core-ops.md](contracts/core-ops.md) |
| POST /delivery-reschedules | delivery | P | I | A | [core-ops.md](contracts/core-ops.md) |
| POST /webhooks/payments/chapa | payments | H |  | 0 | [core-ops.md](contracts/core-ops.md) |
| POST /webhooks/payments/{provider} | payments | H |  | B | [core-ops.md](contracts/core-ops.md) |
| POST /webhooks/delivery/{partner} | delivery | H |  | A | [core-ops.md](contracts/core-ops.md) |
| POST /webhooks/fiscal/{provider} | invoicing | H |  | A | [core-ops.md](contracts/core-ops.md) |
| GET /health/live | config | H |  | 0 | [core-ops.md](contracts/core-ops.md) |
| GET /health/ready | config | H |  | 0 | [core-ops.md](contracts/core-ops.md) |

### Staff routes

| Method and path | Module | Auth or permission | I | Stage | Contract |
|---|---|---|---|---|---|
| POST /media-uploads | media | media.upload | I | A | [media.md](contracts/media.md) |
| POST /media-uploads/{assetId}/completion | media | media.upload | I | A | [media.md](contracts/media.md) |
| POST /media-bulk-uploads | media | media.upload | I | A | [media.md](contracts/media.md) |
| GET /media-assets | media | media.upload |  | A | [media.md](contracts/media.md) |
| GET /media-assets/{assetId} | media | media.upload |  | A | [media.md](contracts/media.md) |
| POST /media-assets/{assetId}/approvals | media | media.approve | I | A | [media.md](contracts/media.md) |
| PUT /product-colours/{variantId}/media | media | media.upload | I | A | [media.md](contracts/media.md) |
| GET /media-assets/{assetId}/downloads | media | media.approve |  | A | [media.md](contracts/media.md) |
| GET /media-orphan-reports | media | media.approve |  | B | [media.md](contracts/media.md) |
| POST /media-orphan-reports/{reportId}/approvals | media | media.approve | I | B | [media.md](contracts/media.md) |
| GET /promotions | promotions | promotions.manage |  | A | [promotions.md](contracts/promotions.md) |
| POST /promotions | promotions | promotions.manage | I | A | [promotions.md](contracts/promotions.md) |
| GET /promotions/{promotionId} | promotions | promotions.manage |  | A | [promotions.md](contracts/promotions.md) |
| PATCH /promotions/{promotionId} | promotions | promotions.manage | I | A | [promotions.md](contracts/promotions.md) |
| POST /promotions/{promotionId}/activation | promotions | promotions.manage | I | A | [promotions.md](contracts/promotions.md) |
| POST /promotions/{promotionId}/deactivation | promotions | promotions.manage | I | A | [promotions.md](contracts/promotions.md) |
| GET /promotions/{promotionId}/codes | promotions | promotions.manage |  | A | [promotions.md](contracts/promotions.md) |
| POST /promotions/{promotionId}/codes | promotions | promotions.manage | I | A | [promotions.md](contracts/promotions.md) |
| PATCH /promotion-codes/{codeId} | promotions | promotions.manage | I | A | [promotions.md](contracts/promotions.md) |
| GET /promotions/{promotionId}/usage | promotions | promotions.manage |  | A | [promotions.md](contracts/promotions.md) |
| POST /promotion-evaluations | promotions | promotions.manage |  | A | [promotions.md](contracts/promotions.md) |
| GET /promotion-segments | promotions | promotions.manage |  | B | [promotions.md](contracts/promotions.md) |
| POST /promotion-segments | promotions | promotions.manage | I | B | [promotions.md](contracts/promotions.md) |
| PUT /promotions/{promotionId}/limits | promotions | promotions.manage | I | B | [promotions.md](contracts/promotions.md) |
| GET /risk-signals | risk | risk.rules.edit |  | A | [risk.md](contracts/risk.md) |
| GET /risk-rules | risk | risk.rules.edit |  | A | [risk.md](contracts/risk.md) |
| POST /risk-rules | risk | risk.rules.edit | I | A | [risk.md](contracts/risk.md) |
| GET /risk-rules/{ruleId} | risk | risk.rules.edit |  | A | [risk.md](contracts/risk.md) |
| POST /risk-rules/{ruleId}/versions | risk | risk.rules.edit | I | A | [risk.md](contracts/risk.md) |
| POST /risk-rule-versions/{versionId}/dry-runs | risk | risk.rules.edit | I | A | [risk.md](contracts/risk.md) |
| GET /risk-dry-runs/{dryRunId} | risk | risk.rules.edit |  | A | [risk.md](contracts/risk.md) |
| POST /risk-rule-versions/{versionId}/activation | risk | risk.rules.edit | I | A | [risk.md](contracts/risk.md) |
| GET /risk-decisions | risk | risk.review |  | A | [risk.md](contracts/risk.md) |
| GET /risk-decisions/{decisionId} | risk | risk.review |  | A | [risk.md](contracts/risk.md) |
| GET /risk-reviews | risk | risk.review |  | A | [risk.md](contracts/risk.md) |
| GET /risk-reviews/{reviewId} | risk | risk.review |  | A | [risk.md](contracts/risk.md) |
| POST /risk-reviews/{reviewId}/outcomes | risk | risk.review | I | A | [risk.md](contracts/risk.md) |
| GET /notification-templates | notifications | notifications.template.edit |  | A | [notifications.md](contracts/notifications.md) |
| POST /notification-templates | notifications | notifications.template.edit | I | A | [notifications.md](contracts/notifications.md) |
| GET /notification-templates/{templateId} | notifications | notifications.template.edit |  | A | [notifications.md](contracts/notifications.md) |
| POST /notification-templates/{templateId}/versions | notifications | notifications.template.edit | I | A | [notifications.md](contracts/notifications.md) |
| POST /notification-template-versions/{versionId}/previews | notifications | notifications.template.edit |  | A | [notifications.md](contracts/notifications.md) |
| POST /notification-template-versions/{versionId}/publication | notifications | notifications.template.edit | I | A | [notifications.md](contracts/notifications.md) |
| POST /notification-delivery-searches | notifications | notifications.log.view |  | A | [notifications.md](contracts/notifications.md) |
| GET /notification-deliveries/{deliveryId} | notifications | notifications.log.view |  | A | [notifications.md](contracts/notifications.md) |
| GET /consent-wordings | notifications | notifications.template.edit |  | A | [notifications.md](contracts/notifications.md) |
| POST /consent-wordings | notifications | notifications.template.edit | I | A | [notifications.md](contracts/notifications.md) |
| GET /attribution-reports | attribution | attribution.view |  | A | [attribution-and-creator-payouts.md](contracts/attribution-and-creator-payouts.md) |
| GET /creator-codes | attribution | creators.manage |  | A | [attribution-and-creator-payouts.md](contracts/attribution-and-creator-payouts.md) |
| POST /creator-codes | attribution | creators.manage | I | A | [attribution-and-creator-payouts.md](contracts/attribution-and-creator-payouts.md) |
| PATCH /creator-codes/{codeId} | attribution | creators.manage | I | A | [attribution-and-creator-payouts.md](contracts/attribution-and-creator-payouts.md) |
| GET /creator-contracts | creators | creators.manage |  | A | [attribution-and-creator-payouts.md](contracts/attribution-and-creator-payouts.md) |
| POST /creator-contracts | creators | creators.manage | I | A | [attribution-and-creator-payouts.md](contracts/attribution-and-creator-payouts.md) |
| POST /creator-contracts/{contractId}/activation | creators | creators.manage | I | A | [attribution-and-creator-payouts.md](contracts/attribution-and-creator-payouts.md) |
| GET /creator-verifications | creators | creators.manage |  | B | [attribution-and-creator-payouts.md](contracts/attribution-and-creator-payouts.md) |
| POST /creator-verifications/{verificationId}/decisions | creators | creators.manage | I | B | [attribution-and-creator-payouts.md](contracts/attribution-and-creator-payouts.md) |
| GET /commission-entries | attribution | finance.view |  | B | [attribution-and-creator-payouts.md](contracts/attribution-and-creator-payouts.md) |
| POST /commission-adjustments | attribution | creators.manage | I | B | [attribution-and-creator-payouts.md](contracts/attribution-and-creator-payouts.md) |
| GET /commission-statements | attribution | finance.view |  | B | [attribution-and-creator-payouts.md](contracts/attribution-and-creator-payouts.md) |
| GET /commission-statements/{statementId} | attribution | finance.view |  | B | [attribution-and-creator-payouts.md](contracts/attribution-and-creator-payouts.md) |
| POST /payout-batches | attribution | creators.manage | I | B | [attribution-and-creator-payouts.md](contracts/attribution-and-creator-payouts.md) |
| GET /payout-batches/{batchId} | attribution | finance.view |  | B | [attribution-and-creator-payouts.md](contracts/attribution-and-creator-payouts.md) |
| GET /withholding-rules | attribution | finance.view |  | B | [attribution-and-creator-payouts.md](contracts/attribution-and-creator-payouts.md) |
| POST /withholding-rules | attribution | finance.rules.edit | I | B | [attribution-and-creator-payouts.md](contracts/attribution-and-creator-payouts.md) |
| GET /gift-cards | stored-value | storedvalue.view |  | B | [stored-value.md](contracts/stored-value.md) |
| GET /gift-cards/{giftCardId}/ledger | stored-value | storedvalue.view |  | B | [stored-value.md](contracts/stored-value.md) |
| POST /gift-cards/{giftCardId}/voids | stored-value | storedvalue.void | I | B | [stored-value.md](contracts/stored-value.md) |
| POST /gift-cards/{giftCardId}/adjustments | stored-value | storedvalue.adjust | I | B | [stored-value.md](contracts/stored-value.md) |
| GET /loyalty-programs | stored-value | storedvalue.adjust |  | E | [stored-value.md](contracts/stored-value.md) |
| POST /loyalty-programs | stored-value | storedvalue.adjust | I | E | [stored-value.md](contracts/stored-value.md) |
| POST /corporate-gift-card-orders | stored-value | storedvalue.adjust | I | E | [stored-value.md](contracts/stored-value.md) |
| GET /returns | returns | returns.manage |  | A | [returns.md](contracts/returns.md) |
| GET /returns/{returnId} | returns | returns.manage |  | A | [returns.md](contracts/returns.md) |
| POST /returns/{returnId}/decisions | returns | returns.manage | I | A | [returns.md](contracts/returns.md) |
| POST /returns/{returnId}/inspections | returns | returns.inspect | I | A | [returns.md](contracts/returns.md) |
| GET /review-moderation-queue | reviews | reviews.moderate |  | C | [stage-c.md](contracts/stage-c.md) |
| POST /reviews/{reviewId}/moderation-decisions | reviews | reviews.moderate | I | C | [stage-c.md](contracts/stage-c.md) |
| POST /consent-linking-requests | identity | identity.consent.link | I | C | [stage-c.md](contracts/stage-c.md) |
| GET /creator-tiers | creators | creators.manage |  | D | [stage-d-and-e.md](contracts/stage-d-and-e.md) |
| POST /creator-tiers | creators | creators.manage | I | D | [stage-d-and-e.md](contracts/stage-d-and-e.md) |
| GET /creator-tier-assignments | creators | creators.manage |  | D | [stage-d-and-e.md](contracts/stage-d-and-e.md) |
| POST /look-imports | creators | creators.manage | I | D | [stage-d-and-e.md](contracts/stage-d-and-e.md) |
| GET /look-imports/{importId} | creators | creators.manage |  | D | [stage-d-and-e.md](contracts/stage-d-and-e.md) |
| GET /look-ranking-rules | creators | creators.manage |  | D | [stage-d-and-e.md](contracts/stage-d-and-e.md) |
| PUT /look-ranking-rules/{ruleId} | creators | creators.manage | I | D | [stage-d-and-e.md](contracts/stage-d-and-e.md) |
| GET /campaigns | content | content.edit |  | D | [stage-d-and-e.md](contracts/stage-d-and-e.md) |
| POST /campaigns | content | content.edit | I | D | [stage-d-and-e.md](contracts/stage-d-and-e.md) |
| PATCH /campaigns/{campaignId} | content | content.edit | I | D | [stage-d-and-e.md](contracts/stage-d-and-e.md) |
| GET /campaigns/{campaignId}/performance | content | content.edit |  | D | [stage-d-and-e.md](contracts/stage-d-and-e.md) |
| GET /demand-forecasts | purchasing | purchasing.manage |  | E | [stage-d-and-e.md](contracts/stage-d-and-e.md) |
| POST /demand-forecast-runs | purchasing | purchasing.manage | I | E | [stage-d-and-e.md](contracts/stage-d-and-e.md) |
| GET /demand-forecast-runs/{runId} | purchasing | purchasing.manage |  | E | [stage-d-and-e.md](contracts/stage-d-and-e.md) |
| GET /purchase-suggestions | purchasing | purchasing.manage |  | E | [stage-d-and-e.md](contracts/stage-d-and-e.md) |
| GET /archive-manifests | analytics-events | archive.view |  | E | [stage-d-and-e.md](contracts/stage-d-and-e.md) |
| POST /archive-restores | analytics-events | archive.restore | I | E | [stage-d-and-e.md](contracts/stage-d-and-e.md) |
| GET /stock-locations | inventory | inventory.adjust |  | E | [stage-d-and-e.md](contracts/stage-d-and-e.md) |
| POST /stock-locations | inventory | inventory.adjust | I | E | [stage-d-and-e.md](contracts/stage-d-and-e.md) |
| POST /stock-transfers | warehouse | warehouse.admin | I | E | [stage-d-and-e.md](contracts/stage-d-and-e.md) |
| GET /stock-transfers/{transferId} | warehouse | warehouse.admin |  | E | [stage-d-and-e.md](contracts/stage-d-and-e.md) |
| GET /sites | config | resilience.view |  | E | [stage-d-and-e.md](contracts/stage-d-and-e.md) |
| POST /site-switchovers | config | resilience.switchover | I | E | [stage-d-and-e.md](contracts/stage-d-and-e.md) |
| GET /public-tier-status | config | resilience.view |  | E | [stage-d-and-e.md](contracts/stage-d-and-e.md) |
| GET /loyalty-accounts/{customerId}/entries | stored-value | storedvalue.adjust |  | E | [stage-d-and-e.md](contracts/stage-d-and-e.md) |
| GET /corporate-gift-card-orders/{orderId} | stored-value | storedvalue.adjust |  | E | [stage-d-and-e.md](contracts/stage-d-and-e.md) |
| DELETE /staff-sessions/current | identity | S |  | 0 | [core-staff-1.md](contracts/core-staff-1.md) |
| GET /staff-users | identity | admin.staff |  | A | [core-staff-1.md](contracts/core-staff-1.md) |
| POST /staff-users | identity | admin.staff | I | A | [core-staff-1.md](contracts/core-staff-1.md) |
| PATCH /staff-users/{staffId} | identity | admin.staff | I | A | [core-staff-1.md](contracts/core-staff-1.md) |
| POST /customer-recoveries | identity | support.pii.reveal | I | A | [core-staff-1.md](contracts/core-staff-1.md) |
| GET /privacy-requests | identity | support.pii.reveal |  | A | [core-staff-1.md](contracts/core-staff-1.md) |
| POST /privacy-requests/{requestId}/decisions | identity | support.pii.reveal | I | A | [core-staff-1.md](contracts/core-staff-1.md) |
| POST /legal-holds | identity | support.pii.reveal | I | A | [core-staff-1.md](contracts/core-staff-1.md) |
| DELETE /legal-holds/{holdId} | identity | support.pii.reveal |  | A | [core-staff-1.md](contracts/core-staff-1.md) |
| GET /roles | permissions | admin.roles |  | 0 | [core-staff-1.md](contracts/core-staff-1.md) |
| POST /roles | permissions | admin.roles | I | 0 | [core-staff-1.md](contracts/core-staff-1.md) |
| PUT /roles/{roleId}/permissions | permissions | admin.roles | I | 0 | [core-staff-1.md](contracts/core-staff-1.md) |
| GET /permissions | permissions | admin.roles |  | 0 | [core-staff-1.md](contracts/core-staff-1.md) |
| PUT /staff-users/{staffId}/roles | permissions | admin.roles | I | 0 | [core-staff-1.md](contracts/core-staff-1.md) |
| GET /approvals | permissions | S |  | 0 | [core-staff-1.md](contracts/core-staff-1.md) |
| POST /approvals/{approvalId}/decisions | permissions | S | I | 0 | [core-staff-1.md](contracts/core-staff-1.md) |
| GET /audit-log | permissions | audit.view |  | 0 | [core-staff-1.md](contracts/core-staff-1.md) |
| GET /feature-flags | config | admin.config |  | 0 | [core-staff-1.md](contracts/core-staff-1.md) |
| PATCH /feature-flags/{key} | config | admin.config | I | 0 | [core-staff-1.md](contracts/core-staff-1.md) |
| GET /config-values | config | admin.config |  | 0 | [core-staff-1.md](contracts/core-staff-1.md) |
| PUT /config-values/{key} | config | admin.config | I | 0 | [core-staff-1.md](contracts/core-staff-1.md) |
| POST /product-models | catalogue | catalogue.edit | I | 0 | [core-staff-1.md](contracts/core-staff-1.md) |
| GET /product-models | catalogue | catalogue.edit |  | 0 | [core-staff-1.md](contracts/core-staff-1.md) |
| GET /product-models/{productId} | catalogue | catalogue.edit |  | 0 | [core-staff-1.md](contracts/core-staff-1.md) |
| PATCH /product-models/{productId} | catalogue | catalogue.edit | I | 0 | [core-staff-1.md](contracts/core-staff-1.md) |
| POST /product-colours | catalogue | catalogue.edit | I | 0 | [core-staff-1.md](contracts/core-staff-1.md) |
| GET /staff/product-colours | catalogue | catalogue.edit |  | 0 | [core-staff-1.md](contracts/core-staff-1.md) |
| GET /staff/product-colours/{variantId} | catalogue | catalogue.edit |  | 0 | [core-staff-1.md](contracts/core-staff-1.md) |
| PATCH /product-colours/{variantId} | catalogue | catalogue.edit | I | 0 | [core-staff-1.md](contracts/core-staff-1.md) |
| POST /product-sizes | catalogue | catalogue.edit | I | 0 | [core-staff-1.md](contracts/core-staff-1.md) |
| PATCH /product-sizes/{offerId} | catalogue | catalogue.edit | I | 0 | [core-staff-1.md](contracts/core-staff-1.md) |
| GET /product-colours/{variantId}/activation-checks | catalogue | catalogue.edit |  | A | [core-staff-1.md](contracts/core-staff-1.md) |
| POST /product-colours/{variantId}/activation | catalogue | catalogue.activate | I | 0 | [core-staff-1.md](contracts/core-staff-1.md) |
| POST /product-colours/{variantId}/transitions | catalogue | catalogue.edit | I | 0 | [core-staff-1.md](contracts/core-staff-1.md) |
| GET /size-charts | catalogue | catalogue.edit |  | A | [core-staff-1.md](contracts/core-staff-1.md) |
| PUT /size-charts/{chartId} | catalogue | catalogue.edit | I | A | [core-staff-1.md](contracts/core-staff-1.md) |
| POST /categories | catalogue | catalogue.edit | I | A | [core-staff-1.md](contracts/core-staff-1.md) |
| PATCH /categories/{categoryId} | catalogue | catalogue.edit | I | A | [core-staff-1.md](contracts/core-staff-1.md) |
| POST /catalogue-imports | catalogue | catalogue.edit | I | A | [core-staff-1.md](contracts/core-staff-1.md) |
| GET /catalogue-imports/{importId} | catalogue | catalogue.edit |  | A | [core-staff-1.md](contracts/core-staff-1.md) |
| GET /product-colours/{variantId}/prices | pricing | pricing.edit |  | 0 | [core-staff-1.md](contracts/core-staff-1.md) |
| PUT /product-colours/{variantId}/prices | pricing | pricing.edit | I | 0 | [core-staff-1.md](contracts/core-staff-1.md) |
| GET /vat-rates | pricing | admin.config |  | 0 | [core-staff-1.md](contracts/core-staff-1.md) |
| POST /vat-rates | pricing | admin.config | I | 0 | [core-staff-1.md](contracts/core-staff-1.md) |
| GET /stock-levels | inventory | inventory.adjust |  | 0 | [core-staff-1.md](contracts/core-staff-1.md) |
| GET /stock-movements | inventory | inventory.adjust |  | 0 | [core-staff-1.md](contracts/core-staff-1.md) |
| POST /stock-adjustments | inventory | inventory.adjust | I | A | [core-staff-1.md](contracts/core-staff-1.md) |
| POST /sample-loans | inventory | inventory.adjust | I | A | [core-staff-1.md](contracts/core-staff-1.md) |
| POST /sample-loans/{loanId}/returns | inventory | inventory.adjust | I | A | [core-staff-1.md](contracts/core-staff-1.md) |
| GET /inventory-exceptions | inventory | inventory.adjust |  | A | [core-staff-1.md](contracts/core-staff-1.md) |
| POST /purchases | purchasing | purchasing.manage | I | A | [core-staff-2.md](contracts/core-staff-2.md) |
| GET /purchases | purchasing | purchasing.manage |  | A | [core-staff-2.md](contracts/core-staff-2.md) |
| GET /purchases/{purchaseId} | purchasing | purchasing.manage |  | A | [core-staff-2.md](contracts/core-staff-2.md) |
| PATCH /purchases/{purchaseId} | purchasing | purchasing.manage | I | A | [core-staff-2.md](contracts/core-staff-2.md) |
| POST /purchases/{purchaseId}/transitions | purchasing | purchasing.manage | I | A | [core-staff-2.md](contracts/core-staff-2.md) |
| POST /purchases/{purchaseId}/attachments | purchasing | purchasing.manage | I | A | [core-staff-2.md](contracts/core-staff-2.md) |
| POST /purchases/{purchaseId}/attachments/{attachmentId}/completion | purchasing | purchasing.manage | I | A | [core-staff-2.md](contracts/core-staff-2.md) |
| POST /inbound-parcels | purchasing | purchasing.manage | I | A | [core-staff-2.md](contracts/core-staff-2.md) |
| GET /inbound-parcels | purchasing | purchasing.manage |  | A | [core-staff-2.md](contracts/core-staff-2.md) |
| GET /inbound-parcels/{parcelId} | purchasing | purchasing.manage |  | A | [core-staff-2.md](contracts/core-staff-2.md) |
| PATCH /inbound-parcels/{parcelId} | purchasing | purchasing.manage | I | A | [core-staff-2.md](contracts/core-staff-2.md) |
| POST /inbound-parcels/{parcelId}/costs | purchasing | purchasing.manage | I | A | [core-staff-2.md](contracts/core-staff-2.md) |
| POST /inbound-parcels/{parcelId}/landed-cost-finalisations | purchasing | purchasing.cost.finalise | I | A | [core-staff-2.md](contracts/core-staff-2.md) |
| POST /purchase-claims | purchasing | purchasing.claim | I | A | [core-staff-2.md](contracts/core-staff-2.md) |
| PATCH /purchase-claims/{claimId} | purchasing | purchasing.claim | I | A | [core-staff-2.md](contracts/core-staff-2.md) |
| POST /receipts | receiving-qc | qc.receive | I | A | [core-staff-2.md](contracts/core-staff-2.md) |
| GET /receipts | receiving-qc | qc.receive |  | A | [core-staff-2.md](contracts/core-staff-2.md) |
| GET /batches | receiving-qc | qc.inspect |  | A | [core-staff-2.md](contracts/core-staff-2.md) |
| POST /inspections | receiving-qc | qc.inspect | I | A | [core-staff-2.md](contracts/core-staff-2.md) |
| POST /batches/{batchId}/decisions | receiving-qc | qc.inspect | I | A | [core-staff-2.md](contracts/core-staff-2.md) |
| GET /sampling-plans | receiving-qc | qc.concession.approve |  | A | [core-staff-2.md](contracts/core-staff-2.md) |
| PUT /sampling-plans/{planId} | receiving-qc | qc.concession.approve | I | A | [core-staff-2.md](contracts/core-staff-2.md) |
| GET /nonconformances | receiving-qc | qc.inspect |  | A | [core-staff-2.md](contracts/core-staff-2.md) |
| POST /nonconformances/{nonconformanceId}/closure | receiving-qc | qc.inspect | I | A | [core-staff-2.md](contracts/core-staff-2.md) |
| GET /staff/orders | orders | orders.view |  | 0 | [core-staff-2.md](contracts/core-staff-2.md) |
| GET /staff/orders/{orderId} | orders | orders.view |  | 0 | [core-staff-2.md](contracts/core-staff-2.md) |
| POST /staff/orders/{orderId}/interventions | orders | orders.intervene | I | A | [core-staff-2.md](contracts/core-staff-2.md) |
| GET /order-exceptions | orders | orders.view |  | A | [core-staff-2.md](contracts/core-staff-2.md) |
| POST /refunds | payments | orders.refund.request | I | 0 | [core-staff-2.md](contracts/core-staff-2.md) |
| GET /refunds | payments | finance.view |  | 0 | [core-staff-2.md](contracts/core-staff-2.md) |
| GET /refunds/{refundId} | payments | finance.view |  | 0 | [core-staff-2.md](contracts/core-staff-2.md) |
| GET /reconciliation-exceptions | payments | finance.view |  | A | [core-staff-2.md](contracts/core-staff-2.md) |
| POST /reconciliation-exceptions/{exceptionId}/resolutions | payments | finance.payment.match | I | A | [core-staff-2.md](contracts/core-staff-2.md) |
| POST /bank-transfer-matches | payments | finance.payment.match | I | A | [core-staff-2.md](contracts/core-staff-2.md) |
| POST /provider-settlements | payments | finance.payment.match | I | A | [core-staff-2.md](contracts/core-staff-2.md) |
| GET /payment-health | payments | finance.view |  | A | [core-staff-2.md](contracts/core-staff-2.md) |
| GET /refund-reserve | payments | finance.view |  | A | [core-staff-2.md](contracts/core-staff-2.md) |
| GET /journal-entries | ledger | finance.view |  | 0 | [core-staff-2.md](contracts/core-staff-2.md) |
| GET /journal-entries/{entryId} | ledger | finance.view |  | 0 | [core-staff-2.md](contracts/core-staff-2.md) |
| GET /ledger-periods | ledger | finance.view |  | 0 | [core-staff-2.md](contracts/core-staff-2.md) |
| POST /period-locks | ledger | finance.period.lock | I | A | [core-staff-2.md](contracts/core-staff-2.md) |
| GET /exports/journals | ledger | finance.export |  | A | [core-staff-2.md](contracts/core-staff-2.md) |
| GET /ledger-invariants | ledger | finance.view |  | 0 | [core-staff-2.md](contracts/core-staff-2.md) |
| GET /trial-balance | ledger | finance.view |  | B | [core-staff-2.md](contracts/core-staff-2.md) |
| GET /fiscal-documents | invoicing | finance.fiscal |  | 0 | [core-staff-2.md](contracts/core-staff-2.md) |
| GET /fiscal-documents/{documentId} | invoicing | finance.fiscal |  | 0 | [core-staff-2.md](contracts/core-staff-2.md) |
| POST /fiscal-documents/{documentId}/retry | invoicing | finance.fiscal | I | 0 | [core-staff-2.md](contracts/core-staff-2.md) |
| POST /fiscal-documents/{documentId}/cancellations | invoicing | finance.fiscal | I | A | [core-staff-2.md](contracts/core-staff-2.md) |
| POST /fiscal-documents/{documentId}/manual-registrations | invoicing | finance.fiscal | I | A | [core-staff-2.md](contracts/core-staff-2.md) |
| GET /fiscal-reconciliation | invoicing | finance.fiscal |  | A | [core-staff-2.md](contracts/core-staff-2.md) |
| POST /creators | creators | creators.manage | I | A | [core-ops.md](contracts/core-ops.md) |
| GET /staff/creators | creators | creators.manage |  | A | [core-ops.md](contracts/core-ops.md) |
| PATCH /creators/{creatorId} | creators | creators.manage | I | A | [core-ops.md](contracts/core-ops.md) |
| POST /creators/{creatorId}/transitions | creators | creators.manage | I | A | [core-ops.md](contracts/core-ops.md) |
| POST /creators/{creatorId}/licences | creators | creators.manage | I | A | [core-ops.md](contracts/core-ops.md) |
| POST /looks | creators | creators.look.edit | I | A | [core-ops.md](contracts/core-ops.md) |
| PATCH /looks/{lookId} | creators | creators.look.edit | I | A | [core-ops.md](contracts/core-ops.md) |
| GET /staff/looks | creators | creators.look.edit |  | A | [core-ops.md](contracts/core-ops.md) |
| POST /looks/{lookId}/creator-approvals | creators | creators.look.edit | I | A | [core-ops.md](contracts/core-ops.md) |
| POST /looks/{lookId}/publication | creators | creators.look.publish | I | A | [core-ops.md](contracts/core-ops.md) |
| PUT /creators/{creatorId}/closet | creators | creators.manage | I | A | [core-ops.md](contracts/core-ops.md) |
| POST /pages | content | content.edit | I | A | [core-ops.md](contracts/core-ops.md) |
| GET /staff/pages | content | content.edit |  | A | [core-ops.md](contracts/core-ops.md) |
| PUT /pages/{pageId}/blocks | content | content.edit | I | A | [core-ops.md](contracts/core-ops.md) |
| POST /pages/{pageId}/previews | content | content.edit | I | A | [core-ops.md](contracts/core-ops.md) |
| POST /pages/{pageId}/publication | content | content.publish | I | A | [core-ops.md](contracts/core-ops.md) |
| PUT /campaign-slots/{slotKey} | content | content.publish | I | A | [core-ops.md](contracts/core-ops.md) |
| GET /staff/support-cases | support | support.case |  | A | [core-ops.md](contracts/core-ops.md) |
| GET /staff/support-cases/{caseId} | support | support.case |  | A | [core-ops.md](contracts/core-ops.md) |
| PATCH /staff/support-cases/{caseId} | support | support.case | I | A | [core-ops.md](contracts/core-ops.md) |
| POST /staff/support-cases/{caseId}/notes | support | support.case | I | A | [core-ops.md](contracts/core-ops.md) |
| POST /staff/support-cases/{caseId}/macros | support | support.case | I | A | [core-ops.md](contracts/core-ops.md) |
| POST /customer-lookups | support | support.case | I | A | [core-ops.md](contracts/core-ops.md) |
| POST /view-as-sessions | support | support.view_as | I | A | [core-ops.md](contracts/core-ops.md) |
| GET /search-zero-results | search | search.synonyms.edit |  | A | [core-ops.md](contracts/core-ops.md) |
| PUT /search-synonyms | search | search.synonyms.edit | I | A | [core-ops.md](contracts/core-ops.md) |
| POST /search-reindexes | search | search.reindex | I | A | [core-ops.md](contracts/core-ops.md) |
| GET /dashboards/{dashboardKey} | analytics-events | analytics.view |  | A | [core-ops.md](contracts/core-ops.md) |
| GET /deliveries | delivery | delivery.manage |  | A | [core-ops.md](contracts/core-ops.md) |
| POST /deliveries/{deliveryId}/events | delivery | delivery.manage | I | A | [core-ops.md](contracts/core-ops.md) |
| POST /deliveries/{deliveryId}/confirmation-overrides | delivery | delivery.manage | I | 0 | [core-ops.md](contracts/core-ops.md) |
| GET /delivery-zones | delivery | delivery.manage |  | A | [core-ops.md](contracts/core-ops.md) |
| PUT /delivery-zones/{zoneId} | delivery | delivery.manage | I | A | [core-ops.md](contracts/core-ops.md) |
| GET /delivery-partner-scorecards | delivery | delivery.manage |  | A | [core-ops.md](contracts/core-ops.md) |
