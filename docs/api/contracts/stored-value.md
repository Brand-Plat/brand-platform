# API contracts: Gift cards, staff management, loyalty and corporate cards

Conventions, field types and the rules every route here obeys are in [README.md](README.md). This file is the only place these routes are defined; [../API_SURFACE.md](../API_SURFACE.md) lists them.

## Contents

- [`PUT /carts/current/gift-card-lines/{lineId}`: setGiftCardLine](#put-cartscurrentgift-card-lineslineid-setgiftcardline)
- [`DELETE /carts/current/gift-card-lines/{lineId}`: removeGiftCardLine](#delete-cartscurrentgift-card-lineslineid-removegiftcardline)
- [`GET /me/gift-cards`: listMyGiftCards](#get-megift-cards-listmygiftcards)
- [`POST /gift-card-redemptions`: redeemGiftCard](#post-gift-card-redemptions-redeemgiftcard)
- [`PUT /carts/current/gift-card-payment`: applyGiftCardPayment](#put-cartscurrentgift-card-payment-applygiftcardpayment)
- [`GET /gift-cards`: searchGiftCards](#get-gift-cards-searchgiftcards)
- [`GET /gift-cards/{giftCardId}/ledger`: getGiftCardLedger](#get-gift-cardsgiftcardidledger-getgiftcardledger)
- [`POST /gift-cards/{giftCardId}/voids`: voidGiftCard](#post-gift-cardsgiftcardidvoids-voidgiftcard)
- [`POST /gift-cards/{giftCardId}/adjustments`: adjustGiftCard](#post-gift-cardsgiftcardidadjustments-adjustgiftcard)
- [`GET /loyalty-accounts/me`: getMyLoyalty](#get-loyalty-accountsme-getmyloyalty)
- [`GET /loyalty-programs`: listLoyaltyPrograms](#get-loyalty-programs-listloyaltyprograms)
- [`POST /loyalty-programs`: createLoyaltyProgram](#post-loyalty-programs-createloyaltyprogram)
- [`POST /corporate-gift-card-orders`: createCorporateGiftCardOrder](#post-corporate-gift-card-orders-createcorporategiftcardorder)

### `PUT /carts/current/gift-card-lines/{lineId}`: setGiftCardLine

Stage [B] · module `stored-value` · auth: customer session · `Idempotency-Key` required · success `200` · requirements SVL-001, SVL-002

Add or replace a gift-card purchase line. Gift cards are bought only with money, never with other gift cards.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `amount` | money | yes | Within configured min and max |
| `recipientPhone` | string | yes |  |
| `message` | string | no | Up to 200 characters |
| `deliverAt` | timestamp | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `lineId` | id | yes |  |
| `amount` | money | yes |  |

**Errors:** `VALIDATION_FAILED`, `VALIDATION_INVALID_PHONE_ET`

### `DELETE /carts/current/gift-card-lines/{lineId}`: removeGiftCardLine

Stage [B] · module `stored-value` · auth: customer session · no idempotency key · success `204` · requirements SVL-002

Remove a gift-card line.

**Errors:** `RESOURCE_NOT_FOUND`

### `GET /me/gift-cards`: listMyGiftCards

Stage [B] · module `stored-value` · auth: customer session · no idempotency key · success `200` · requirements SVL-005

Cards the caller owns or redeemed, with balances. Codes are masked.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `giftCardId`, `maskedCode`, `balance` (money), `expiresAt` |

### `POST /gift-card-redemptions`: redeemGiftCard

Stage [B] · module `stored-value` · auth: customer session · `Idempotency-Key` required · success `200` · requirements SVL-004

Add a card to the caller's wallet by code. Attempts are rate-limited; wrong codes never reveal whether a code exists.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `code` | string | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `giftCardId` | id | yes |  |
| `balance` | money | yes |  |

**Errors:** `STORED_VALUE_CODE_INVALID`, `RATE_LIMIT_EXCEEDED`

### `PUT /carts/current/gift-card-payment`: applyGiftCardPayment

Stage [B] · module `stored-value` · auth: customer session · `Idempotency-Key` required · success `200` · requirements SVL-005

Apply a wallet card to the cart as tender, up to the balance.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `giftCardId` | id | yes |  |
| `amount` | money | no | Until TB-001, 0 takes the card off the cart; then greater than 0, and a route of its own takes it off (Q-038) |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `applied` | money | yes |  |
| `remainingDue` | money | yes |  |

**Errors:** `STORED_VALUE_INSUFFICIENT`, `RESOURCE_NOT_FOUND`

### `GET /gift-cards`: searchGiftCards

Stage [B] · module `stored-value` · auth: staff session, permission `storedvalue.view` · no idempotency key · success `200` · requirements SVL-011

Staff lookup by masked code or giftCardId. Full code is never shown.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `giftCardId` | id | no |  |
| `maskedCode` | string | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `giftCardId`, `maskedCode`, `status`, `balance` |
| `nextCursor` | string\|null | yes |  |

### `GET /gift-cards/{giftCardId}/ledger`: getGiftCardLedger

Stage [B] · module `stored-value` · auth: staff session, permission `storedvalue.view` · no idempotency key · success `200` · requirements SVL-010

Append-only ledger of issues, redemptions, voids and adjustments.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `entryId`, `kind`, `amount`, `createdAt`, `actor` |

**Errors:** `RESOURCE_NOT_FOUND`

### `POST /gift-cards/{giftCardId}/voids`: voidGiftCard

Stage [B] · module `stored-value` · auth: staff session, permission `storedvalue.void` · `Idempotency-Key` required · success `202` · requirements SVL-011

Void a card. Requires a second approver and a reason.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `reason` | string | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `stateCode` | enum(APPROVAL_REQUIRED) | yes |  |

**Errors:** `APPROVAL_REQUIRED`, `STATE_INVALID_TRANSITION`

### `POST /gift-cards/{giftCardId}/adjustments`: adjustGiftCard

Stage [B] · module `stored-value` · auth: staff session, permission `storedvalue.adjust` · `Idempotency-Key` required · success `202` · requirements SVL-011

Manual balance adjustment. Requires a second approver.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `amount` | money | yes | Signed; not zero |
| `reason` | string | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `stateCode` | enum(APPROVAL_REQUIRED) | yes |  |

**Errors:** `APPROVAL_REQUIRED`, `VALIDATION_FAILED`

### `GET /loyalty-accounts/me`: getMyLoyalty

Stage [E] · module `stored-value` · auth: customer session · no idempotency key · success `200` · requirements SVL-012

Points balance and tier.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `points` | int | yes |  |
| `tier` | string | yes |  |
| `expires` | array<object> | yes |  |

### `GET /loyalty-programs`: listLoyaltyPrograms

Stage [E] · module `stored-value` · auth: staff session, permission `storedvalue.adjust` · no idempotency key · success `200` · requirements SVL-012

Program definitions, versioned.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes |  |

### `POST /loyalty-programs`: createLoyaltyProgram

Stage [E] · module `stored-value` · auth: staff session, permission `storedvalue.adjust` · `Idempotency-Key` required · success `202` · requirements SVL-012

Draft a program version; approval required.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `earnRateBps` | int | yes |  |
| `redemptionValue` | money | yes |  |
| `expiryDays` | int | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `stateCode` | enum(APPROVAL_REQUIRED) | yes |  |

**Errors:** `APPROVAL_REQUIRED`, `VALIDATION_FAILED`

### `POST /corporate-gift-card-orders`: createCorporateGiftCardOrder

Stage [E] · module `stored-value` · auth: staff session, permission `storedvalue.adjust` · `Idempotency-Key` required · success `202` · requirements SVL-013

Bulk issue for a business buyer after invoice payment is confirmed.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `buyerName` | string | yes |  |
| `quantity` | int | yes |  |
| `faceValue` | money | yes |  |
| `paymentReference` | string | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `orderId` | id | yes |  |
| `stateCode` | enum(APPROVAL_REQUIRED) | yes |  |

**Errors:** `APPROVAL_REQUIRED`, `VALIDATION_FAILED`
