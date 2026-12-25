# Event schemas

Payload (`data`) of every event in [EVENTS.md](EVENTS.md). The envelope, delivery semantics and naming rules are in that file; this file defines what each `data` object contains. `tools/check_docs.py` fails when an event in the catalogue has no schema here, when a module `Publishes:` line names an event that is not here, or when a consumed event has no publisher.

## Contents

- [Rules](#rules)
- [Line shapes (`object\[\]` fields)](#line-shapes-object-fields)
- [Worked examples](#worked-examples)
- [Schemas](#schemas)

## Rules
- **No personal data.** Ids, codes, enums, counts and money only. A recipient's phone number, email, name and address never appear in an event; `customerId` and `recipientRef` are pseudonymous ids. The generator that writes this file rejects field names that look like personal data.
- **Additive only.** A new optional field is allowed in the same `schemaVersion`. Removing a field, changing a type or making an optional field required needs a new `schemaVersion`, published alongside the old one until every consumer has moved.
- **Types.** `uuid` is a UUIDv7 string; `ts` is an RFC 3339 UTC timestamp; `date` is `YYYY-MM-DD`; `money` is `{"amountMinor": 125000, "currency": "ETB"}`; `enum(...)` is UPPER_SNAKE_CASE; `T[]` is an array; a trailing `?` marks a field that may be absent (never `null`); an event with no fields says `(none)`. `object[]` lines are given in the line shapes below.
- **Ids follow ADR-0028.** `productId`, `variantId` and `offerId` only; the older physical column names never appear in a payload.
- **Names (ADR-0030).** Envelope and payload keys are camelCase. Event types are lowercase and dotted (`order.approved`). The envelope's entity type is a lowercase snake_case label that matches the owning table (`order_line`). Enum values are UPPER_SNAKE_CASE.
- **Entity version.** The envelope's `entity.version` orders events per entity; the payload does not repeat it.
- **Stage.** The stage when the event first exists. Producers of a later stage must not publish earlier.

## Line shapes (`object[]` fields)
| Used in | Shape |
|---|---|
| reservation.created | `{offerId: uuid, quantity: int}` |
| return.inspected | `{returnLineId: uuid, orderLineId: uuid, offerId: uuid, received: bool, grade: enum(A,B,C,D)?, refund: money}` (`grade` is absent when `received` is false) |
| purchase.received, receipt.created | `{purchaseLineId: uuid?, offerId: uuid?, expectedQuantity: int, countedQuantity: int}` (`offerId` is absent for an unidentified item, PUR-007) |
| landed_cost.finalised | `{purchaseLineId: uuid, offerId: uuid, unitCost: money}` |
| transfer.dispatched | `{offerId: uuid, quantity: int}` |
| transfer.received | `{offerId: uuid, dispatchedQuantity: int, receivedQuantity: int}` |

## Worked examples
`order.approved` (full envelope):
```json
{
  "eventId": "0193f5a2-7c41-7b3e-9a10-5d2f8e6c1a04",
  "type": "order.approved",
  "schemaVersion": 1,
  "occurredAt": "2026-12-03T10:15:42Z",
  "marketId": "ET-AA",
  "entity": { "type": "order", "id": "0193f5a2-7c0e-7a52-8e4b-2b9d6f3c7e11", "version": 3 },
  "actor": { "type": "system", "id": null },
  "traceId": "4bf92f3577b34da6a3ce929d0e0e4736",
  "data": {
    "orderId": "0193f5a2-7c0e-7a52-8e4b-2b9d6f3c7e11",
    "customerId": "0193f5a1-0f3d-7d90-b1c2-4e7a9d8b6c25",
    "total": { "amountMinor": 345000, "currency": "ETB" },
    "paymentIntentId": "0193f5a2-6a11-7c0a-8d33-9f1e2b4c5d66"
  }
}
```
`line.delivered` data:
```json
{
  "orderId": "0193f5a2-7c0e-7a52-8e4b-2b9d6f3c7e11",
  "orderLineId": "0193f5a2-7c10-7f01-a2b3-c4d5e6f70811",
  "offerId": "0193f400-1111-7222-8333-944455566677",
  "variantId": "0193f400-0a0a-7b0b-8c0c-9d0d0e0e0f0f",
  "productId": "0193f400-0001-7002-8003-900400050006",
  "customerId": "0193f5a1-0f3d-7d90-b1c2-4e7a9d8b6c25",
  "net": { "amountMinor": 300000, "currency": "ETB" },
  "vat": { "amountMinor": 45000, "currency": "ETB" },
  "deliveredAt": "2026-12-05T14:02:10Z"
}
```
`stock.changed` data: `{"offerId": "...", "variantId": "...", "available": 3, "previousAvailable": 5}`.

## Schemas

### identity
| Event | Entity | Stage | `data` fields |
|---|---|---|---|
| user.registered | customer | [0] | `customerId`: uuid; `registeredVia`: enum(OTP,STAFF); `marketingConsent`: bool |
| login.flagged | customer | [A] | `customerId`: uuid; `reason`: enum(NEW_DEVICE,OTP_VELOCITY,IMPOSSIBLE_TRAVEL,MANY_FAILURES); `deviceId`: uuid (optional) |
| device.bound | device | [0] | `deviceId`: uuid; `customerId`: uuid; `platform`: enum(IOS,ANDROID,WEB) |
| privacy.request_completed | privacy_request | [A] | `requestId`: uuid; `customerId`: uuid; `kind`: enum(ACCESS,EXPORT,CORRECTION,DELETION,OBJECTION); `outcome`: enum(COMPLETED,REJECTED) |
| consent.changed | customer | [C] | `customerId`: uuid; `purpose`: enum(ANALYTICS,PERSONALISATION); `granted`: bool; `wordingVersion`: text |

### permissions
| Event | Entity | Stage | `data` fields |
|---|---|---|---|
| approval.requested | approval | [0] | `approvalId`: uuid; `action`: text; `requestedBy`: uuid; `requiredPermission`: text |
| approval.decided | approval | [0] | `approvalId`: uuid; `decision`: enum(APPROVED,REJECTED); `decidedBy`: uuid |
| approval.executed | approval | [0] | `approvalId`: uuid; `action`: text; `outcome`: enum(SUCCEEDED,FAILED) |

### catalogue
| Event | Entity | Stage | `data` fields |
|---|---|---|---|
| catalogue.changed | product | [0] | `productId`: uuid; `variantId`: uuid (optional); `change`: enum(CREATED,UPDATED,ACTIVATED,HIDDEN,RETIRED); `fields`: text[] |

### pricing
| Event | Entity | Stage | `data` fields |
|---|---|---|---|
| price.changed | variant | [0] | `variantId`: uuid; `productId`: uuid; `price`: money; `compareAt`: money (optional); `effectiveAt`: ts |

### media
| Event | Entity | Stage | `data` fields |
|---|---|---|---|
| media.ready | variant | [A] | `variantId`: uuid; `assetIds`: uuid[] |
| media.rejected | asset | [A] | `assetId`: uuid; `reasonCode`: text |

### inventory
| Event | Entity | Stage | `data` fields |
|---|---|---|---|
| stock.changed | offer | [0] | `offerId`: uuid; `variantId`: uuid; `available`: int; `previousAvailable`: int |
| stock.count_requested | location | [A] | `locationId`: uuid; `offerIds`: uuid[]; `reason`: enum(CYCLE,DISCREPANCY,AUDIT) |
| reservation.created | reservation | [0] | `reservationId`: uuid; `checkoutId`: uuid; `lines`: object[]; `expiresAt`: ts |
| reservation.expired | reservation | [0] | `reservationId`: uuid; `checkoutId`: uuid |
| reservation.converted | reservation | [0] | `reservationId`: uuid; `orderId`: uuid |

### checkout
| Event | Entity | Stage | `data` fields |
|---|---|---|---|
| checkout.started | checkout | [0] | `checkoutId`: uuid; `customerId`: uuid; `total`: money; `lineCount`: int |

### orders
| Event | Entity | Stage | `data` fields |
|---|---|---|---|
| order.placed | order | [0] | `orderId`: uuid; `customerId`: uuid; `total`: money; `lineCount`: int; `deliveryZoneKey`: text; `promotionIds`: uuid[] |
| order.approved | order | [0] | `orderId`: uuid; `customerId`: uuid; `total`: money; `paymentIntentId`: uuid |
| order.cancelled | order | [0] | `orderId`: uuid; `reasonCode`: text; `cancelledBy`: enum(CUSTOMER,STAFF,SYSTEM); `paid`: bool |
| order.expired | order | [0] | `orderId`: uuid |
| line.picked | order_line | [0] | `orderId`: uuid; `orderLineId`: uuid; `offerId`: uuid |
| line.packed | order_line | [0] | `orderId`: uuid; `orderLineId`: uuid; `offerId`: uuid; `deliveryId`: uuid (optional) |
| line.shipped | order_line | [0] | `orderId`: uuid; `orderLineId`: uuid; `offerId`: uuid; `deliveryId`: uuid |
| line.delivered | order_line | [0] | `orderId`: uuid; `orderLineId`: uuid; `offerId`: uuid; `variantId`: uuid; `productId`: uuid; `customerId`: uuid; `net`: money; `vat`: money; `deliveredAt`: ts |

### payments
| Event | Entity | Stage | `data` fields |
|---|---|---|---|
| payment.intent_created | payment_intent | [0] | `intentId`: uuid; `orderId`: uuid; `provider`: text; `amount`: money |
| payment.requires_action | payment_intent | [0] | `intentId`: uuid; `orderId`: uuid; `action`: enum(REDIRECT,POLL) |
| payment.succeeded | payment_intent | [0] | `intentId`: uuid; `orderId`: uuid; `provider`: text; `amount`: money; `verifiedAt`: ts |
| payment.failed | payment_intent | [0] | `intentId`: uuid; `orderId`: uuid; `provider`: text; `failureCode`: text |
| payment.expired | payment_intent | [0] | `intentId`: uuid; `orderId`: uuid |
| payment.unknown | payment_intent | [0] | `intentId`: uuid; `orderId`: uuid; `nextVerifyAt`: ts |
| payment.late_success | payment_intent | [0] | `intentId`: uuid; `orderId`: uuid; `amount`: money |
| refund.requested | refund | [0] | `refundId`: uuid; `orderId`: uuid; `amount`: money; `reasonCode`: text |
| refund.approved | refund | [0] | `refundId`: uuid; `orderId`: uuid; `amount`: money; `approvedBy`: uuid (optional) |
| refund.submitted | refund | [0] | `refundId`: uuid; `intentId`: uuid; `provider`: text |
| refund.succeeded | refund | [0] | `refundId`: uuid; `orderId`: uuid; `intentId`: uuid; `amount`: money; `tender`: enum(PROVIDER,STORED_VALUE) |
| refund.failed | refund | [0] | `refundId`: uuid; `orderId`: uuid; `failureCode`: text |
| refund.manual_required | refund | [0] | `refundId`: uuid; `orderId`: uuid; `amount`: money; `method`: enum(MOBILE_MONEY) |

### ledger
| Event | Entity | Stage | `data` fields |
|---|---|---|---|
| journal.posted | journal_entry | [0] | `entryId`: uuid; `eventType`: text; `sourceRef`: text; `periodId`: uuid; `total`: money |

### invoicing
| Event | Entity | Stage | `data` fields |
|---|---|---|---|
| invoice.issued | invoice | [0] | `invoiceId`: uuid; `orderId`: uuid; `number`: text; `total`: money |
| invoice.registered | invoice | [0] | `invoiceId`: uuid; `orderId`: uuid; `registrationRef`: text |
| invoice.rejected | invoice | [0] | `invoiceId`: uuid; `orderId`: uuid; `rejectionCode`: text |
| creditnote.registered | credit_note | [0] | `creditNoteId`: uuid; `invoiceId`: uuid; `refundId`: uuid; `total`: money |

### delivery
| Event | Entity | Stage | `data` fields |
|---|---|---|---|
| delivery.status_changed | delivery | [0] | `deliveryId`: uuid; `orderId`: uuid; `status`: text; `previousStatus`: text |
| delivery.failed | delivery | [0] | `deliveryId`: uuid; `orderId`: uuid; `attempt`: int; `reasonCode`: text |
| delivery.code_confirmed | delivery | [0] | `deliveryId`: uuid; `orderId`: uuid; `source`: enum(PARTNER,RIDER_SCAN,STAFF) |

### returns
| Event | Entity | Stage | `data` fields |
|---|---|---|---|
| return.requested | return_case | [A] | `returnId`: uuid; `orderId`: uuid; `customerId`: uuid; `reasonCode`: text; `lineCount`: int |
| return.received | return_case | [A] | `returnId`: uuid; `orderId`: uuid; `lineIds`: uuid[] |
| return.inspected | return_case | [A] | `returnId`: uuid; `orderId`: uuid; `lines`: object[]; `refundTotal`: money |

### purchasing
| Event | Entity | Stage | `data` fields |
|---|---|---|---|
| purchase.received | purchase | [A] | `purchaseId`: uuid; `parcelId`: uuid (optional); `lines`: object[] |
| landed_cost.finalised | parcel | [A] | `parcelId`: uuid; `lines`: object[]; `total`: money |

### receiving-qc
| Event | Entity | Stage | `data` fields |
|---|---|---|---|
| receipt.created | receipt | [A] | `receiptId`: uuid; `parcelId`: uuid (optional); `lines`: object[] |
| batch.accepted | stock_batch | [A] | `batchId`: uuid; `offerId`: uuid; `quantity`: int; `grade`: enum(A,B); `unitCost`: money (optional) |
| batch.rejected | stock_batch | [A] | `batchId`: uuid; `offerId`: uuid; `quantity`: int; `decision`: enum(REJECTED,REWORK,HOLD) |
| nonconformance.opened | nonconformance | [A] | `nonconformanceId`: uuid; `batchId`: uuid; `defectClass`: enum(CRITICAL,MAJOR,MINOR) |

### creators
| Event | Entity | Stage | `data` fields |
|---|---|---|---|
| look.published | look | [A] | `lookId`: uuid; `creatorId`: uuid; `variantIds`: uuid[]; `assetIds`: uuid[] |
| look.unpublished | look | [A] | `lookId`: uuid; `creatorId`: uuid; `reason`: enum(STAFF,ARCHIVED,NO_AVAILABLE_ITEM,LICENCE_ENDED) |

### attribution
| Event | Entity | Stage | `data` fields |
|---|---|---|---|
| touch.recorded | touch | [A] | `touchId`: uuid; `creatorId`: uuid; `lookId`: uuid (optional); `source`: enum(LOOK,CREATOR_PAGE,CODE,LINK); `campaignId`: uuid (optional) |
| order.attributed | order | [A] | `orderId`: uuid; `creatorId`: uuid; `method`: enum(LAST_TOUCH,CODE); `campaignId`: uuid (optional) |
| commission.accrued | commission_entry | [B] | `entryId`: uuid; `creatorId`: uuid; `orderLineId`: uuid; `amount`: money; `payableAt`: ts |
| commission.reversed | commission_entry | [B] | `entryId`: uuid; `creatorId`: uuid; `amount`: money; `reason`: enum(RETURN,CLAWBACK,SELF_PURCHASE) |
| statement.issued | statement | [B] | `statementId`: uuid; `creatorId`: uuid; `net`: money; `periodStart`: date; `periodEnd`: date |
| payout.paid | payout | [B] | `payoutId`: uuid; `batchId`: uuid; `creatorId`: uuid; `amount`: money |

### stored-value
| Event | Entity | Stage | `data` fields |
|---|---|---|---|
| storedvalue.issued | account | [B] | `accountId`: uuid; `kind`: enum(GIFT_CARD,STORE_CREDIT); `amount`: money; `sourceOrderId`: uuid (optional) |
| storedvalue.redeemed | account | [B] | `accountId`: uuid; `orderId`: uuid; `amount`: money; `remaining`: money |
| storedvalue.expired | account | [B] | `accountId`: uuid; `amount`: money |
| loyalty.accrued | loyalty_entry | [E] | `customerId`: uuid; `points`: int; `orderId`: uuid; `programVersion`: int |
| loyalty.expired | loyalty_entry | [E] | `customerId`: uuid; `points`: int; `programVersion`: int |

### content
| Event | Entity | Stage | `data` fields |
|---|---|---|---|
| content.published | page | [A] | `pageId`: uuid; `slug`: text; `versionNo`: int |

### support
| Event | Entity | Stage | `data` fields |
|---|---|---|---|
| case.opened | case | [A] | `caseId`: uuid; `channel`: text; `category`: text; `orderId`: uuid (optional) |
| case.resolved | case | [A] | `caseId`: uuid; `customerId`: uuid (optional); `resolutionCode`: text |

### risk
| Event | Entity | Stage | `data` fields |
|---|---|---|---|
| risk.decision | decision | [A] | `decisionId`: uuid; `subjectType`: enum(CHECKOUT,PAYMENT,RETURN,LOGIN); `subjectId`: uuid; `outcome`: enum(ALLOW,STEP_UP,REVIEW,BLOCK); `ruleKey`: text (optional); `dryRun`: bool |

### config
| Event | Entity | Stage | `data` fields |
|---|---|---|---|
| config.changed | config_key | [0] | `key`: text; `version`: int |
| site.switched | site | [E] | `fromSite`: text; `toSite`: text; `switchoverId`: uuid |

### warehouse
| Event | Entity | Stage | `data` fields |
|---|---|---|---|
| scan.recorded | scan | [A] | `scanId`: uuid; `taskId`: uuid (optional); `taskKind`: text; `barcodeKind`: enum(OFFER,LOCATION,ORDER,PARCEL); `result`: enum(OK,WRONG_ITEM,UNKNOWN_BARCODE,DUPLICATE); `refId`: uuid (optional) |
| transfer.dispatched | transfer | [E] | `transferId`: uuid; `fromLocationId`: uuid; `toLocationId`: uuid; `lines`: object[] |
| transfer.received | transfer | [E] | `transferId`: uuid; `lines`: object[]; `exception`: bool |

### reviews
| Event | Entity | Stage | `data` fields |
|---|---|---|---|
| review.published | review | [C] | `reviewId`: uuid; `productId`: uuid; `rating`: int |
| review.rejected | review | [C] | `reviewId`: uuid; `customerId`: uuid; `reasonCode`: text |

### fit
| Event | Entity | Stage | `data` fields |
|---|---|---|---|
| fit.summary_changed | fit_summary | [C] | `productId`: uuid; `offerId`: uuid; `runs`: enum(SMALL,TRUE_TO_SIZE,LARGE,INSUFFICIENT_DATA) |

### notifications
| Event | Entity | Stage | `data` fields |
|---|---|---|---|
| notification.sent | delivery_log | [A] | `logId`: uuid; `templateKey`: text; `channel`: enum(SMS,EMAIL,PUSH,IN_APP); `recipientRef`: uuid |
| notification.failed | delivery_log | [A] | `logId`: uuid; `templateKey`: text; `channel`: enum(SMS,EMAIL,PUSH,IN_APP); `failureCode`: text |

### promotions
| Event | Entity | Stage | `data` fields |
|---|---|---|---|
| promotion.applied | promotion_usage | [A] | `promotionId`: uuid; `checkoutId`: uuid; `codeId`: uuid (optional); `discount`: money |

### search
| Event | Entity | Stage | `data` fields |
|---|---|---|---|
| index.updated | search_document | [A] | `productId`: uuid; `operation`: enum(UPSERT,DELETE) |
