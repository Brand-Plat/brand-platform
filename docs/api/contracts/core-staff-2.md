# API contracts: Core staff routes: purchasing, receiving and QC, orders, refunds, payments, ledger, invoicing

Conventions, field types and the rules every route here obeys are in [README.md](README.md). This file is the only place these routes are defined; [../API_SURFACE.md](../API_SURFACE.md) lists them.

## Contents

- [`POST /purchases`: createPurchase](#post-purchases-createpurchase)
- [`GET /purchases`: listPurchases](#get-purchases-listpurchases)
- [`GET /purchases/{purchaseId}`: getPurchase](#get-purchasespurchaseid-getpurchase)
- [`PATCH /purchases/{purchaseId}`: updatePurchase](#patch-purchasespurchaseid-updatepurchase)
- [`POST /purchases/{purchaseId}/transitions`: transitionPurchase](#post-purchasespurchaseidtransitions-transitionpurchase)
- [`POST /purchases/{purchaseId}/attachments`: createPurchaseAttachment](#post-purchasespurchaseidattachments-createpurchaseattachment)
- [`POST /purchases/{purchaseId}/attachments/{attachmentId}/completion`: completePurchaseAttachment](#post-purchasespurchaseidattachmentsattachmentidcompletion-completepurchaseattachment)
- [`POST /inbound-parcels`: createInboundParcel](#post-inbound-parcels-createinboundparcel)
- [`GET /inbound-parcels`: listInboundParcels](#get-inbound-parcels-listinboundparcels)
- [`GET /inbound-parcels/{parcelId}`: getInboundParcel](#get-inbound-parcelsparcelid-getinboundparcel)
- [`PATCH /inbound-parcels/{parcelId}`: updateInboundParcel](#patch-inbound-parcelsparcelid-updateinboundparcel)
- [`POST /inbound-parcels/{parcelId}/costs`: addInboundCost](#post-inbound-parcelsparcelidcosts-addinboundcost)
- [`POST /inbound-parcels/{parcelId}/landed-cost-finalisations`: finaliseLandedCost](#post-inbound-parcelsparcelidlanded-cost-finalisations-finaliselandedcost)
- [`POST /purchase-claims`: createPurchaseClaim](#post-purchase-claims-createpurchaseclaim)
- [`PATCH /purchase-claims/{claimId}`: updatePurchaseClaim](#patch-purchase-claimsclaimid-updatepurchaseclaim)
- [`POST /receipts`: createReceipt](#post-receipts-createreceipt)
- [`GET /receipts`: listReceipts](#get-receipts-listreceipts)
- [`GET /batches`: listStockBatches](#get-batches-liststockbatches)
- [`POST /inspections`: createInspection](#post-inspections-createinspection)
- [`POST /batches/{batchId}/decisions`: decideBatch](#post-batchesbatchiddecisions-decidebatch)
- [`GET /sampling-plans`: listSamplingPlans](#get-sampling-plans-listsamplingplans)
- [`PUT /sampling-plans/{planId}`: setSamplingPlan](#put-sampling-plansplanid-setsamplingplan)
- [`GET /nonconformances`: listNonconformances](#get-nonconformances-listnonconformances)
- [`POST /nonconformances/{nonconformanceId}/closure`: closeNonconformance](#post-nonconformancesnonconformanceidclosure-closenonconformance)
- [`GET /staff/orders`: listStaffOrders](#get-stafforders-liststafforders)
- [`GET /staff/orders/{orderId}`: getStaffOrder](#get-staffordersorderid-getstafforder)
- [`POST /staff/orders/{orderId}/interventions`: createOrderIntervention](#post-staffordersorderidinterventions-createorderintervention)
- [`GET /order-exceptions`: listOrderExceptions](#get-order-exceptions-listorderexceptions)
- [`POST /refunds`: createRefund](#post-refunds-createrefund)
- [`GET /refunds`: listRefunds](#get-refunds-listrefunds)
- [`GET /refunds/{refundId}`: getRefund](#get-refundsrefundid-getrefund)
- [`GET /reconciliation-exceptions`: listReconciliationExceptions](#get-reconciliation-exceptions-listreconciliationexceptions)
- [`POST /reconciliation-exceptions/{exceptionId}/resolutions`: resolveReconciliationException](#post-reconciliation-exceptionsexceptionidresolutions-resolvereconciliationexception)
- [`POST /bank-transfer-matches`: matchBankTransfer](#post-bank-transfer-matches-matchbanktransfer)
- [`POST /provider-settlements`: importProviderSettlement](#post-provider-settlements-importprovidersettlement)
- [`GET /payment-health`: getPaymentHealth](#get-payment-health-getpaymenthealth)
- [`GET /refund-reserve`: getRefundReserve](#get-refund-reserve-getrefundreserve)
- [`GET /journal-entries`: listJournalEntries](#get-journal-entries-listjournalentries)
- [`GET /journal-entries/{entryId}`: getJournalEntry](#get-journal-entriesentryid-getjournalentry)
- [`GET /ledger-periods`: listLedgerPeriods](#get-ledger-periods-listledgerperiods)
- [`POST /period-locks`: lockPeriod](#post-period-locks-lockperiod)
- [`GET /exports/journals`: exportJournals](#get-exportsjournals-exportjournals)
- [`GET /ledger-invariants`: getLedgerInvariants](#get-ledger-invariants-getledgerinvariants)
- [`GET /trial-balance`: getTrialBalance](#get-trial-balance-gettrialbalance)
- [`GET /fiscal-documents`: listFiscalDocuments](#get-fiscal-documents-listfiscaldocuments)
- [`GET /fiscal-documents/{documentId}`: getFiscalDocument](#get-fiscal-documentsdocumentid-getfiscaldocument)
- [`POST /fiscal-documents/{documentId}/retry`: retryFiscalDocument](#post-fiscal-documentsdocumentidretry-retryfiscaldocument)
- [`POST /fiscal-documents/{documentId}/cancellations`: requestFiscalCancellation](#post-fiscal-documentsdocumentidcancellations-requestfiscalcancellation)
- [`POST /fiscal-documents/{documentId}/manual-registrations`: recordManualFiscalRegistration](#post-fiscal-documentsdocumentidmanual-registrations-recordmanualfiscalregistration)
- [`GET /fiscal-reconciliation`: getFiscalReconciliation](#get-fiscal-reconciliation-getfiscalreconciliation)

### `POST /purchases`: createPurchase

Stage [A] · module `purchasing` · auth: staff session, permission `purchasing.manage` · `Idempotency-Key` required · success `201` · requirements PUR-001

Record a manual purchase: seller (free text), order reference, date, lines and the exchange rate in micro-units. Cost in santim is `round_half_up(quantity x unitPriceForeignMinor x rate / 1,000,000)` per line (PUR-001).

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `seller` | string | yes |  |
| `sellerOrderRef` | string | no |  |
| `foreignCurrency` | string | yes | ISO 4217 |
| `exchangeRateMicro` | int | yes | Greater than 0 |
| `paymentMethodNote` | string | no |  |
| `orderedOn` | string | no | YYYY-MM-DD |
| `lines` | array<object> | yes | `variantId` or `freeDescription`, `offerId` or `sizeRun`, `quantity`, `unitPriceForeignMinor` |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `purchaseId` | id | yes |  |
| `reference` | string | yes |  |
| `status` | enum(PLANNED) | yes |  |
| `costEtb` | money | yes |  |

**Errors:** `VALIDATION_FAILED`

**Example request**

```json
{
  "seller": "Guangzhou Shirt Co",
  "foreignCurrency": "USD",
  "exchangeRateMicro": 1150000000,
  "lines": [
    {
      "variantId": "0193f400-0a0a-7b0b-8c0c-9d0d0e0e0f0f",
      "offerId": "0193f400-1111-7222-8333-944455566677",
      "quantity": 10,
      "unitPriceForeignMinor": 1250
    }
  ]
}
```

**Example response**

```json
{
  "purchaseId": "0193f800-0000-7a00-8b00-c0d0e0f01400",
  "reference": "PUR-2026-0042",
  "status": "PLANNED",
  "costEtb": {
    "amountMinor": 14375,
    "currency": "ETB"
  }
}
```

### `GET /purchases`: listPurchases

Stage [A] · module `purchasing` · auth: staff session, permission `purchasing.manage` · no idempotency key · success `200` · requirements PUR-001

Purchases with status.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `status` | enum(PLANNED,ORDERED,PAID,DISPATCHED_BY_SELLER,IN_TRANSIT,ARRIVED,PARTIALLY_RECEIVED,RECEIVED,CLOSED,CANCELLED,DISPUTED) | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `purchaseId`, `reference`, `seller`, `status`, `orderedOn`, `costEtb` |
| `nextCursor` | string\|null | yes |  |

### `GET /purchases/{purchaseId}`: getPurchase

Stage [A] · module `purchasing` · auth: staff session, permission `purchasing.manage` · no idempotency key · success `200` · requirements PUR-001, PUR-004

One purchase with lines, attachments, parcels, claims and allocated costs.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `purchaseId` | id | yes |  |
| `reference` | string | yes |  |
| `status` | string | yes |  |
| `seller` | string | yes |  |
| `lines` | array<object> | yes |  |
| `attachments` | array<object> | yes |  |
| `parcels` | array<object> | yes |  |
| `claims` | array<object> | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`

### `PATCH /purchases/{purchaseId}`: updatePurchase

Stage [A] · module `purchasing` · auth: staff session, permission `purchasing.manage` · `Idempotency-Key` required · success `200` · requirements PUR-001

Edit header fields and lines while the purchase is PLANNED or ORDERED.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `seller` | string | no |  |
| `sellerOrderRef` | string | no |  |
| `exchangeRateMicro` | int | no |  |
| `paymentMethodNote` | string | no |  |
| `lines` | array<object> | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `purchaseId` | id | yes |  |
| `costEtb` | money | yes |  |

**Errors:** `STATE_INVALID_TRANSITION`, `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `POST /purchases/{purchaseId}/transitions`: transitionPurchase

Stage [A] · module `purchasing` · auth: staff session, permission `purchasing.manage` · `Idempotency-Key` required · success `200` · requirements PUR-002

Move along the purchase machine (STATE_MACHINES.md section 10). Illegal moves return `STATE_INVALID_TRANSITION`.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `to` | enum(ORDERED,PAID,DISPATCHED_BY_SELLER,IN_TRANSIT,ARRIVED,CLOSED,CANCELLED,DISPUTED) | yes |  |
| `note` | string | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `purchaseId` | id | yes |  |
| `status` | string | yes |  |

**Errors:** `STATE_INVALID_TRANSITION`, `RESOURCE_NOT_FOUND`

### `POST /purchases/{purchaseId}/attachments`: createPurchaseAttachment

Stage [A] · module `purchasing` · auth: staff session, permission `purchasing.manage` · `Idempotency-Key` required · success `201` · requirements PUR-003

Reserve a private upload for an invoice photo, chat screenshot, payment proof or packing list. Bytes go straight to the private bucket through the `ObjectStore` seam; the attachment is readable only with `purchasing.manage`.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `attachmentType` | enum(INVOICE_PHOTO,CHAT_SCREENSHOT,PAYMENT_PROOF,PACKING_LIST,OTHER) | yes |  |
| `fileName` | string | yes |  |
| `mimeType` | string | yes |  |
| `bytes` | int | yes |  |
| `sha256` | string | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `attachmentId` | id | yes |  |
| `uploadUrl` | string | yes |  |
| `uploadHeaders` | object | yes |  |
| `expiresAt` | timestamp | yes |  |

**Errors:** `MEDIA_TYPE_UNSUPPORTED`, `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `POST /purchases/{purchaseId}/attachments/{attachmentId}/completion`: completePurchaseAttachment

Stage [A] · module `purchasing` · auth: staff session, permission `purchasing.manage` · `Idempotency-Key` required · success `200` · requirements PUR-003

Confirm the upload; the server verifies size and hash.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `attachmentId` | id | yes |  |
| `status` | enum(READY) | yes |  |

**Errors:** `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `POST /inbound-parcels`: createInboundParcel

Stage [A] · module `purchasing` · auth: staff session, permission `purchasing.manage` · `Idempotency-Key` required · success `201` · requirements PUR-004

Record a parcel from a carrier or forwarder. One purchase can have many parcels and a parcel can hold several purchases.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `carrier` | string | yes |  |
| `trackingRef` | string | no |  |
| `weightGrams` | int | no |  |
| `volumeCm3` | int | no |  |
| `declaredValueMinor` | int | no |  |
| `expectedOn` | string | no | YYYY-MM-DD |
| `purchaseIds` | array<id> | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `parcelId` | id | yes |  |
| `status` | enum(EXPECTED) | yes |  |

**Errors:** `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `GET /inbound-parcels`: listInboundParcels

Stage [A] · module `purchasing` · auth: staff session, permission `purchasing.manage` · no idempotency key · success `200` · requirements PUR-004

Parcels with status and cleared state.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `status` | enum(EXPECTED,ARRIVED,CLEARED,RECEIVED) | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `parcelId`, `carrier`, `trackingRef`, `status`, `expectedOn`, `purchaseCount` |
| `nextCursor` | string\|null | yes |  |

### `GET /inbound-parcels/{parcelId}`: getInboundParcel

Stage [A] · module `purchasing` · auth: staff session, permission `purchasing.manage` · no idempotency key · success `200` · requirements PUR-004, PUR-005

A parcel with its purchases, typed costs and allocations.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `parcelId` | id | yes |  |
| `status` | string | yes |  |
| `purchases` | array<object> | yes |  |
| `costs` | array<object> | yes | `costId`, `costType`, `amount` (money), `allocationBasis`, `finalised` |
| `allocations` | array<object> | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`

### `PATCH /inbound-parcels/{parcelId}`: updateInboundParcel

Stage [A] · module `purchasing` · auth: staff session, permission `purchasing.manage` · `Idempotency-Key` required · success `200` · requirements PUR-004

Update tracking, weights, status (EXPECTED, ARRIVED, CLEARED).

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `trackingRef` | string | no |  |
| `weightGrams` | int | no |  |
| `volumeCm3` | int | no |  |
| `status` | enum(ARRIVED,CLEARED) | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `parcelId` | id | yes |  |
| `status` | string | yes |  |

**Errors:** `STATE_INVALID_TRANSITION`, `RESOURCE_NOT_FOUND`

### `POST /inbound-parcels/{parcelId}/costs`: addInboundCost

Stage [A] · module `purchasing` · auth: staff session, permission `purchasing.manage` · `Idempotency-Key` required · success `201` · requirements PUR-005

Add a typed inbound cost and allocate it across the parcel's lines by value, weight, volume or quantity. Allocation conserves the amount exactly (largest remainder).

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `costType` | enum(FREIGHT,INSURANCE,DUTY,SURTAX,CLEARING,HANDLING,BANK_CHARGES) | yes |  |
| `amount` | money | yes |  |
| `allocationBasis` | enum(VALUE,WEIGHT,VOLUME,QUANTITY) | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `costId` | id | yes |  |
| `allocations` | array<object> | yes | `purchaseLineId`, `amount` (money) |

**Errors:** `STATE_INVALID_TRANSITION`, `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `POST /inbound-parcels/{parcelId}/landed-cost-finalisations`: finaliseLandedCost

Stage [A] · module `purchasing` · auth: staff session, permission `purchasing.cost.finalise` · `Idempotency-Key` required · success `200` · requirements PUR-006, PUR-009, PUR-010

Finalise landed cost after the parcel is cleared and the last cost is entered. Sets the unit cost on each batch, recalculates weighted average cost, posts to the ledger and publishes `landed_cost.finalised`.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `parcelId` | id | yes |  |
| `lines` | array<object> | yes | `purchaseLineId`, `offerId`, `unitCost` (money) |
| `total` | money | yes |  |

**Errors:** `STATE_INVALID_TRANSITION`, `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `POST /purchase-claims`: createPurchaseClaim

Stage [A] · module `purchasing` · auth: staff session, permission `purchasing.claim` · `Idempotency-Key` required · success `201` · requirements PUR-008

Open a claim against a purchase line (wrong item, short shipment, damage) with evidence and the remedy expected. A short-shipment claim reduces the expected quantity in the receiving view.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `purchaseLineId` | id | yes |  |
| `claimType` | enum(WRONG_ITEM,SHORT_SHIPMENT,DAMAGED) | yes |  |
| `quantity` | int | yes |  |
| `expectedRemedy` | enum(REFUND,REPLACEMENT,CREDIT) | yes |  |
| `evidenceAttachmentIds` | array<id> | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `claimId` | id | yes |  |
| `status` | enum(OPEN) | yes |  |

**Errors:** `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `PATCH /purchase-claims/{claimId}`: updatePurchaseClaim

Stage [A] · module `purchasing` · auth: staff session, permission `purchasing.claim` · `Idempotency-Key` required · success `200` · requirements PUR-008

Record the outcome. Outcomes feed inventory write-offs or credits.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `status` | enum(ACCEPTED,REJECTED,SETTLED) | yes |  |
| `resolutionNote` | string | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `claimId` | id | yes |  |
| `status` | string | yes |  |

**Errors:** `STATE_INVALID_TRANSITION`, `RESOURCE_NOT_FOUND`

### `POST /receipts`: createReceipt

Stage [A] · module `receiving-qc` · auth: staff session, permission `qc.receive` · `Idempotency-Key` required · success `201` · requirements QC-001, QC-002, QC-009

Record what was counted for a parcel. Discrepancies against the expected quantity are recorded and offered as purchase claims. Unidentified items are received into IN_QC with a placeholder and cannot be sold (PUR-007). The client id makes offline replays idempotent (QC-009).

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `clientReceiptId` | id | yes |  |
| `parcelId` | id | no |  |
| `lines` | array<object> | yes | `purchaseLineId` (optional), `offerId` (optional), `countedQuantity`, `placeholderDescription` (when no offerId) |
| `note` | string | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `receiptId` | id | yes |  |
| `batches` | array<object> | yes | `batchId`, `quantity`, `status` |
| `discrepancies` | array<object> | yes | `purchaseLineId`, `expected`, `counted` |

**Errors:** `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

**Example request**

```json
{
  "clientReceiptId": "0193f810-0000-7a00-8b00-c0d0e0f01500",
  "parcelId": "0193f800-1111-7a00-8b00-c0d0e0f01401",
  "lines": [
    {
      "purchaseLineId": "0193f800-2222-7a00-8b00-c0d0e0f01402",
      "offerId": "0193f400-1111-7222-8333-944455566677",
      "countedQuantity": 8
    }
  ]
}
```

**Example response**

```json
{
  "receiptId": "0193f810-1111-7a00-8b00-c0d0e0f01501",
  "batches": [
    {
      "batchId": "0193f810-2222-7a00-8b00-c0d0e0f01502",
      "quantity": 8,
      "status": "IN_QC"
    }
  ],
  "discrepancies": [
    {
      "purchaseLineId": "0193f800-2222-7a00-8b00-c0d0e0f01402",
      "expected": 10,
      "counted": 8
    }
  ]
}
```

### `GET /receipts`: listReceipts

Stage [A] · module `receiving-qc` · auth: staff session, permission `qc.receive` · no idempotency key · success `200` · requirements QC-001

Receipts, newest first.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `parcelId` | id | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `receiptId`, `parcelId`, `receivedAt`, `lineCount`, `discrepancyCount` |
| `nextCursor` | string\|null | yes |  |

### `GET /batches`: listStockBatches

Stage [A] · module `receiving-qc` · auth: staff session, permission `qc.inspect` · no idempotency key · success `200` · requirements QC-002

Batches by status. The sampling plan numbers are not in this response; the inspector sees the sample size only until a result is entered (QC-003).

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `status` | enum(IN_QC,ACCEPTED,ACCEPTED_WITH_CONCESSION,REWORK,HOLD,REJECTED) | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `batchId`, `offerId`, `quantity`, `status`, `sampleSize`, `unitCost` (money or null) |
| `nextCursor` | string\|null | yes |  |

### `POST /inspections`: createInspection

Stage [A] · module `receiving-qc` · auth: staff session, permission `qc.inspect` · `Idempotency-Key` required · success `201` · requirements QC-003, QC-004, QC-009

Record an inspection of a batch: per-sample garment measurements in centimetres against the size chart, defects with class and photo, pass or fail per sample. Replays by `clientInspectionId` return the first record. Returns the proposed decision derived from the sampling plan.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `clientInspectionId` | id | yes |  |
| `batchId` | id | yes |  |
| `samples` | array<object> | yes | `sampleNo`, `measurements` (object of key to centimetres), `defects` (array of `defectClass` CRITICAL/MAJOR/MINOR, `description`, `photoAssetId`), `passed` |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `inspectionId` | id | yes |  |
| `proposedDecision` | enum(ACCEPTED,REWORK,REJECTED,HOLD) | yes |  |
| `sampleSize` | int | yes |  |

**Errors:** `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `POST /batches/{batchId}/decisions`: decideBatch

Stage [A] · module `receiving-qc` · auth: staff session, permission `qc.inspect` · `Idempotency-Key` required · success `200` · requirements QC-005, QC-006, QC-007

Decide the batch: ACCEPTED, REWORK, REJECTED, HOLD or ACCEPTED_WITH_CONCESSION. A concession needs the disclosed defect text and, above `CONCESSION_APPROVAL_THRESHOLD_MINOR`, a second approver with `qc.concession.approve` (returns 202). Acceptance moves stock to available, writes verified measurements and publishes `batch.accepted`.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `decision` | enum(ACCEPTED,REWORK,REJECTED,HOLD,ACCEPTED_WITH_CONCESSION) | yes |  |
| `concessionText` | string | no | Required for ACCEPTED_WITH_CONCESSION |
| `note` | string | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `batchId` | id | yes |  |
| `status` | string | yes |  |
| `stateCode` | enum(APPROVAL_REQUIRED)\|null | yes |  |

**Errors:** `APPROVAL_REQUIRED`, `STATE_INVALID_TRANSITION`, `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `GET /sampling-plans`: listSamplingPlans

Stage [A] · module `receiving-qc` · auth: staff session, permission `qc.concession.approve` · no idempotency key · success `200` · requirements QC-003

Plans with lot-size bands and accept and reject numbers per defect class.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `planId`, `key`, `name`, `bands`, `active` |

### `PUT /sampling-plans/{planId}`: setSamplingPlan

Stage [A] · module `receiving-qc` · auth: staff session, permission `qc.concession.approve` · `Idempotency-Key` required · success `200` · requirements QC-003

Replace a plan's bands. Edits are audited.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `name` | string | yes |  |
| `bands` | array<object> | yes | `lotMin`, `lotMax`, `sampleSize`, `accept`, `reject` |
| `active` | bool | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `planId` | id | yes |  |

**Errors:** `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `GET /nonconformances`: listNonconformances

Stage [A] · module `receiving-qc` · auth: staff session, permission `qc.inspect` · no idempotency key · success `200` · requirements QC-008

Open and closed nonconformances.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `status` | enum(OPEN,CLOSED) | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `nonconformanceId`, `batchId`, `status`, `cause`, `ownerId`, `openedAt` |
| `nextCursor` | string\|null | yes |  |

### `POST /nonconformances/{nonconformanceId}/closure`: closeNonconformance

Stage [A] · module `receiving-qc` · auth: staff session, permission `qc.inspect` · `Idempotency-Key` required · success `200` · requirements QC-008

Close with a note; cause, owner and corrective action are recorded and may link to a purchase claim.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `closingNote` | string | yes |  |
| `cause` | string | no |  |
| `correctiveAction` | string | no |  |
| `purchaseClaimId` | id | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `nonconformanceId` | id | yes |  |
| `status` | enum(CLOSED) | yes |  |

**Errors:** `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `GET /staff/orders`: listStaffOrders

Stage [0] · module `orders` · auth: staff session, permission `orders.view` · no idempotency key · success `200` · requirements ORD-001

Orders for staff with status and filters. The customer is shown by id and masked contact only.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `status` | string | no |  |
| `orderNo` | string | no |  |
| `placedFrom` | timestamp | no |  |
| `placedTo` | timestamp | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `orderId`, `orderNo`, `status`, `placedAt`, `total` (money), `customerId`, `lineCount` |
| `nextCursor` | string\|null | yes |  |

### `GET /staff/orders/{orderId}`: getStaffOrder

Stage [0] · module `orders` · auth: staff session, permission `orders.view` · no idempotency key · success `200` · requirements ORD-001, ORD-003

One order with line status, snapshots, payment state, refunds and the full event history with actor and reason.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `orderId` | id | yes |  |
| `orderNo` | string | yes |  |
| `status` | string | yes |  |
| `lines` | array<object> | yes |  |
| `totals` | object | yes |  |
| `payment` | object | yes |  |
| `refunds` | array<object> | yes |  |
| `events` | array<object> | yes | `eventType`, `occurredAt`, `actorType`, `actorId`, `reasonCode` |

**Errors:** `ORDER_NOT_FOUND`

### `POST /staff/orders/{orderId}/interventions`: createOrderIntervention

Stage [A] · module `orders` · auth: staff session, permission `orders.intervene` · `Idempotency-Key` required · success `200` · requirements ORD-009

Cancel, hold, or change the address before picking. A reason is required and recorded; above thresholds it needs approval. An address change after PICKED is refused.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `action` | enum(CANCEL,HOLD,RELEASE_HOLD,CHANGE_ADDRESS) | yes |  |
| `reasonCode` | string | yes |  |
| `note` | string | no |  |
| `addressId` | id | no | For CHANGE_ADDRESS |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `orderId` | id | yes |  |
| `status` | string | yes |  |
| `stateCode` | enum(APPROVAL_REQUIRED)\|null | yes |  |

**Errors:** `ORDER_CANNOT_CANCEL`, `ORDER_INVALID_TRANSITION`, `APPROVAL_REQUIRED`, `ORDER_NOT_FOUND`

### `GET /order-exceptions`: listOrderExceptions

Stage [A] · module `orders` · auth: staff session, permission `orders.view` · no idempotency key · success `200` · requirements ORD-007

Orders that breach the 30-day execution rule or the 7-day unavailable-goods refund rule.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `kind` | enum(EXECUTION_OVERDUE,UNAVAILABLE_REFUND_OVERDUE) | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `orderId`, `orderLineId`, `kind`, `dueAt`, `ageDays` |
| `nextCursor` | string\|null | yes |  |

### `POST /refunds`: createRefund

Stage [0] · module `payments` · auth: staff session, permission `orders.refund.request` · `Idempotency-Key` required · success `201` · requirements PAY-007

Request a refund of an order or a line. Never above what was captured (database-enforced); manual refunds and refunds above `REFUND_APPROVAL_THRESHOLD_MINOR` create an approval first.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `orderId` | id | yes |  |
| `orderLineId` | id | no |  |
| `amount` | money | yes |  |
| `reasonCode` | string | yes |  |
| `note` | string | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `refundId` | id | yes |  |
| `status` | enum(REQUESTED,PENDING_APPROVAL) | yes |  |
| `stateCode` | enum(APPROVAL_REQUIRED)\|null | yes |  |

**Errors:** `REFUND_EXCEEDS_CAPTURED`, `REFUND_PENDING_APPROVAL`, `APPROVAL_REQUIRED`, `ORDER_NOT_FOUND`, `VALIDATION_FAILED`

**Example request**

```json
{
  "orderId": "0193f5a6-7c0e-7a52-8e4b-2b9d6f3c7e11",
  "orderLineId": "0193f5a2-7c10-7f01-a2b3-c4d5e6f70811",
  "amount": {
    "amountMinor": 345000,
    "currency": "ETB"
  },
  "reasonCode": "CUSTOMER_REQUEST"
}
```

**Example response**

```json
{
  "refundId": "0193f900-0000-7a00-8b00-c0d0e0f01600",
  "status": "PENDING_APPROVAL",
  "stateCode": "APPROVAL_REQUIRED"
}
```

### `GET /refunds`: listRefunds

Stage [0] · module `payments` · auth: staff session, permission `finance.view` · no idempotency key · success `200` · requirements PAY-007

Refunds by status.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `status` | enum(REQUESTED,PENDING_APPROVAL,APPROVED,SUBMITTED,SUCCEEDED,FAILED,MANUAL_REQUIRED,REVERSED) | no |  |
| `orderId` | id | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `refundId`, `orderId`, `amount` (money), `status`, `refundMode`, `createdAt` |
| `nextCursor` | string\|null | yes |  |

### `GET /refunds/{refundId}`: getRefund

Stage [0] · module `payments` · auth: staff session, permission `finance.view` · no idempotency key · success `200` · requirements PAY-007

One refund with its provider reference and approval.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `refundId` | id | yes |  |
| `orderId` | id | yes |  |
| `amount` | money | yes |  |
| `status` | string | yes |  |
| `refundMode` | enum(AUTOMATIC,DELAYED,MANUAL) | yes |  |
| `providerRef` | string\|null | yes |  |
| `approvalId` | id\|null | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`

### `GET /reconciliation-exceptions`: listReconciliationExceptions

Stage [A] · module `payments` · auth: staff session, permission `finance.view` · no idempotency key · success `200` · requirements PAY-010

Exceptions from the daily reconciliation: captured payments with no order, orders with no payment, amount mismatches, unmatched settlements and bank lines.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `status` | enum(OPEN,RESOLVED,WRITTEN_OFF) | no |  |
| `kind` | string | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `exceptionId`, `kind`, `status`, `expected` (money or null), `actual` (money or null), `ownerId`, `dueAt` |
| `nextCursor` | string\|null | yes |  |

### `POST /reconciliation-exceptions/{exceptionId}/resolutions`: resolveReconciliationException

Stage [A] · module `payments` · auth: staff session, permission `finance.payment.match` · `Idempotency-Key` required · success `200` · requirements PAY-010

Resolve or write off an exception with a note.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `resolution` | enum(RESOLVED,WRITTEN_OFF) | yes |  |
| `note` | string | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `exceptionId` | id | yes |  |
| `status` | string | yes |  |

**Errors:** `VALIDATION_FAILED`, `STATE_INVALID_TRANSITION`, `RESOURCE_NOT_FOUND`

### `POST /bank-transfer-matches`: matchBankTransfer

Stage [A] · module `payments` · auth: staff session, permission `finance.payment.match` · `Idempotency-Key` required · success `200` · requirements PAY-009

Match a bank-transfer payment to an order by its unique reference and amount; the intent then succeeds through the normal verification path.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `orderId` | id | yes |  |
| `bankReference` | string | yes |  |
| `amount` | money | yes |  |
| `statementLineRef` | string | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `intentId` | id | yes |  |
| `status` | string | yes |  |

**Errors:** `PAYMENT_AMOUNT_MISMATCH`, `PAYMENT_REFERENCE_REUSED`, `ORDER_NOT_FOUND`, `STATE_INVALID_TRANSITION`

### `POST /provider-settlements`: importProviderSettlement

Stage [A] · module `payments` · auth: staff session, permission `finance.payment.match` · `Idempotency-Key` required · success `201` · requirements PAY-010, LED-008

Import a settlement from a provider with gross, fee and net; fees post to the ledger and unmatched items become exceptions.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `provider` | string | yes |  |
| `settlementRef` | string | yes |  |
| `periodStart` | string | yes | YYYY-MM-DD |
| `periodEnd` | string | yes | YYYY-MM-DD |
| `gross` | money | yes |  |
| `fee` | money | yes |  |
| `net` | money | yes |  |
| `bankStatementRef` | string | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `settlementId` | id | yes |  |
| `status` | enum(IMPORTED,MATCHED,EXCEPTION) | yes |  |

**Errors:** `VALIDATION_FAILED`, `CONFLICT_DUPLICATE`

### `GET /payment-health`: getPaymentHealth

Stage [A] · module `payments` · auth: staff session, permission `finance.view` · no idempotency key · success `200` · requirements PAY-012

Provider health metrics and which methods are currently hidden from checkout.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `provider`, `method`, `successRateBps`, `sampleSize`, `visible` |

### `GET /refund-reserve`: getRefundReserve

Stage [A] · module `payments` · auth: staff session, permission `finance.view` · no idempotency key · success `200` · requirements PAY-011

Refund reserve balance, queued refunds and active alerts.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `balance` | money | yes |  |
| `queuedRefunds` | int | yes |  |
| `queuedTotal` | money | yes |  |
| `alert` | bool | yes |  |

### `GET /journal-entries`: listJournalEntries

Stage [0] · module `ledger` · auth: staff session, permission `finance.view` · no idempotency key · success `200` · requirements LED-002

Journal entries by period, account or source.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `periodId` | id | no |  |
| `accountCode` | string | no |  |
| `eventType` | string | no |  |
| `sourceRef` | string | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `entryId`, `occurredAt`, `eventType`, `sourceRef`, `total` (money), `periodId` |
| `nextCursor` | string\|null | yes |  |

### `GET /journal-entries/{entryId}`: getJournalEntry

Stage [0] · module `ledger` · auth: staff session, permission `finance.view` · no idempotency key · success `200` · requirements LED-002

One entry with its balanced lines.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `entryId` | id | yes |  |
| `eventType` | string | yes |  |
| `sourceRef` | string | yes |  |
| `lines` | array<object> | yes | `accountCode`, `direction` (DEBIT, CREDIT), `amount` (money) |

**Errors:** `RESOURCE_NOT_FOUND`

### `GET /ledger-periods`: listLedgerPeriods

Stage [0] · module `ledger` · auth: staff session, permission `finance.view` · no idempotency key · success `200` · requirements LED-001

Periods with explicit UTC bounds, Ethiopian month labels and lock state.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `periodId`, `label`, `startsAt`, `endsAt`, `status` (OPEN, LOCKED) |

### `POST /period-locks`: lockPeriod

Stage [A] · module `ledger` · auth: staff session, permission `finance.period.lock` · `Idempotency-Key` required · success `200` · requirements LED-007

Lock a period. A later posting for a locked period goes to the open period with a reference to the original (LED-007).

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `periodId` | id | yes |  |
| `note` | string | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `periodId` | id | yes |  |
| `status` | enum(LOCKED) | yes |  |

**Errors:** `STATE_INVALID_TRANSITION`, `RESOURCE_NOT_FOUND`

### `GET /exports/journals`: exportJournals

Stage [A] · module `ledger` · auth: staff session, permission `finance.export` · no idempotency key · success `200` · requirements LED-007

CSV or JSON export of journals with the account mapping, for the accountant.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `periodId` | id | yes |  |
| `format` | enum(CSV,JSON) | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `downloadUrl` | string | yes |  |
| `expiresAt` | timestamp | yes |  |
| `rowCount` | int | yes |  |

**Errors:** `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `GET /ledger-invariants`: getLedgerInvariants

Stage [0] · module `ledger` · auth: staff session, permission `finance.view` · no idempotency key · success `200` · requirements LED-005

Result of the latest invariant jobs: balance, prepayments (captured minus recognised minus refunded) and idempotency.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `check`, `status` (OK, FAILED), `ranAt`, `detail` |

### `GET /trial-balance`: getTrialBalance

Stage [B] · module `ledger` · auth: staff session, permission `finance.view` · no idempotency key · success `200` · requirements LED-010

Trial balance for a period.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `periodId` | id | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `rows` | array<object> | yes | `accountCode`, `name`, `debit` (money), `credit` (money) |
| `totalDebit` | money | yes |  |
| `totalCredit` | money | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`

### `GET /fiscal-documents`: listFiscalDocuments

Stage [0] · module `invoicing` · auth: staff session, permission `finance.fiscal` · no idempotency key · success `200` · requirements FIS-001

Fiscal documents with number and registration state.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `docType` | enum(INVOICE,CREDIT_NOTE,DEBIT_NOTE) | no |  |
| `status` | string | no |  |
| `orderId` | id | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `documentId`, `docType`, `number`, `status`, `orderId`, `total` (money), `issuedAt`, `manual` |
| `nextCursor` | string\|null | yes |  |

### `GET /fiscal-documents/{documentId}`: getFiscalDocument

Stage [0] · module `invoicing` · auth: staff session, permission `finance.fiscal` · no idempotency key · success `200` · requirements FIS-002

One document with lines, authority references, the hash chain link and its events.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `documentId` | id | yes |  |
| `docType` | string | yes |  |
| `number` | string | yes |  |
| `status` | string | yes |  |
| `lines` | array<object> | yes |  |
| `totals` | object | yes | `net`, `vat`, `gross` (money) |
| `authorityRefs` | object\|null | yes |  |
| `events` | array<object> | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`

### `POST /fiscal-documents/{documentId}/retry`: retryFiscalDocument

Stage [0] · module `invoicing` · auth: staff session, permission `finance.fiscal` · `Idempotency-Key` required · success `202` · requirements FIS-005

Queue another registration attempt. Idempotent by (order, type, revision); a document is never duplicated.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `documentId` | id | yes |  |
| `status` | string | yes |  |

**Errors:** `STATE_INVALID_TRANSITION`, `RESOURCE_NOT_FOUND`

### `POST /fiscal-documents/{documentId}/cancellations`: requestFiscalCancellation

Stage [A] · module `invoicing` · auth: staff session, permission `finance.fiscal` · `Idempotency-Key` required · success `202` · requirements FIS-006

Start the cancellation workflow with the authority's allowed window.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `reason` | string | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `documentId` | id | yes |  |
| `status` | enum(CANCEL_REQUESTED) | yes |  |

**Errors:** `STATE_INVALID_TRANSITION`, `FISCAL_REGISTRATION_REJECTED`, `RESOURCE_NOT_FOUND`

### `POST /fiscal-documents/{documentId}/manual-registrations`: recordManualFiscalRegistration

Stage [A] · module `invoicing` · auth: staff session, permission `finance.fiscal` · `Idempotency-Key` required · success `200` · requirements FIS-006

During a provider outage a manual invoice is flagged and later reconciled within the allowed time.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `manualReference` | string | yes |  |
| `issuedOn` | string | yes | YYYY-MM-DD |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `documentId` | id | yes |  |
| `status` | string | yes |  |
| `manual` | bool | yes |  |

**Errors:** `STATE_INVALID_TRANSITION`, `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `GET /fiscal-reconciliation`: getFiscalReconciliation

Stage [A] · module `invoicing` · auth: staff session, permission `finance.fiscal` · no idempotency key · success `200` · requirements FIS-008

Daily reconciliation against the provider's list and the age of the oldest queued item.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `oldestQueuedAgeMinutes` | int | yes |  |
| `missingRegistrations` | array<object> | yes | `documentId`, `number` |
| `checkedAt` | timestamp | yes |  |
