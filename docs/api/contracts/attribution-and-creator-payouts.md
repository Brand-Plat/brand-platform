# API contracts: Attribution reports, creator contracts, commissions and payouts

Conventions, field types and the rules every route here obeys are in [README.md](README.md). This file is the only place these routes are defined; [../API_SURFACE.md](../API_SURFACE.md) lists them.

## Contents

- [`GET /attribution-reports`: getAttributionReport](#get-attribution-reports-getattributionreport)
- [`GET /creator-codes`: listCreatorCodes](#get-creator-codes-listcreatorcodes)
- [`POST /creator-codes`: createCreatorCode](#post-creator-codes-createcreatorcode)
- [`PATCH /creator-codes/{codeId}`: updateCreatorCode](#patch-creator-codescodeid-updatecreatorcode)
- [`GET /creator-contracts`: listCreatorContracts](#get-creator-contracts-listcreatorcontracts)
- [`POST /creator-contracts`: createCreatorContract](#post-creator-contracts-createcreatorcontract)
- [`POST /creator-contracts/{contractId}/activation`: activateCreatorContract](#post-creator-contractscontractidactivation-activatecreatorcontract)
- [`GET /creator-verifications`: listCreatorVerifications](#get-creator-verifications-listcreatorverifications)
- [`POST /creator-verifications/{verificationId}/decisions`: decideCreatorVerification](#post-creator-verificationsverificationiddecisions-decidecreatorverification)
- [`GET /commission-entries`: listCommissionEntries](#get-commission-entries-listcommissionentries)
- [`POST /commission-adjustments`: createCommissionAdjustment](#post-commission-adjustments-createcommissionadjustment)
- [`GET /commission-statements`: listCommissionStatements](#get-commission-statements-listcommissionstatements)
- [`GET /commission-statements/{statementId}`: getCommissionStatement](#get-commission-statementsstatementid-getcommissionstatement)
- [`GET /me/commission-statements`: listMyCommissionStatements](#get-mecommission-statements-listmycommissionstatements)
- [`POST /payout-batches`: createPayoutBatch](#post-payout-batches-createpayoutbatch)
- [`GET /payout-batches/{batchId}`: getPayoutBatch](#get-payout-batchesbatchid-getpayoutbatch)
- [`GET /withholding-rules`: listWithholdingRules](#get-withholding-rules-listwithholdingrules)
- [`POST /withholding-rules`: createWithholdingRule](#post-withholding-rules-createwithholdingrule)

### `GET /attribution-reports`: getAttributionReport

Stage [A] · module `attribution` · auth: staff session, permission `attribution.view` · no idempotency key · success `200` · requirements ATT-006

Orders and net revenue by creator, look, code and period. Aggregated; no customer data.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `from` | timestamp | yes |  |
| `to` | timestamp | yes |  |
| `groupBy` | enum(CREATOR,LOOK,CODE,DAY) | yes |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `key`, `orders`, `netRevenue` (money), `returnsRate`, `commissionAccrued` (money) |
| `nextCursor` | string\|null | yes |  |

**Errors:** `VALIDATION_FAILED`

### `GET /creator-codes`: listCreatorCodes

Stage [A] · module `attribution` · auth: staff session, permission `creators.manage` · no idempotency key · success `200` · requirements ATT-004

Codes assigned to creators.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `creatorId` | id | no |  |
| `status` | enum(ACTIVE,SUSPENDED,EXPIRED) | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `codeId`, `code`, `creatorId`, `status`, `expiresAt` |
| `nextCursor` | string\|null | yes |  |

### `POST /creator-codes`: createCreatorCode

Stage [A] · module `attribution` · auth: staff session, permission `creators.manage` · `Idempotency-Key` required · success `201` · requirements ATT-004

Create a creator code. Codes are unique, case-insensitive and never reused.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `creatorId` | id | yes |  |
| `code` | string | yes | 3 to 20 letters or digits |
| `expiresAt` | timestamp | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `codeId` | id | yes |  |

**Errors:** `VALIDATION_FAILED`, `CONFLICT_DUPLICATE`

### `PATCH /creator-codes/{codeId}`: updateCreatorCode

Stage [A] · module `attribution` · auth: staff session, permission `creators.manage` · `Idempotency-Key` required · success `200` · requirements ATT-004

Suspend, reinstate or set expiry. Orders already attributed are unchanged.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `status` | enum(ACTIVE,SUSPENDED) | no |  |
| `expiresAt` | timestamp | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `codeId` | id | yes |  |
| `status` | string | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`, `STATE_INVALID_TRANSITION`

### `GET /creator-contracts`: listCreatorContracts

Stage [A] · module `creators` · auth: staff session, permission `creators.manage` · no idempotency key · success `200` · requirements CRT-002

Contracts with commission rates and effective dates.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `creatorId` | id | no |  |
| `status` | enum(DRAFT,ACTIVE,ENDED) | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `contractId`, `creatorId`, `status`, `rateBps`, `effectiveFrom`, `effectiveTo` |
| `nextCursor` | string\|null | yes |  |

### `POST /creator-contracts`: createCreatorContract

Stage [A] · module `creators` · auth: staff session, permission `creators.manage` · `Idempotency-Key` required · success `201` · requirements CRT-002

Draft a contract. Terms are versioned; an active version is never edited.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `creatorId` | id | yes |  |
| `rateBps` | int | yes | 0 to 5000 |
| `cookieWindowDays` | int | yes |  |
| `effectiveFrom` | timestamp | yes |  |
| `documentAssetId` | id | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `contractId` | id | yes |  |
| `status` | enum(DRAFT) | yes |  |

**Errors:** `VALIDATION_FAILED`

### `POST /creator-contracts/{contractId}/activation`: activateCreatorContract

Stage [A] · module `creators` · auth: staff session, permission `creators.manage` · `Idempotency-Key` required · success `202` · requirements CRT-002

Activate. Needs a second approver.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `contractId` | id | yes |  |
| `stateCode` | enum(APPROVAL_REQUIRED) | yes |  |

**Errors:** `APPROVAL_REQUIRED`, `APPROVAL_SELF_NOT_ALLOWED`, `STATE_INVALID_TRANSITION`, `RESOURCE_NOT_FOUND`

### `GET /creator-verifications`: listCreatorVerifications

Stage [B] · module `creators` · auth: staff session, permission `creators.manage` · no idempotency key · success `200` · requirements CRT-011

Identity and tax verification state per creator.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `status` | enum(PENDING,VERIFIED,REJECTED) | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `verificationId`, `creatorId`, `status`, `submittedAt` |
| `nextCursor` | string\|null | yes |  |

### `POST /creator-verifications/{verificationId}/decisions`: decideCreatorVerification

Stage [B] · module `creators` · auth: staff session, permission `creators.manage` · `Idempotency-Key` required · success `200` · requirements CRT-011

Approve or reject. Payout is blocked until VERIFIED.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `decision` | enum(APPROVE,REJECT) | yes |  |
| `note` | string | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `verificationId` | id | yes |  |
| `status` | enum(VERIFIED,REJECTED) | yes |  |

**Errors:** `STATE_INVALID_TRANSITION`, `RESOURCE_NOT_FOUND`

### `GET /commission-entries`: listCommissionEntries

Stage [B] · module `attribution` · auth: staff session, permission `finance.view` · no idempotency key · success `200` · requirements ATT-008

Ledger entries: accrual, reversal on return, adjustment.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `creatorId` | id | no |  |
| `period` | string | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `entryId`, `creatorId`, `orderId`, `kind`, `amount` (money), `createdAt` |
| `nextCursor` | string\|null | yes |  |

### `POST /commission-adjustments`: createCommissionAdjustment

Stage [B] · module `attribution` · auth: staff session, permission `creators.manage` · `Idempotency-Key` required · success `202` · requirements ATT-008

Manual adjustment with reason; requires a second approver.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `creatorId` | id | yes |  |
| `amount` | money | yes | Not 0; negative takes back commission |
| `reason` | string | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `stateCode` | enum(APPROVAL_REQUIRED) | yes |  |

**Errors:** `APPROVAL_REQUIRED`, `VALIDATION_FAILED`

### `GET /commission-statements`: listCommissionStatements

Stage [B] · module `attribution` · auth: staff session, permission `finance.view` · no idempotency key · success `200` · requirements ATT-010

Monthly statements.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `creatorId` | id | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `statementId`, `creatorId`, `period`, `gross`, `withheld`, `net`, `status` |
| `nextCursor` | string\|null | yes |  |

### `GET /commission-statements/{statementId}`: getCommissionStatement

Stage [B] · module `attribution` · auth: staff session, permission `finance.view` · no idempotency key · success `200` · requirements ATT-010

Lines, withholding applied and rule version.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `statementId` | id | yes |  |
| `lines` | array<object> | yes |  |
| `withholdingRuleVersion` | string | yes |  |
| `totals` | object | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`

### `GET /me/commission-statements`: listMyCommissionStatements

Stage [B] · module `attribution` · auth: customer session · no idempotency key · success `200` · requirements ATT-010, CRT-011

A creator's own statements. Returns only the caller's rows.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `statementId`, `period`, `net`, `status` |

Caller must be a verified creator; otherwise 403 AUTH_FORBIDDEN.

### `POST /payout-batches`: createPayoutBatch

Stage [B] · module `attribution` · auth: staff session, permission `creators.manage` · `Idempotency-Key` required · success `202` · requirements ATT-010

Build a batch from approved statements of VERIFIED creators. Requires second approval before release.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `period` | string | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `batchId` | id | yes |  |
| `stateCode` | enum(APPROVAL_REQUIRED) | yes |  |

**Errors:** `APPROVAL_REQUIRED`, `VALIDATION_FAILED`

### `GET /payout-batches/{batchId}`: getPayoutBatch

Stage [B] · module `attribution` · auth: staff session, permission `finance.view` · no idempotency key · success `200` · requirements ATT-010

Batch lines and per-line state.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `batchId` | id | yes |  |
| `status` | enum(DRAFT,APPROVED,RELEASED,PARTIAL,FAILED) | yes |  |
| `lines` | array<object> | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`

### `GET /withholding-rules`: listWithholdingRules

Stage [B] · module `attribution` · auth: staff session, permission `finance.view` · no idempotency key · success `200` · requirements ATT-011

Versioned withholding rules. Rates are data, not code.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `ruleId`, `version`, `rateBps`, `effectiveFrom` |

### `POST /withholding-rules`: createWithholdingRule

Stage [B] · module `attribution` · auth: staff session, permission `finance.rules.edit` · `Idempotency-Key` required · success `202` · requirements ATT-011

Add a rule version; requires approval and accountant confirmation recorded in the note.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `rateBps` | int | yes |  |
| `effectiveFrom` | timestamp | yes |  |
| `note` | string | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `stateCode` | enum(APPROVAL_REQUIRED) | yes |  |

**Errors:** `APPROVAL_REQUIRED`, `VALIDATION_FAILED`
