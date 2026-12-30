# API contracts: Promotion and code administration

Conventions, field types and the rules every route here obeys are in [README.md](README.md). This file is the only place these routes are defined; [../API_SURFACE.md](../API_SURFACE.md) lists them.

## Contents

- [`GET /promotions`: listPromotions](#get-promotions-listpromotions)
- [`POST /promotions`: createPromotion](#post-promotions-createpromotion)
- [`GET /promotions/{promotionId}`: getPromotion](#get-promotionspromotionid-getpromotion)
- [`PATCH /promotions/{promotionId}`: updatePromotion](#patch-promotionspromotionid-updatepromotion)
- [`POST /promotions/{promotionId}/activation`: activatePromotion](#post-promotionspromotionidactivation-activatepromotion)
- [`POST /promotions/{promotionId}/deactivation`: deactivatePromotion](#post-promotionspromotioniddeactivation-deactivatepromotion)
- [`GET /promotions/{promotionId}/codes`: listPromotionCodes](#get-promotionspromotionidcodes-listpromotioncodes)
- [`POST /promotions/{promotionId}/codes`: createPromotionCodes](#post-promotionspromotionidcodes-createpromotioncodes)
- [`PATCH /promotion-codes/{codeId}`: updatePromotionCode](#patch-promotion-codescodeid-updatepromotioncode)
- [`GET /promotions/{promotionId}/usage`: getPromotionUsage](#get-promotionspromotionidusage-getpromotionusage)
- [`POST /promotion-evaluations`: evaluatePromotions](#post-promotion-evaluations-evaluatepromotions)
- [`PUT /carts/current/promo-code`: applyPromoCode](#put-cartscurrentpromo-code-applypromocode)
- [`DELETE /carts/current/promo-code`: removePromoCode](#delete-cartscurrentpromo-code-removepromocode)
- [`GET /promotion-segments`: listPromotionSegments](#get-promotion-segments-listpromotionsegments)
- [`POST /promotion-segments`: createPromotionSegment](#post-promotion-segments-createpromotionsegment)
- [`PUT /promotions/{promotionId}/limits`: setPromotionLimits](#put-promotionspromotionidlimits-setpromotionlimits)

### `GET /promotions`: listPromotions

Stage [A] · module `promotions` · auth: staff session, permission `promotions.manage` · no idempotency key · success `200` · requirements PRO-001

List promotions with their state.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `status` | enum(DRAFT,SCHEDULED,ACTIVE,PAUSED,ENDED) | no |  |
| `type` | enum(PERCENTAGE,FIXED_AMOUNT,FREE_DELIVERY) | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | Promotion summaries |
| `nextCursor` | string\|null | yes |  |

**Errors:** `VALIDATION_FAILED`

### `POST /promotions`: createPromotion

Stage [A] · module `promotions` · auth: staff session, permission `promotions.manage` · `Idempotency-Key` required · success `201` · requirements PRO-001, PRO-004

Create a promotion in state DRAFT.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `name` | string | yes | 1 to 120 characters |
| `type` | enum(PERCENTAGE,FIXED_AMOUNT,FREE_DELIVERY) | yes |  |
| `percentBps` | int | no | 1 to 10000; required for PERCENTAGE |
| `amount` | money | no | Required for FIXED_AMOUNT |
| `scope` | object | yes | `kind` (ALL, CATEGORY, BRAND, COLOUR) and `ids` (empty for ALL) |
| `startsAt` | timestamp | yes | UTC; the console enters Addis time |
| `endsAt` | timestamp | no | UTC; must be after `startsAt` |
| `minBasket` | money | no |  |
| `excludesSaleItems` | bool | no | Default true (BR-PRC-007) |
| `automatic` | bool | yes | True applies without a code |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `promotionId` | id | yes |  |
| `status` | enum(DRAFT) | yes |  |

**Errors:** `VALIDATION_FAILED`

Gift cards are always excluded and cannot be switched on (BR-PRC-007). Stacking follows BR-PRC-005 and `PROMO_MAX_STACK`.

### `GET /promotions/{promotionId}`: getPromotion

Stage [A] · module `promotions` · auth: staff session, permission `promotions.manage` · no idempotency key · success `200` · requirements PRO-001

One promotion with its scope, state and approval history.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `promotionId` | id | yes |  |
| `name` | string | yes |  |
| `type` | enum(PERCENTAGE,FIXED_AMOUNT,FREE_DELIVERY) | yes |  |
| `status` | enum(DRAFT,SCHEDULED,ACTIVE,PAUSED,ENDED) | yes |  |
| `scope` | object | yes |  |
| `startsAt` | timestamp | yes |  |
| `endsAt` | timestamp\|null | yes |  |
| `marginCheck` | object\|null | yes | Result of the margin guard (PRO-006) |
| `approvalId` | id\|null | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`

### `PATCH /promotions/{promotionId}`: updatePromotion

Stage [A] · module `promotions` · auth: staff session, permission `promotions.manage` · `Idempotency-Key` required · success `200` · requirements PRO-001

Change a DRAFT or PAUSED promotion. An ACTIVE promotion can only change `endsAt`.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `name` | string | no |  |
| `percentBps` | int | no | 1 to 10000 |
| `amount` | money | no |  |
| `scope` | object | no |  |
| `startsAt` | timestamp | no |  |
| `endsAt` | timestamp | no |  |
| `minBasket` | money | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `promotionId` | id | yes |  |
| `status` | enum(DRAFT,SCHEDULED,ACTIVE,PAUSED,ENDED) | yes |  |

**Errors:** `VALIDATION_FAILED`, `STATE_INVALID_TRANSITION`, `RESOURCE_NOT_FOUND`

### `POST /promotions/{promotionId}/activation`: activatePromotion

Stage [A] · module `promotions` · auth: staff session, permission `promotions.manage` · `Idempotency-Key` required · success `200` · requirements PRO-006

Schedule or start a promotion. The margin guard compares discounted prices with landed cost; a promotion that would push any line below `MARGIN_FLOOR_BPS` returns a pending approval instead.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `promotionId` | id | yes |  |
| `status` | enum(DRAFT,SCHEDULED,ACTIVE,PAUSED) | yes | The status it had, DRAFT or PAUSED, while it waits for approval |
| `approvalId` | id\|null | yes |  |
| `stateCode` | enum(APPROVAL_REQUIRED)\|null | yes |  |

**Errors:** `APPROVAL_REQUIRED`, `STATE_INVALID_TRANSITION`, `RESOURCE_NOT_FOUND`

When approval is needed the response is `202` with `stateCode: APPROVAL_REQUIRED`; a person with `promotions.approve` decides through `POST /approvals/{id}/decisions` and cannot be the requester.

### `POST /promotions/{promotionId}/deactivation`: deactivatePromotion

Stage [A] · module `promotions` · auth: staff session, permission `promotions.manage` · `Idempotency-Key` required · success `200` · requirements PRO-001, PRO-008

Pause or end a promotion immediately. Carts that hold it are revalidated at their next change.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `mode` | enum(PAUSE,END) | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `promotionId` | id | yes |  |
| `status` | enum(PAUSED,ENDED) | yes |  |

**Errors:** `STATE_INVALID_TRANSITION`, `RESOURCE_NOT_FOUND`

### `GET /promotions/{promotionId}/codes`: listPromotionCodes

Stage [A] · module `promotions` · auth: staff session, permission `promotions.manage` · no idempotency key · success `200` · requirements PRO-002

Codes of a promotion with usage counters.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `codeId`, `code`, `status`, `maxUses`, `maxUsesPerCustomer`, `used`, `reserved`, `expiresAt` |
| `nextCursor` | string\|null | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`

### `POST /promotions/{promotionId}/codes`: createPromotionCodes

Stage [A] · module `promotions` · auth: staff session, permission `promotions.manage` · `Idempotency-Key` required · success `201` · requirements PRO-002

Create one named code or generate a batch. Codes are case-insensitive and unique across the system.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `code` | string | no | 3 to 32 characters A to Z and 0 to 9; omit to generate |
| `count` | int | no | 1 to 1000 when generating |
| `maxUses` | int | no | 1 or more |
| `maxUsesPerCustomer` | int | no | 1 or more |
| `expiresAt` | timestamp | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | Created codes |

**Errors:** `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

Creator codes are not created here; they belong to the creator (`POST /creators/{creatorId}/codes`, ATT-004).

### `PATCH /promotion-codes/{codeId}`: updatePromotionCode

Stage [A] · module `promotions` · auth: staff session, permission `promotions.manage` · `Idempotency-Key` required · success `200` · requirements PRO-002

Disable a code or change its limits and expiry.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `status` | enum(ACTIVE,DISABLED) | no |  |
| `maxUses` | int | no | 1 or more |
| `maxUsesPerCustomer` | int | no | 1 or more |
| `expiresAt` | timestamp | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `codeId` | id | yes |  |
| `status` | enum(ACTIVE,DISABLED) | yes |  |

**Errors:** `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `GET /promotions/{promotionId}/usage`: getPromotionUsage

Stage [A] · module `promotions` · auth: staff session, permission `promotions.manage` · no idempotency key · success `200` · requirements PRO-007

Confirmed and reserved usage and total discount given, aggregated; no customer data.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `confirmed` | int | yes |  |
| `reserved` | int | yes |  |
| `discountTotal` | money | yes |  |
| `orders` | int | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`

### `POST /promotion-evaluations`: evaluatePromotions

Stage [A] · module `promotions` · auth: staff session, permission `promotions.manage` · no idempotency key · success `200` · requirements PRO-003, PRO-005, PRO-006

Dry run: evaluate a hypothetical cart against all live promotions and an optional code. Pure; stores nothing and reserves nothing.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `lines` | array<object> | yes | `offerId`, `quantity` |
| `code` | string | no |  |
| `at` | timestamp | no | Evaluate as of this UTC time, default now |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `lines` | array<object> | yes | Per line discount allocation and net and VAT split |
| `deliveryDiscount` | money | yes |  |
| `explanation` | array<object> | yes | Why each promotion applied or did not |
| `marginFlags` | array<object> | yes |  |

**Errors:** `VALIDATION_FAILED`, `CATALOGUE_OFFER_NOT_FOUND`

Uses the same pure function as checkout (PRO-003), so results match what a customer would see.

### `PUT /carts/current/promo-code`: applyPromoCode

Stage [A] · module `promotions` · auth: anonymous cart cookie or customer session · `Idempotency-Key` required · success `200` · requirements PRO-002, PRO-004, PRO-008

Apply a code to the current cart. The cart is re-priced and the full cart is returned.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `code` | string | yes | Case-insensitive |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `cart` | object | yes | The cart as returned by `GET /carts/current`, with `promotionLines[]` explaining each discount |

**Errors:** `PROMO_CODE_INVALID`, `PROMO_CODE_LIMIT_REACHED`, `CART_PROMO_EXPIRED`

Only one code per cart (ATT-004, BR-PRC-005). Usage is reserved at checkout, not here (PRO-007).

### `DELETE /carts/current/promo-code`: removePromoCode

Stage [A] · module `promotions` · auth: anonymous cart cookie or customer session · no idempotency key · success `200` · requirements PRO-002

Remove the code from the current cart and return the re-priced cart.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `cart` | object | yes |  |

**Errors:** `CART_EMPTY`

### `GET /promotion-segments`: listPromotionSegments

Stage [B] · module `promotions` · auth: staff session, permission `promotions.manage` · no idempotency key · success `200` · requirements PRO-009

Customer segments used by promotions. Criteria are limited to non-personal facts the platform already holds.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `segmentId`, `name`, `criteria` |
| `nextCursor` | string\|null | yes |  |

**Errors:** `VALIDATION_FAILED`

### `POST /promotion-segments`: createPromotionSegment

Stage [B] · module `promotions` · auth: staff session, permission `promotions.manage` · `Idempotency-Key` required · success `201` · requirements PRO-009

Create a segment from a closed list of criteria.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `name` | string | yes |  |
| `criteria` | object | yes | Any of `minOrders`, `maxOrders`, `registeredAfterLocalDate`, `attributedCreatorId`; at least one |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `segmentId` | id | yes |  |

**Errors:** `VALIDATION_FAILED`

Membership is computed at evaluation time and never stored as a customer list.

### `PUT /promotions/{promotionId}/limits`: setPromotionLimits

Stage [B] · module `promotions` · auth: staff session, permission `promotions.manage` · `Idempotency-Key` required · success `200` · requirements PRO-009, PRO-010

Set segment, budget, tiered discounts, bundle rule and compare-at display rule for a promotion.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `segmentId` | id | no |  |
| `budget` | money | no | Promotion stops applying when exhausted |
| `tiers` | array<object> | no | `minQuantity` (1 or more), `percentBps` (1 to 10000) |
| `bundle` | object | no | `offerIds` and `price` |
| `compareAtMinDays` | int | no | Overrides `PRICE_COMPARE_AT_MIN_DAYS` |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `promotionId` | id | yes |  |

**Errors:** `VALIDATION_FAILED`, `STATE_INVALID_TRANSITION`, `RESOURCE_NOT_FOUND`
