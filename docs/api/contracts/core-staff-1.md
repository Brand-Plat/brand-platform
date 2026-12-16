# API contracts: Core staff routes: identity admin, permissions, config, catalogue, pricing, inventory

Conventions, field types and the rules every route here obeys are in [README.md](README.md). This file is the only place these routes are defined; [../API_SURFACE.md](../API_SURFACE.md) lists them.

## Contents

- [`POST /staff-sessions`: createStaffSession](#post-staff-sessions-createstaffsession)
- [`POST /staff-sessions/mfa`: completeStaffSession](#post-staff-sessionsmfa-completestaffsession)
- [`DELETE /staff-sessions/current`: revokeStaffSession](#delete-staff-sessionscurrent-revokestaffsession)
- [`GET /staff-users`: listStaffUsers](#get-staff-users-liststaffusers)
- [`POST /staff-users`: inviteStaffUser](#post-staff-users-invitestaffuser)
- [`PATCH /staff-users/{staffId}`: updateStaffUser](#patch-staff-usersstaffid-updatestaffuser)
- [`POST /customer-recoveries`: startCustomerRecovery](#post-customer-recoveries-startcustomerrecovery)
- [`GET /privacy-requests`: listPrivacyRequests](#get-privacy-requests-listprivacyrequests)
- [`POST /privacy-requests/{requestId}/decisions`: decidePrivacyRequest](#post-privacy-requestsrequestiddecisions-decideprivacyrequest)
- [`POST /legal-holds`: placeLegalHold](#post-legal-holds-placelegalhold)
- [`DELETE /legal-holds/{holdId}`: releaseLegalHold](#delete-legal-holdsholdid-releaselegalhold)
- [`GET /roles`: listRoles](#get-roles-listroles)
- [`POST /roles`: createRole](#post-roles-createrole)
- [`PUT /roles/{roleId}/permissions`: setRolePermissions](#put-rolesroleidpermissions-setrolepermissions)
- [`GET /permissions`: listPermissions](#get-permissions-listpermissions)
- [`PUT /staff-users/{staffId}/roles`: setStaffRoles](#put-staff-usersstaffidroles-setstaffroles)
- [`GET /approvals`: listApprovals](#get-approvals-listapprovals)
- [`POST /approvals/{approvalId}/decisions`: decideApproval](#post-approvalsapprovaliddecisions-decideapproval)
- [`GET /audit-log`: listAuditLog](#get-audit-log-listauditlog)
- [`GET /feature-flags`: listFeatureFlags](#get-feature-flags-listfeatureflags)
- [`PATCH /feature-flags/{key}`: updateFeatureFlag](#patch-feature-flagskey-updatefeatureflag)
- [`GET /config-values`: listConfigValues](#get-config-values-listconfigvalues)
- [`PUT /config-values/{key}`: setConfigValue](#put-config-valueskey-setconfigvalue)
- [`POST /product-models`: createProductModel](#post-product-models-createproductmodel)
- [`GET /product-models`: listProductModels](#get-product-models-listproductmodels)
- [`GET /product-models/{productId}`: getProductModel](#get-product-modelsproductid-getproductmodel)
- [`PATCH /product-models/{productId}`: updateProductModel](#patch-product-modelsproductid-updateproductmodel)
- [`POST /product-colours`: createProductColour](#post-product-colours-createproductcolour)
- [`GET /staff/product-colours`: listStaffVariants](#get-staffproduct-colours-liststaffvariants)
- [`GET /staff/product-colours/{variantId}`: getStaffVariant](#get-staffproduct-coloursvariantid-getstaffvariant)
- [`PATCH /product-colours/{variantId}`: updateProductColour](#patch-product-coloursvariantid-updateproductcolour)
- [`POST /product-sizes`: createProductSize](#post-product-sizes-createproductsize)
- [`PATCH /product-sizes/{offerId}`: updateProductSize](#patch-product-sizesofferid-updateproductsize)
- [`GET /product-colours/{variantId}/activation-checks`: getActivationChecks](#get-product-coloursvariantidactivation-checks-getactivationchecks)
- [`POST /product-colours/{variantId}/activation`: activateProductColour](#post-product-coloursvariantidactivation-activateproductcolour)
- [`POST /product-colours/{variantId}/transitions`: transitionProductColour](#post-product-coloursvariantidtransitions-transitionproductcolour)
- [`GET /size-charts`: listSizeCharts](#get-size-charts-listsizecharts)
- [`PUT /size-charts/{chartId}`: setSizeChart](#put-size-chartschartid-setsizechart)
- [`POST /categories`: createCategory](#post-categories-createcategory)
- [`PATCH /categories/{categoryId}`: updateCategory](#patch-categoriescategoryid-updatecategory)
- [`POST /catalogue-imports`: createCatalogueImport](#post-catalogue-imports-createcatalogueimport)
- [`GET /catalogue-imports/{importId}`: getCatalogueImport](#get-catalogue-importsimportid-getcatalogueimport)
- [`GET /product-colours/{variantId}/prices`: listPrices](#get-product-coloursvariantidprices-listprices)
- [`PUT /product-colours/{variantId}/prices`: setPrice](#put-product-coloursvariantidprices-setprice)
- [`GET /vat-rates`: listVatRates](#get-vat-rates-listvatrates)
- [`POST /vat-rates`: createVatRate](#post-vat-rates-createvatrate)
- [`GET /stock-levels`: listStockLevels](#get-stock-levels-liststocklevels)
- [`GET /stock-movements`: listStockMovements](#get-stock-movements-liststockmovements)
- [`POST /stock-adjustments`: createStockAdjustment](#post-stock-adjustments-createstockadjustment)
- [`POST /sample-loans`: createSampleLoan](#post-sample-loans-createsampleloan)
- [`POST /sample-loans/{loanId}/returns`: returnSampleLoan](#post-sample-loansloanidreturns-returnsampleloan)
- [`GET /inventory-exceptions`: listInventoryExceptions](#get-inventory-exceptions-listinventoryexceptions)

### `POST /staff-sessions`: createStaffSession

Stage [0] · module `identity` · auth: public · `Idempotency-Key` required · success `202` · requirements IDN-014

First step of staff sign-in: work email and password, from an allowed network (`BACKOFFICE_ALLOWED_CIDRS`). No session is issued yet; the response carries a challenge for the authenticator-app code. After five consecutive failures the account locks for 15 minutes.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `email` | string | yes |  |
| `password` | string | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `mfaChallengeId` | id | yes |  |
| `expiresAt` | timestamp | yes |  |

**Errors:** `AUTH_FORBIDDEN`, `AUTH_OTP_INVALID`, `RATE_LIMIT_EXCEEDED`

### `POST /staff-sessions/mfa`: completeStaffSession

Stage [0] · module `identity` · auth: public · `Idempotency-Key` required · success `201` · requirements IDN-014

Second step: the six-digit authenticator code. Sessions last 8 hours and are tied to the network check.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `mfaChallengeId` | id | yes |  |
| `totpCode` | string | yes | Six digits |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `staffId` | id | yes |  |
| `sessionToken` | string\|null | yes | Present for app clients only |
| `expiresAt` | timestamp | yes |  |
| `permissions` | array<string> | yes |  |

**Errors:** `AUTH_OTP_INVALID`, `AUTH_OTP_EXPIRED`, `AUTH_FORBIDDEN`

### `DELETE /staff-sessions/current`: revokeStaffSession

Stage [0] · module `identity` · auth: staff session · no idempotency key · success `204` · requirements IDN-005

Sign out of the back-office.

### `GET /staff-users`: listStaffUsers

Stage [A] · module `identity` · auth: staff session, permission `admin.staff` · no idempotency key · success `200` · requirements IDN-008

Staff accounts with status and roles. Names and emails are shown only to holders of this permission.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `status` | enum(ACTIVE,DISABLED) | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `staffId`, `name`, `email`, `status`, `roles`, `mfaEnrolled`, `lastLoginAt` |
| `nextCursor` | string\|null | yes |  |

### `POST /staff-users`: inviteStaffUser

Stage [A] · module `identity` · auth: staff session, permission `admin.staff` · `Idempotency-Key` required · success `201` · requirements IDN-008

Invite a staff member. The invitation link lets them set a password and enrol an authenticator app once; no shared accounts (IDENTITY_AND_SESSIONS).

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `name` | string | yes |  |
| `email` | string | yes |  |
| `roleIds` | array<id> | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `staffId` | id | yes |  |
| `invitationExpiresAt` | timestamp | yes |  |

**Errors:** `VALIDATION_FAILED`, `CONFLICT_DUPLICATE`

### `PATCH /staff-users/{staffId}`: updateStaffUser

Stage [A] · module `identity` · auth: staff session, permission `admin.staff` · `Idempotency-Key` required · success `200` · requirements IDN-008

Disable or re-enable an account. Disabling revokes all sessions at once.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `status` | enum(ACTIVE,DISABLED) | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `staffId` | id | yes |  |
| `status` | enum(ACTIVE,DISABLED) | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`

### `POST /customer-recoveries`: startCustomerRecovery

Stage [A] · module `identity` · auth: staff session, permission `support.pii.reveal` · `Idempotency-Key` required · success `202` · requirements IDN-009

Staff-assisted recovery for a lost phone or suspected SIM swap, after an identity check recorded in the case. Revokes all the customer's sessions and starts the cooling period for risky actions (IDN-009).

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `caseId` | id | yes |  |
| `customerId` | id | yes |  |
| `verificationNote` | string | yes |  |
| `newPhone` | string | no | E.164 +251, set only after the new number has passed a code check |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `stateCode` | enum(APPROVAL_REQUIRED) | yes |  |

**Errors:** `APPROVAL_REQUIRED`, `RESOURCE_NOT_FOUND`, `VALIDATION_FAILED`

### `GET /privacy-requests`: listPrivacyRequests

Stage [A] · module `identity` · auth: staff session, permission `support.pii.reveal` · no idempotency key · success `200` · requirements IDN-007

Staff queue of privacy requests with due dates and holds.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `status` | enum(RECEIVED,VERIFIED,ON_HOLD,PROCESSING,COMPLETED,REJECTED) | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `requestId`, `kind`, `status`, `receivedAt`, `dueAt`, `onHold` |
| `nextCursor` | string\|null | yes |  |

### `POST /privacy-requests/{requestId}/decisions`: decidePrivacyRequest

Stage [A] · module `identity` · auth: staff session, permission `support.pii.reveal` · `Idempotency-Key` required · success `202` · requirements IDN-007

Verify, reject (with a reason) or execute a request. Deletion executes by key destruction only after approval (PRM-003) and never while a legal hold exists.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `decision` | enum(VERIFY,REJECT,EXECUTE) | yes |  |
| `reason` | string | no | Required for REJECT |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `stateCode` | enum(APPROVAL_REQUIRED)\|null | yes |  |
| `status` | string | yes |  |

**Errors:** `PRIVACY_REQUEST_ON_HOLD`, `APPROVAL_REQUIRED`, `STATE_INVALID_TRANSITION`, `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `POST /legal-holds`: placeLegalHold

Stage [A] · module `identity` · auth: staff session, permission `support.pii.reveal` · `Idempotency-Key` required · success `201` · requirements IDN-007

Place a hold that blocks erasure of a customer's data.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `customerId` | id | yes |  |
| `reason` | string | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `holdId` | id | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`

### `DELETE /legal-holds/{holdId}`: releaseLegalHold

Stage [A] · module `identity` · auth: staff session, permission `support.pii.reveal` · no idempotency key · success `204` · requirements IDN-007

Release a hold; audited.

**Errors:** `RESOURCE_NOT_FOUND`

### `GET /roles`: listRoles

Stage [0] · module `permissions` · auth: staff session, permission `admin.roles` · no idempotency key · success `200` · requirements PRM-001

Roles with their permissions.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `roleId`, `key`, `name`, `permissions` |
| `nextCursor` | string\|null | yes |  |

### `POST /roles`: createRole

Stage [0] · module `permissions` · auth: staff session, permission `admin.roles` · `Idempotency-Key` required · success `202` · requirements PRM-001

Create a role. Role changes need approval.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `key` | string | yes |  |
| `name` | string | yes |  |
| `permissions` | array<string> | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `stateCode` | enum(APPROVAL_REQUIRED) | yes |  |

**Errors:** `APPROVAL_REQUIRED`, `VALIDATION_FAILED`, `CONFLICT_DUPLICATE`

### `PUT /roles/{roleId}/permissions`: setRolePermissions

Stage [0] · module `permissions` · auth: staff session, permission `admin.roles` · `Idempotency-Key` required · success `202` · requirements PRM-001

Replace the permissions of a role. Needs approval; writes an audit entry with before and after.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `permissions` | array<string> | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `stateCode` | enum(APPROVAL_REQUIRED) | yes |  |

**Errors:** `APPROVAL_REQUIRED`, `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `GET /permissions`: listPermissions

Stage [0] · module `permissions` · auth: staff session, permission `admin.roles` · no idempotency key · success `200` · requirements PRM-001

The permission catalogue.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `key`, `description` |

### `PUT /staff-users/{staffId}/roles`: setStaffRoles

Stage [0] · module `permissions` · auth: staff session, permission `admin.roles` · `Idempotency-Key` required · success `202` · requirements PRM-001

Assign roles to a staff member, each with an optional scope such as `{ "locationIds": [...] }` (PRM-005). Needs approval.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `assignments` | array<object> | yes | `roleId`, `scope` (optional object) |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `stateCode` | enum(APPROVAL_REQUIRED) | yes |  |

**Errors:** `APPROVAL_REQUIRED`, `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `GET /approvals`: listApprovals

Stage [0] · module `permissions` · auth: staff session · no idempotency key · success `200` · requirements PRM-003

Approvals waiting for the signed-in staff member to decide, plus their own requests. A staff member only sees approvals they could decide.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `status` | enum(PENDING,APPROVED,REJECTED,EXPIRED,EXECUTED) | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `approvalId`, `actionType`, `summary`, `requestedBy`, `requestedAt`, `expiresAt`, `status`, `canDecide` |
| `nextCursor` | string\|null | yes |  |

### `POST /approvals/{approvalId}/decisions`: decideApproval

Stage [0] · module `permissions` · auth: staff session · `Idempotency-Key` required · success `200` · requirements PRM-003

Approve or reject. The signed-in staff member must hold the approve permission of the action and must not be the requester. Execution verifies the payload hash and is idempotent.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `decision` | enum(APPROVED,REJECTED) | yes |  |
| `reason` | string | no | Required for REJECTED |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `approvalId` | id | yes |  |
| `status` | enum(APPROVED,REJECTED,EXECUTED) | yes |  |

**Errors:** `APPROVAL_SELF_NOT_ALLOWED`, `AUTH_FORBIDDEN`, `STATE_INVALID_TRANSITION`, `RESOURCE_NOT_FOUND`

**Example request**

```json
{
  "decision": "APPROVED"
}
```

**Example response**

```json
{
  "approvalId": "0193f700-0000-7a00-8b00-c0d0e0f01111",
  "status": "EXECUTED"
}
```

### `GET /audit-log`: listAuditLog

Stage [0] · module `permissions` · auth: staff session, permission `audit.view` · no idempotency key · success `200` · requirements PRM-004

The append-only audit log, newest first. Filter by actor, entity or action.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `actorId` | id | no |  |
| `entityType` | string | no |  |
| `entityId` | id | no |  |
| `action` | string | no |  |
| `from` | timestamp | no |  |
| `to` | timestamp | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `auditId`, `occurredAt`, `actorType`, `actorId`, `action`, `entityType`, `entityId`, `reason`, `requestId` |
| `nextCursor` | string\|null | yes |  |

### `GET /feature-flags`: listFeatureFlags

Stage [0] · module `config` · auth: staff session, permission `admin.config` · no idempotency key · success `200` · requirements CFG-001, CFG-010

Flags with stage tag, kind (CFG-010) and rollout.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `key`, `enabled`, `stage`, `kind` (STAGE, KILL_SWITCH, RELEASE), `rolloutBps`, `updatedAt` |

### `PATCH /feature-flags/{key}`: updateFeatureFlag

Stage [0] · module `config` · auth: staff session, permission `admin.config` · `Idempotency-Key` required · success `200` · requirements CFG-001

Enable, disable or change the rollout of a flag. A flag whose stage is later than the current stage cannot be enabled (CFG-001). Kill switches (pause all looks, maintenance mode, disable a payment method) are flags.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `enabled` | bool | no |  |
| `rolloutBps` | int | no | 0 to 10000 |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `key` | string | yes |  |
| `enabled` | bool | yes |  |
| `rolloutBps` | int | yes |  |

**Errors:** `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `GET /config-values`: listConfigValues

Stage [0] · module `config` · auth: staff session, permission `admin.config` · no idempotency key · success `200` · requirements CFG-002

Typed configuration values with their catalogue description.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `key`, `value`, `stage`, `description`, `updatedAt` |

### `PUT /config-values/{key}`: setConfigValue

Stage [0] · module `config` · auth: staff session, permission `admin.config` · `Idempotency-Key` required · success `200` · requirements CFG-002

Set a value. Validated against the type in CONFIG_CATALOGUE.md, audited, and published as `config.changed`.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `value` | object | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `key` | string | yes |  |
| `value` | object | yes |  |
| `version` | int | yes |  |

**Errors:** `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `POST /product-models`: createProductModel

Stage [0] · module `catalogue` · auth: staff session, permission `catalogue.edit` · `Idempotency-Key` required · success `201` · requirements CAT-001, CAT-004

Create a product model (the parent of colours).

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `brandId` | id | yes |  |
| `categoryId` | id | yes |  |
| `title` | string | yes |  |
| `description` | string | no |  |
| `audience` | enum(WOMEN,MEN,UNISEX,GIRLS,BOYS) | yes |  |
| `ageGroup` | enum(ADULT,KIDS) | yes |  |
| `sizeChartId` | id | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `productId` | id | yes |  |

**Errors:** `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `GET /product-models`: listProductModels

Stage [0] · module `catalogue` · auth: staff session, permission `catalogue.edit` · no idempotency key · success `200` · requirements CAT-001

Staff list of product models.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `categoryId` | id | no |  |
| `brandId` | id | no |  |
| `q` | string | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `productId`, `title`, `brand`, `categoryId`, `variantCount` |
| `nextCursor` | string\|null | yes |  |

### `GET /product-models/{productId}`: getProductModel

Stage [0] · module `catalogue` · auth: staff session, permission `catalogue.edit` · no idempotency key · success `200` · requirements CAT-001

One model with all its colours and sizes in any status.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `productId` | id | yes |  |
| `title` | string | yes |  |
| `description` | string\|null | yes |  |
| `audience` | string | yes |  |
| `ageGroup` | string | yes |  |
| `variants` | array<object> | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`

### `PATCH /product-models/{productId}`: updateProductModel

Stage [0] · module `catalogue` · auth: staff session, permission `catalogue.edit` · `Idempotency-Key` required · success `200` · requirements CAT-001

Edit a model; every change publishes `catalogue.changed`.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `title` | string | no |  |
| `description` | string | no |  |
| `categoryId` | id | no |  |
| `sizeChartId` | id | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `productId` | id | yes |  |

**Errors:** `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `POST /product-colours`: createProductColour

Stage [0] · module `catalogue` · auth: staff session, permission `catalogue.edit` · `Idempotency-Key` required · success `201` · requirements CAT-001

Create a colour (a variant) of a model in DRAFT. Slug is unique. Origin defaults to UNKNOWN and an UNKNOWN origin blocks activation (CAT-006).

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `productId` | id | yes |  |
| `slug` | string | yes |  |
| `shopColour` | string | yes |  |
| `supplierColour` | string | no |  |
| `seasonCode` | string | no |  |
| `originClass` | enum(ETHIOPIA_MADE,ETHIOPIA_FINISHED,IMPORTED,UNKNOWN) | yes |  |
| `originCountry` | string | no | ISO 3166-1 alpha-2 |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `variantId` | id | yes |  |
| `status` | enum(DRAFT) | yes |  |

**Errors:** `VALIDATION_FAILED`, `CONFLICT_DUPLICATE`, `RESOURCE_NOT_FOUND`

### `GET /staff/product-colours`: listStaffVariants

Stage [0] · module `catalogue` · auth: staff session, permission `catalogue.edit` · no idempotency key · success `200` · requirements CAT-003

Staff list of colours in any status. Served under `/staff` because the public search owns `GET /product-colours`.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `status` | enum(DRAFT,READY,ACTIVE,HIDDEN,RETIRED) | no |  |
| `productId` | id | no |  |
| `q` | string | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `variantId`, `productId`, `slug`, `shopColour`, `status`, `activatedAt` |
| `nextCursor` | string\|null | yes |  |

### `GET /staff/product-colours/{variantId}`: getStaffVariant

Stage [0] · module `catalogue` · auth: staff session, permission `catalogue.edit` · no idempotency key · success `200` · requirements CAT-003

One colour in any status with its offers, media and price history summary.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `variantId` | id | yes |  |
| `productId` | id | yes |  |
| `slug` | string | yes |  |
| `status` | string | yes |  |
| `originClass` | string | yes |  |
| `offers` | array<object> | yes |  |
| `media` | array<object> | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`

### `PATCH /product-colours/{variantId}`: updateProductColour

Stage [0] · module `catalogue` · auth: staff session, permission `catalogue.edit` · `Idempotency-Key` required · success `200` · requirements CAT-001

Edit a colour.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `slug` | string | no |  |
| `shopColour` | string | no |  |
| `supplierColour` | string | no |  |
| `seasonCode` | string | no |  |
| `originClass` | enum(ETHIOPIA_MADE,ETHIOPIA_FINISHED,IMPORTED,UNKNOWN) | no |  |
| `originCountry` | string | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `variantId` | id | yes |  |

**Errors:** `VALIDATION_FAILED`, `CONFLICT_DUPLICATE`, `RESOURCE_NOT_FOUND`

### `POST /product-sizes`: createProductSize

Stage [0] · module `catalogue` · auth: staff session, permission `catalogue.edit` · `Idempotency-Key` required · success `201` · requirements CAT-001, CAT-013

Create an offer (a size) of a colour. A colour without sizes gets exactly one `ONE_SIZE` row; SKU is unique.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `variantId` | id | yes |  |
| `sizeLabel` | string | yes |  |
| `sku` | string | yes |  |
| `gtin` | string | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `offerId` | id | yes |  |

**Errors:** `VALIDATION_FAILED`, `CONFLICT_DUPLICATE`, `RESOURCE_NOT_FOUND`

### `PATCH /product-sizes/{offerId}`: updateProductSize

Stage [0] · module `catalogue` · auth: staff session, permission `catalogue.edit` · `Idempotency-Key` required · success `200` · requirements CAT-014

Change label, GTIN or status. Rows are never deleted; RETIRED stays resolvable (CAT-014).

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `sizeLabel` | string | no |  |
| `gtin` | string | no |  |
| `status` | enum(ACTIVE,HIDDEN,RETIRED) | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `offerId` | id | yes |  |
| `status` | enum(ACTIVE,HIDDEN,RETIRED) | yes |  |

**Errors:** `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `GET /product-colours/{variantId}/activation-checks`: getActivationChecks

Stage [A] · module `catalogue` · auth: staff session, permission `catalogue.edit` · no idempotency key · success `200` · requirements CAT-005

The activation gate as a checklist: accepted batch, approved real photos with the required shots, verified measurements, known origin, reviewed record. Each blocker has a code and a link target.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `variantId` | id | yes |  |
| `canActivate` | bool | yes |  |
| `blockers` | array<object> | yes | `code`, `message` |

**Errors:** `RESOURCE_NOT_FOUND`

**Example response**

```json
{
  "variantId": "0193f400-0a0a-7b0b-8c0c-9d0d0e0e0f0f",
  "canActivate": false,
  "blockers": [
    {
      "code": "MISSING_SHOT",
      "message": "Required shot LABEL is missing"
    }
  ]
}
```

### `POST /product-colours/{variantId}/activation`: activateProductColour

Stage [0] · module `catalogue` · auth: staff session, permission `catalogue.activate` · `Idempotency-Key` required · success `200` · requirements CAT-003

Activate a READY colour when the gate passes. Returns the blockers when it does not.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `variantId` | id | yes |  |
| `status` | enum(ACTIVE) | yes |  |
| `activatedAt` | timestamp | yes |  |

**Errors:** `QC_BATCH_NOT_ACCEPTED`, `STATE_INVALID_TRANSITION`, `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `POST /product-colours/{variantId}/transitions`: transitionProductColour

Stage [0] · module `catalogue` · auth: staff session, permission `catalogue.edit` · `Idempotency-Key` required · success `200` · requirements CAT-003

Move a colour between DRAFT, READY, HIDDEN and RETIRED. Activation uses the route above. Illegal moves are rejected and change nothing.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `to` | enum(READY,HIDDEN,RETIRED) | yes |  |
| `reason` | string | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `variantId` | id | yes |  |
| `status` | string | yes |  |

**Errors:** `STATE_INVALID_TRANSITION`, `RESOURCE_NOT_FOUND`

### `GET /size-charts`: listSizeCharts

Stage [A] · module `catalogue` · auth: staff session, permission `catalogue.edit` · no idempotency key · success `200` · requirements CAT-007

Size charts with rows in centimetres and their measurement basis.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `chartId`, `key`, `name`, `basis` (FLAT, BODY, GARMENT_CIRCUMFERENCE), `rows` |

### `PUT /size-charts/{chartId}`: setSizeChart

Stage [A] · module `catalogue` · auth: staff session, permission `catalogue.edit` · `Idempotency-Key` required · success `200` · requirements CAT-007

Replace the rows of a chart. Values are in centimetres with the basis recorded.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `name` | string | yes |  |
| `basis` | enum(FLAT,BODY,GARMENT_CIRCUMFERENCE) | yes |  |
| `rows` | array<object> | yes | `sizeLabel`, `measurements` (object of centimetres) |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `chartId` | id | yes |  |

**Errors:** `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `POST /categories`: createCategory

Stage [A] · module `catalogue` · auth: staff session, permission `catalogue.edit` · `Idempotency-Key` required · success `201` · requirements CAT-009

Create a category; `vatClass` defaults to STANDARD.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `parentId` | id | no |  |
| `key` | string | yes |  |
| `name` | string | yes |  |
| `vatClass` | string | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `categoryId` | id | yes |  |

**Errors:** `VALIDATION_FAILED`, `CONFLICT_DUPLICATE`

### `PATCH /categories/{categoryId}`: updateCategory

Stage [A] · module `catalogue` · auth: staff session, permission `catalogue.edit` · `Idempotency-Key` required · success `200` · requirements CAT-009

Rename, move or change the VAT class of a category.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `parentId` | id\|null | no |  |
| `name` | string | no |  |
| `vatClass` | string | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `categoryId` | id | yes |  |

**Errors:** `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `POST /catalogue-imports`: createCatalogueImport

Stage [A] · module `catalogue` · auth: staff session, permission `catalogue.edit` · `Idempotency-Key` required · success `202` · requirements CAT-008

Bulk CSV import as a job. Always run with `dryRun` true first; errors list the row and nothing is written. Idempotent by SKU.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `fileAssetId` | id | yes |  |
| `dryRun` | bool | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `importId` | id | yes |  |
| `status` | enum(QUEUED) | yes |  |

**Errors:** `VALIDATION_FAILED`

### `GET /catalogue-imports/{importId}`: getCatalogueImport

Stage [A] · module `catalogue` · auth: staff session, permission `catalogue.edit` · no idempotency key · success `200` · requirements CAT-008

Job status and row-level errors.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `importId` | id | yes |  |
| `status` | enum(QUEUED,RUNNING,DONE,FAILED) | yes |  |
| `rowCount` | int | yes |  |
| `errorCount` | int | yes |  |
| `errors` | array<object> | yes | `row`, `field`, `code`, `detail` |

**Errors:** `RESOURCE_NOT_FOUND`

### `GET /product-colours/{variantId}/prices`: listPrices

Stage [0] · module `pricing` · auth: staff session, permission `pricing.edit` · no idempotency key · success `200` · requirements PRC-003

Price history, including scheduled rows. History is immutable.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `priceId`, `price` (money), `compareAt` (money or null), `validFrom`, `validTo`, `createdBy` |

**Errors:** `RESOURCE_NOT_FOUND`

### `PUT /product-colours/{variantId}/prices`: setPrice

Stage [0] · module `pricing` · auth: staff session, permission `pricing.edit` · `Idempotency-Key` required · success `200` · requirements PRC-001, PRC-003

Add a price row (never edits history). Whole birr when `PRICE_MUST_BE_WHOLE_BIRR` is true; periods never overlap. A price below landed cost plus the floor returns 202 and creates an approval (BR-PRC-004). A compare-at value must exceed the price and have been live for the minimum period (PRC-006). A future `validFrom` schedules the change (PRC-007).

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `price` | money | yes |  |
| `compareAt` | money | no |  |
| `validFrom` | timestamp | no | Defaults to now |
| `validTo` | timestamp | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `priceId` | id\|null | yes |  |
| `stateCode` | enum(APPROVAL_REQUIRED)\|null | yes |  |

**Errors:** `APPROVAL_REQUIRED`, `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

**Example request**

```json
{
  "price": {
    "amountMinor": 345000,
    "currency": "ETB"
  },
  "validFrom": "2026-12-05T06:00:00Z"
}
```

**Example response**

```json
{
  "priceId": "0193f710-0000-7a00-8b00-c0d0e0f01200",
  "stateCode": null
}
```

### `GET /vat-rates`: listVatRates

Stage [0] · module `pricing` · auth: staff session, permission `admin.config` · no idempotency key · success `200` · requirements PRC-004

VAT rates per class with validity dates.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `vatClass`, `rateBps`, `validFrom`, `validTo` |

### `POST /vat-rates`: createVatRate

Stage [0] · module `pricing` · auth: staff session, permission `admin.config` · `Idempotency-Key` required · success `201` · requirements PRC-004

Add a rate for a class from a date. Orders before the date keep the old rate.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `vatClass` | string | yes |  |
| `rateBps` | int | yes |  |
| `validFrom` | string | yes | YYYY-MM-DD |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `vatClass` | string | yes |  |
| `validFrom` | string | yes |  |

**Errors:** `VALIDATION_FAILED`, `CONFLICT_DUPLICATE`

### `GET /stock-levels`: listStockLevels

Stage [0] · module `inventory` · auth: staff session, permission `inventory.adjust` · no idempotency key · success `200` · requirements INV-001

Stock by offer and location with every bucket. Read access follows `inventory.adjust`; everyone else uses availability flags.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `locationId` | id | no |  |
| `offerId` | id | no |  |
| `variantId` | id | no |  |
| `lowStock` | bool | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `offerId`, `locationId`, `available`, `reserved`, `allocated`, `inQc`, `bGrade`, `quarantined`, `loaned`, `returnedPending`, `safetyStock` |
| `nextCursor` | string\|null | yes |  |

### `GET /stock-movements`: listStockMovements

Stage [0] · module `inventory` · auth: staff session, permission `inventory.adjust` · no idempotency key · success `200` · requirements INV-001

The append-only movement ledger behind the levels.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `offerId` | id | no |  |
| `locationId` | id | no |  |
| `movementType` | string | no |  |
| `from` | timestamp | no |  |
| `to` | timestamp | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `movementId`, `occurredAt`, `offerId`, `locationId`, `movementType`, `quantity`, `fromBucket`, `toBucket`, `reasonCode`, `actorId` |
| `nextCursor` | string\|null | yes |  |

### `POST /stock-adjustments`: createStockAdjustment

Stage [A] · module `inventory` · auth: staff session, permission `inventory.adjust` · `Idempotency-Key` required · success `201` · requirements INV-006

Adjust a bucket with a reason code. Above `STOCK_ADJUST_APPROVAL_QTY` it waits for approval; write-offs always do (approve permission `inventory.writeoff.approve`).

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `offerId` | id | yes |  |
| `locationId` | id | yes |  |
| `bucket` | string | yes |  |
| `delta` | int | yes | Non-zero |
| `reasonCode` | string | yes |  |
| `note` | string | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `movementId` | id\|null | yes |  |
| `stateCode` | enum(APPROVAL_REQUIRED)\|null | yes |  |

**Errors:** `APPROVAL_REQUIRED`, `VALIDATION_FAILED`, `STOCK_INSUFFICIENT`

**Example request**

```json
{
  "offerId": "0193f400-1111-7222-8333-944455566677",
  "locationId": "0193f3a0-0000-7000-8000-00000000aa01",
  "bucket": "available",
  "delta": -2,
  "reasonCode": "DAMAGED_IN_STORAGE"
}
```

**Example response**

```json
{
  "movementId": "0193f720-0000-7a00-8b00-c0d0e0f01300",
  "stateCode": null
}
```

### `POST /sample-loans`: createSampleLoan

Stage [A] · module `inventory` · auth: staff session, permission `inventory.adjust` · `Idempotency-Key` required · success `201` · requirements INV-008

Move creator samples to `loaned`. Overdue loans are flagged daily.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `offerId` | id | yes |  |
| `locationId` | id | yes |  |
| `quantity` | int | yes |  |
| `creatorId` | id | yes |  |
| `dueOn` | string | yes | YYYY-MM-DD |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `loanId` | id | yes |  |

**Errors:** `STOCK_INSUFFICIENT`, `VALIDATION_FAILED`

### `POST /sample-loans/{loanId}/returns`: returnSampleLoan

Stage [A] · module `inventory` · auth: staff session, permission `inventory.adjust` · `Idempotency-Key` required · success `200` · requirements INV-008

Move a loan back to available.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `quantity` | int | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `loanId` | id | yes |  |
| `status` | enum(OPEN,RETURNED) | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`, `VALIDATION_FAILED`

### `GET /inventory-exceptions`: listInventoryExceptions

Stage [A] · module `inventory` · auth: staff session, permission `inventory.adjust` · no idempotency key · success `200` · requirements INV-011

Exceptions raised by the nightly job that compares levels with movements, and low-stock alerts (INV-009).

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `kind` | enum(LEVEL_DRIFT,LOW_STOCK,OUT_OF_STOCK,LOAN_OVERDUE) | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `exceptionId`, `kind`, `offerId`, `locationId`, `detail`, `raisedAt` |
| `nextCursor` | string\|null | yes |  |
