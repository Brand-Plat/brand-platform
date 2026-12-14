# API contracts: Risk rules, review queue and step-up

Conventions, field types and the rules every route here obeys are in [README.md](README.md). This file is the only place these routes are defined; [../API_SURFACE.md](../API_SURFACE.md) lists them.

## Contents

- [`GET /risk-signals`: listRiskSignals](#get-risk-signals-listrisksignals)
- [`GET /risk-rules`: listRiskRules](#get-risk-rules-listriskrules)
- [`POST /risk-rules`: createRiskRule](#post-risk-rules-createriskrule)
- [`GET /risk-rules/{ruleId}`: getRiskRule](#get-risk-rulesruleid-getriskrule)
- [`POST /risk-rules/{ruleId}/versions`: createRiskRuleVersion](#post-risk-rulesruleidversions-createriskruleversion)
- [`POST /risk-rule-versions/{versionId}/dry-runs`: startRiskDryRun](#post-risk-rule-versionsversioniddry-runs-startriskdryrun)
- [`GET /risk-dry-runs/{dryRunId}`: getRiskDryRun](#get-risk-dry-runsdryrunid-getriskdryrun)
- [`POST /risk-rule-versions/{versionId}/activation`: activateRiskRuleVersion](#post-risk-rule-versionsversionidactivation-activateriskruleversion)
- [`GET /risk-decisions`: listRiskDecisions](#get-risk-decisions-listriskdecisions)
- [`GET /risk-decisions/{decisionId}`: getRiskDecision](#get-risk-decisionsdecisionid-getriskdecision)
- [`GET /risk-reviews`: listRiskReviews](#get-risk-reviews-listriskreviews)
- [`GET /risk-reviews/{reviewId}`: getRiskReview](#get-risk-reviewsreviewid-getriskreview)
- [`POST /risk-reviews/{reviewId}/outcomes`: decideRiskReview](#post-risk-reviewsreviewidoutcomes-decideriskreview)
- [`POST /step-up-verifications`: verifyStepUp](#post-step-up-verifications-verifystepup)

### `GET /risk-signals`: listRiskSignals

Stage [A] · module `risk` · auth: staff session, permission `risk.rules.edit` · no idempotency key · success `200` · requirements RSK-002

The named signals a rule may use, with type, source and an example value. Signals contain no personal data.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `name`, `type` (BOOL, INT, MONEY, RATIO), `sourceModule`, `description` |

The list is fixed by the platform; staff cannot add signals.

### `GET /risk-rules`: listRiskRules

Stage [A] · module `risk` · auth: staff session, permission `risk.rules.edit` · no idempotency key · success `200` · requirements RSK-001

List rules with their active version.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `action` | enum(ALLOW,STEP_UP,REVIEW,BLOCK) | no |  |
| `status` | enum(ACTIVE,INACTIVE) | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `ruleId`, `name`, `action`, `activeVersion`, `status` |
| `nextCursor` | string\|null | yes |  |

**Errors:** `VALIDATION_FAILED`

### `POST /risk-rules`: createRiskRule

Stage [A] · module `risk` · auth: staff session, permission `risk.rules.edit` · `Idempotency-Key` required · success `201` · requirements RSK-001

Create a rule identity with its first draft version.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `name` | string | yes | 1 to 120 characters |
| `action` | enum(ALLOW,STEP_UP,REVIEW,BLOCK) | yes |  |
| `weight` | int | yes | 1 to 100 |
| `condition` | object | yes | Boolean expression over named signals; validated against the signal list |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `ruleId` | id | yes |  |
| `versionId` | id | yes |  |
| `status` | enum(DRAFT) | yes |  |

**Errors:** `VALIDATION_FAILED`

### `GET /risk-rules/{ruleId}`: getRiskRule

Stage [A] · module `risk` · auth: staff session, permission `risk.rules.edit` · no idempotency key · success `200` · requirements RSK-001

A rule with all its versions.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `ruleId` | id | yes |  |
| `name` | string | yes |  |
| `versions` | array<object> | yes | `versionId`, `number`, `status` (DRAFT, ACTIVE, RETIRED), `createdBy`, `createdAt`, `condition` |

**Errors:** `RESOURCE_NOT_FOUND`

### `POST /risk-rules/{ruleId}/versions`: createRiskRuleVersion

Stage [A] · module `risk` · auth: staff session, permission `risk.rules.edit` · `Idempotency-Key` required · success `201` · requirements RSK-001

Create a new draft version. Versions are immutable once created.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `condition` | object | yes |  |
| `action` | enum(ALLOW,STEP_UP,REVIEW,BLOCK) | no |  |
| `weight` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `versionId` | id | yes |  |
| `number` | int | yes |  |

**Errors:** `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `POST /risk-rule-versions/{versionId}/dry-runs`: startRiskDryRun

Stage [A] · module `risk` · auth: staff session, permission `risk.rules.edit` · `Idempotency-Key` required · success `202` · requirements RSK-006

Evaluate a draft version against recent labelled decisions without affecting any order. Runs as a job.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `windowDays` | int | yes | 1 to 90 |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `dryRunId` | id | yes |  |
| `status` | enum(QUEUED) | yes |  |

**Errors:** `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `GET /risk-dry-runs/{dryRunId}`: getRiskDryRun

Stage [A] · module `risk` · auth: staff session, permission `risk.rules.edit` · no idempotency key · success `200` · requirements RSK-006

Result of a dry run: hits, predicted outcomes and false positives against labels.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `dryRunId` | id | yes |  |
| `status` | enum(QUEUED,RUNNING,DONE,FAILED) | yes |  |
| `hits` | int | yes |  |
| `falsePositives` | int | yes |  |
| `missedFraud` | int | yes |  |
| `sampleSize` | int | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`

### `POST /risk-rule-versions/{versionId}/activation`: activateRiskRuleVersion

Stage [A] · module `risk` · auth: staff session, permission `risk.rules.edit` · `Idempotency-Key` required · success `202` · requirements RSK-001, RSK-006

Make a version the active one. Requires a finished dry run for this version and a second person's approval.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `versionId` | id | yes |  |
| `stateCode` | enum(APPROVAL_REQUIRED) | yes |  |

**Errors:** `RISK_DRY_RUN_REQUIRED`, `APPROVAL_REQUIRED`, `APPROVAL_SELF_NOT_ALLOWED`, `STATE_INVALID_TRANSITION`, `RESOURCE_NOT_FOUND`

### `GET /risk-decisions`: listRiskDecisions

Stage [A] · module `risk` · auth: staff session, permission `risk.review` · no idempotency key · success `200` · requirements RSK-004

Stored decisions, newest first. Decisions are append-only.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `outcome` | enum(ALLOW,STEP_UP,REVIEW,BLOCK) | no |  |
| `subjectType` | enum(CHECKOUT,PAYMENT,RETURN,LOGIN) | no |  |
| `from` | timestamp | no |  |
| `to` | timestamp | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `decisionId`, `subjectType`, `subjectId`, `outcome`, `createdAt` |
| `nextCursor` | string\|null | yes |  |

**Errors:** `VALIDATION_FAILED`

### `GET /risk-decisions/{decisionId}`: getRiskDecision

Stage [A] · module `risk` · auth: staff session, permission `risk.review` · no idempotency key · success `200` · requirements RSK-004

Why a decision was made: the rule versions that fired and the non-personal signal values.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `decisionId` | id | yes |  |
| `outcome` | enum(ALLOW,STEP_UP,REVIEW,BLOCK) | yes |  |
| `rules` | array<object> | yes | `ruleId`, `versionId`, `weight` |
| `signals` | object | yes | Signal name to value |
| `label` | enum(GOOD,FRAUD,ABUSE,UNKNOWN)\|null | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`

### `GET /risk-reviews`: listRiskReviews

Stage [A] · module `risk` · auth: staff session, permission `risk.review` · no idempotency key · success `200` · requirements RSK-003, RSK-005

The review queue, oldest due first.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `status` | enum(OPEN,APPROVED,REJECTED,INFO_REQUESTED) | no |  |
| `overdue` | bool | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `reviewId`, `subjectType`, `subjectId`, `openedAt`, `dueAt`, `status` |
| `nextCursor` | string\|null | yes |  |

**Errors:** `VALIDATION_FAILED`

`dueAt` is `openedAt` plus `RISK_REVIEW_SLA_MINUTES`.

### `GET /risk-reviews/{reviewId}`: getRiskReview

Stage [A] · module `risk` · auth: staff session, permission `risk.review` · no idempotency key · success `200` · requirements RSK-003, RSK-004

A queued review with its decision and context (order summary without contact details).

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `reviewId` | id | yes |  |
| `decisionId` | id | yes |  |
| `subjectType` | string | yes |  |
| `subjectId` | id | yes |  |
| `status` | enum(OPEN,APPROVED,REJECTED,INFO_REQUESTED) | yes |  |
| `dueAt` | timestamp | yes |  |
| `context` | object | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`

### `POST /risk-reviews/{reviewId}/outcomes`: decideRiskReview

Stage [A] · module `risk` · auth: staff session, permission `risk.review` · `Idempotency-Key` required · success `200` · requirements RSK-005, RSK-008

Record the outcome. Each outcome stores a label. Rejecting a return review never removes a statutory right; it routes the case to a person.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `outcome` | enum(APPROVE,REJECT,REQUEST_INFO) | yes |  |
| `label` | enum(GOOD,FRAUD,ABUSE,UNKNOWN) | yes |  |
| `note` | string | no | Up to 1000 characters; no personal data |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `reviewId` | id | yes |  |
| `status` | enum(APPROVED,REJECTED,INFO_REQUESTED) | yes |  |
| `label` | enum(GOOD,FRAUD,ABUSE,UNKNOWN) | yes |  |

**Errors:** `STATE_INVALID_TRANSITION`, `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

Approval releases the held order so stock can be allocated (RSK-003).

### `POST /step-up-verifications`: verifyStepUp

Stage [A] · module `risk` · auth: customer session · `Idempotency-Key` required · success `200` · requirements RSK-003

Complete a STEP_UP decision. The customer first requests an OTP with `POST /otp-challenges` using purpose `STEP_UP`, then submits the code here.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `checkoutSessionId` | id | yes |  |
| `challengeId` | id | yes |  |
| `code` | string | yes | The OTP; never logged |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `checkoutSessionId` | id | yes |  |
| `stepUp` | enum(PASSED) | yes |  |

**Errors:** `AUTH_OTP_INVALID`, `AUTH_OTP_EXPIRED`, `AUTH_OTP_RATE_LIMITED`, `RISK_STEP_UP_REQUIRED`
