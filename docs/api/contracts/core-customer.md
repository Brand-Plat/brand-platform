# API contracts: Core customer routes

Conventions, field types and the rules every route here obeys are in [README.md](README.md). This file is the only place these routes are defined; [../API_SURFACE.md](../API_SURFACE.md) lists them.

## Contents

- [`POST /otp-challenges`: createOtpChallenge](#post-otp-challenges-createotpchallenge)
- [`POST /sessions`: createSession](#post-sessions-createsession)
- [`DELETE /sessions/current`: revokeCurrentSession](#delete-sessionscurrent-revokecurrentsession)
- [`GET /me`: getMe](#get-me-getme)
- [`PATCH /me`: updateMe](#patch-me-updateme)
- [`POST /me/phone-changes`: createPhoneChange](#post-mephone-changes-createphonechange)
- [`GET /me/addresses`: listAddresses](#get-meaddresses-listaddresses)
- [`POST /me/addresses`: createAddress](#post-meaddresses-createaddress)
- [`PATCH /me/addresses/{addressId}`: updateAddress](#patch-meaddressesaddressid-updateaddress)
- [`DELETE /me/addresses/{addressId}`: deleteAddress](#delete-meaddressesaddressid-deleteaddress)
- [`POST /me/privacy-requests`: createPrivacyRequest](#post-meprivacy-requests-createprivacyrequest)
- [`GET /me/privacy-requests`: listMyPrivacyRequests](#get-meprivacy-requests-listmyprivacyrequests)
- [`GET /categories`: listCategories](#get-categories-listcategories)
- [`GET /products/{productId}`: getProduct](#get-productsproductid-getproduct)
- [`GET /product-colours/{variantId}`: getVariant](#get-product-coloursvariantid-getvariant)
- [`GET /product-colours/by-slug/{slug}`: getVariantBySlug](#get-product-coloursby-slugslug-getvariantbyslug)
- [`POST /offers:resolve`: resolveOffers](#post-offersresolve-resolveoffers)
- [`POST /variants:resolve`: resolveVariants](#post-variantsresolve-resolvevariants)
- [`GET /product-colours`: searchVariants](#get-product-colours-searchvariants)
- [`GET /search-suggestions`: listSearchSuggestions](#get-search-suggestions-listsearchsuggestions)
- [`GET /creators`: listCreators](#get-creators-listcreators)
- [`GET /creators/{handle}`: getCreator](#get-creatorshandle-getcreator)
- [`GET /creators/{handle}/looks`: listCreatorLooks](#get-creatorshandlelooks-listcreatorlooks)
- [`GET /creators/{handle}/closet`: listCreatorCloset](#get-creatorshandlecloset-listcreatorcloset)
- [`GET /looks/{lookId}`: getLook](#get-lookslookid-getlook)
- [`GET /pages/{slug}`: getPage](#get-pagesslug-getpage)
- [`GET /config/public`: getPublicConfig](#get-configpublic-getpublicconfig)
- [`GET /carts/current`: getCart](#get-cartscurrent-getcart)
- [`PUT /carts/current/lines/{offerId}`: setCartLine](#put-cartscurrentlinesofferid-setcartline)
- [`POST /checkout-sessions`: createCheckoutSession](#post-checkout-sessions-createcheckoutsession)
- [`POST /orders`: placeOrder](#post-orders-placeorder)
- [`GET /orders`: listMyOrders](#get-orders-listmyorders)
- [`GET /orders/{orderId}`: getMyOrder](#get-ordersorderid-getmyorder)
- [`POST /orders/{orderId}/cancellations`: cancelMyOrder](#post-ordersorderidcancellations-cancelmyorder)
- [`GET /orders/{orderId}/payment-status`: getPaymentStatus](#get-ordersorderidpayment-status-getpaymentstatus)
- [`POST /payment-intents/{intentId}/actions`: retryPayment](#post-payment-intentsintentidactions-retrypayment)
- [`GET /orders/{orderId}/invoices`: listMyInvoices](#get-ordersorderidinvoices-listmyinvoices)
- [`GET /orders/{orderId}/delivery`: getMyDelivery](#get-ordersorderiddelivery-getmydelivery)
- [`POST /orders/{orderId}/returns`: createReturn](#post-ordersorderidreturns-createreturn)
- [`GET /me/returns/{returnId}`: getMyReturn](#get-mereturnsreturnid-getmyreturn)
- [`POST /attribution-touches`: recordAttributionTouch](#post-attribution-touches-recordattributiontouch)
- [`POST /events`: ingestAnalyticsEvents](#post-events-ingestanalyticsevents)
- [`POST /support-cases`: createSupportCase](#post-support-cases-createsupportcase)
- [`GET /support-cases/{caseId}`: getMySupportCase](#get-support-casescaseid-getmysupportcase)
- [`POST /support-cases/{caseId}/messages`: addSupportCaseMessage](#post-support-casescaseidmessages-addsupportcasemessage)

### `POST /otp-challenges`: createOtpChallenge

Stage [0] · module `identity` · auth: public · `Idempotency-Key` required · success `201` · requirements IDN-001, IDN-002

Send a six-digit code by SMS. The limits (per number, device, network, day) are checked before the SMS gateway is called, so a refused request costs nothing. The phone number is in the body only, never in a URL.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `phone` | string | yes | E.164 with country code +251 and a valid Ethiopian mobile prefix |
| `purpose` | enum(LOGIN,PHONE_CHANGE,STEP_UP) | yes |  |
| `deviceId` | string | no | Client-generated device identifier (hashed server-side) |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `challengeId` | id | yes |  |
| `expiresAt` | timestamp | yes | Five minutes after creation |
| `resendAfterSeconds` | int | yes |  |

**Errors:** `VALIDATION_INVALID_PHONE_ET`, `AUTH_OTP_RATE_LIMITED`, `VALIDATION_FAILED`

**Example request**

```json
{
  "phone": "+251911223344",
  "purpose": "LOGIN",
  "deviceId": "c1b7d0a2-4f1e-4a55-9a7e-0d2f3f1b9e10"
}
```

**Example response**

```json
{
  "challengeId": "0193f5a2-0001-7a10-8b21-3c4d5e6f7a80",
  "expiresAt": "2026-12-03T10:05:00Z",
  "resendAfterSeconds": 60
}
```

### `POST /sessions`: createSession

Stage [0] · module `identity` · auth: public · `Idempotency-Key` required · success `201` · requirements IDN-001, IDN-004

Exchange a challenge and code for a session. A new customer is created on first success. A device not seen before for this customer gets a `LIMITED` session until step-up (IDN-004). Web clients receive the session as a secure HTTP-only cookie and the body carries no token; app clients receive `sessionToken` once.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `challengeId` | id | yes |  |
| `code` | string | yes | Six digits |
| `device` | object | yes | `platform` (WEB, ANDROID, IOS), `appVersion`, `deviceId` |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `customerId` | id | yes |  |
| `sessionToken` | string\|null | yes | Present for app clients only, shown once |
| `expiresAt` | timestamp | yes |  |
| `limited` | bool | yes | True on an unverified device |
| `isNewCustomer` | bool | yes |  |

**Errors:** `AUTH_OTP_INVALID`, `AUTH_OTP_EXPIRED`, `AUTH_OTP_RATE_LIMITED`, `VALIDATION_FAILED`

**Example request**

```json
{
  "challengeId": "0193f5a2-0001-7a10-8b21-3c4d5e6f7a80",
  "code": "482913",
  "device": {
    "platform": "ANDROID",
    "appVersion": "1.0.3",
    "deviceId": "c1b7d0a2-4f1e-4a55-9a7e-0d2f3f1b9e10"
  }
}
```

**Example response**

```json
{
  "customerId": "0193f5a1-0f3d-7d90-b1c2-4e7a9d8b6c25",
  "sessionToken": "zsLive2f8c...",
  "expiresAt": "2027-01-02T10:01:10Z",
  "limited": false,
  "isNewCustomer": true
}
```

### `DELETE /sessions/current`: revokeCurrentSession

Stage [0] · module `identity` · auth: customer session · no idempotency key · success `204` · requirements IDN-005

Sign out. The session is added to the revocation list at once.

**Errors:** `AUTH_TOKEN_REVOKED`

### `GET /me`: getMe

Stage [0] · module `identity` · auth: customer session · no idempotency key · success `200` · requirements IDN-001

The signed-in customer. The phone number is masked; the full number is never returned.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `customerId` | id | yes |  |
| `status` | enum(ACTIVE,LOCKED) | yes |  |
| `limited` | bool | yes |  |
| `name` | string\|null | yes |  |
| `email` | string\|null | yes |  |
| `phoneMasked` | string | yes | Last three digits only |
| `createdAt` | timestamp | yes |  |

**Example response**

```json
{
  "customerId": "0193f5a1-0f3d-7d90-b1c2-4e7a9d8b6c25",
  "status": "ACTIVE",
  "limited": false,
  "name": "Selam Bekele",
  "email": null,
  "phoneMasked": "+251 9** *** 344",
  "createdAt": "2026-12-03T10:01:10Z"
}
```

### `PATCH /me`: updateMe

Stage [A] · module `identity` · auth: customer session · `Idempotency-Key` required · success `200` · requirements IDN-006

Change name or email. A phone number change is a separate flow (`POST /me/phone-changes`).

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `name` | string | no | 1 to 80 characters |
| `email` | string\|null | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `customerId` | id | yes |  |
| `name` | string\|null | yes |  |
| `email` | string\|null | yes |  |

**Errors:** `VALIDATION_FAILED`, `AUTH_DEVICE_VERIFICATION_REQUIRED`

### `POST /me/phone-changes`: createPhoneChange

Stage [A] · module `identity` · auth: customer session · `Idempotency-Key` required · success `202` · requirements IDN-006

Start a phone number change: a code goes to the new number and a step-up code to the trusted device. A 24-hour cooling period applies to risky actions after completion and the old number is notified (IDN-006).

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `newPhone` | string | yes | E.164 +251 |
| `newNumberChallengeId` | id | yes |  |
| `newNumberCode` | string | yes |  |
| `stepUpChallengeId` | id | yes |  |
| `stepUpCode` | string | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `stateCode` | enum(COOLING_PERIOD_STARTED) | yes |  |
| `riskyActionsUnlockAt` | timestamp | yes |  |

**Errors:** `VALIDATION_INVALID_PHONE_ET`, `AUTH_OTP_INVALID`, `AUTH_OTP_EXPIRED`, `AUTH_PHONE_ALREADY_REGISTERED`, `AUTH_DEVICE_VERIFICATION_REQUIRED`

### `GET /me/addresses`: listAddresses

Stage [A] · module `identity` · auth: customer session · no idempotency key · success `200` · requirements IDN-006

The address book. Addresses live in the vault and are returned only to their owner.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `addressId`, `label`, `recipientName`, `contactPhoneMasked`, `line1`, `landmark`, `subCity`, `pin` (`lat`, `lng`), `zoneKey`, `isDefault` |
| `nextCursor` | string\|null | yes |  |

### `POST /me/addresses`: createAddress

Stage [A] · module `identity` · auth: customer session · `Idempotency-Key` required · success `201` · requirements IDN-006

Add an address. A landmark is required because street addresses are unreliable (BR-DEL). The pin is checked against the delivery zones.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `label` | string | no |  |
| `recipientName` | string | yes |  |
| `contactPhone` | string | yes | E.164 +251 |
| `line1` | string | yes |  |
| `landmark` | string | yes | Required |
| `subCity` | string | yes |  |
| `pin` | object | yes | `lat`, `lng` (inside Ethiopia and inside a delivery zone) |
| `isDefault` | bool | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `addressId` | id | yes |  |
| `zoneKey` | string | yes |  |

**Errors:** `VALIDATION_LANDMARK_REQUIRED`, `DELIVERY_PIN_OUT_OF_ZONE`, `DELIVERY_PIN_OUTSIDE_ETHIOPIA`, `AUTH_DEVICE_VERIFICATION_REQUIRED`, `VALIDATION_FAILED`

**Example request**

```json
{
  "label": "Home",
  "recipientName": "Selam Bekele",
  "contactPhone": "+251911223344",
  "line1": "Bole, near Edna Mall",
  "landmark": "Blue gate opposite the pharmacy",
  "subCity": "Bole",
  "pin": {
    "lat": 8.9951,
    "lng": 38.7863
  },
  "isDefault": true
}
```

**Example response**

```json
{
  "addressId": "0193f5a3-1a2b-7c3d-8e4f-5a6b7c8d9e01",
  "zoneKey": "BOLE"
}
```

### `PATCH /me/addresses/{addressId}`: updateAddress

Stage [A] · module `identity` · auth: customer session · `Idempotency-Key` required · success `200` · requirements IDN-006

Change an address. Orders already placed keep their own snapshot.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `label` | string | no |  |
| `recipientName` | string | no |  |
| `contactPhone` | string | no |  |
| `line1` | string | no |  |
| `landmark` | string | no |  |
| `subCity` | string | no |  |
| `pin` | object | no |  |
| `isDefault` | bool | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `addressId` | id | yes |  |
| `zoneKey` | string | yes |  |

**Errors:** `VALIDATION_LANDMARK_REQUIRED`, `DELIVERY_PIN_OUT_OF_ZONE`, `DELIVERY_PIN_OUTSIDE_ETHIOPIA`, `AUTH_DEVICE_VERIFICATION_REQUIRED`, `RESOURCE_NOT_FOUND`

### `DELETE /me/addresses/{addressId}`: deleteAddress

Stage [A] · module `identity` · auth: customer session · no idempotency key · success `204` · requirements IDN-006

Remove an address from the address book.

**Errors:** `RESOURCE_NOT_FOUND`

### `POST /me/privacy-requests`: createPrivacyRequest

Stage [A] · module `identity` · auth: customer session · `Idempotency-Key` required · success `201` · requirements IDN-007

Ask for access, export, correction, deletion or objection. Deletion is executed by key destruction after approval (PRM-003) and is refused while a legal hold exists.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `kind` | enum(ACCESS,EXPORT,CORRECTION,DELETION,OBJECTION) | yes |  |
| `note` | string | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `requestId` | id | yes |  |
| `status` | enum(RECEIVED) | yes |  |
| `dueAt` | timestamp | yes |  |

**Errors:** `PRIVACY_REQUEST_ON_HOLD`, `VALIDATION_FAILED`

### `GET /me/privacy-requests`: listMyPrivacyRequests

Stage [A] · module `identity` · auth: customer session · no idempotency key · success `200` · requirements IDN-007

The customer's own requests and their status.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `requestId`, `kind`, `status`, `receivedAt`, `dueAt`, `completedAt` |
| `nextCursor` | string\|null | yes |  |

### `GET /categories`: listCategories

Stage [0] · module `catalogue` · auth: public · no idempotency key · success `200` · requirements CAT-001

The category tree with VAT class hidden from the public view.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `categoryId`, `parentId`, `key`, `name`, `childCount` |

### `GET /products/{productId}`: getProduct

Stage [0] · module `catalogue` · auth: public · no idempotency key · success `200` · requirements CAT-002, CAT-015

Product detail: the product, its active variants (colours) and, for each, its offers (sizes) with availability, current price and published measurements. Only ACTIVE variants and non-retired offers are returned; KIDS products are hidden unless `catalogue.kids_enabled` is true (CAT-004).

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `productId` | id | yes |  |
| `title` | string | yes |  |
| `brand` | string | yes |  |
| `description` | string\|null | yes |  |
| `audience` | enum(WOMEN,MEN,UNISEX,GIRLS,BOYS) | yes |  |
| `categoryId` | id | yes |  |
| `variants` | array<object> | yes | `variantId`, `slug`, `colour`, `price` (money), `compareAt` (money or null), `images`, `originClass`, `offers` |
| `ratingSummary` | object\|null | yes | `average`, `count` (from reviews) |

**Errors:** `CONTENT_NOT_PUBLISHED`, `RESOURCE_NOT_FOUND`

**Example response**

```json
{
  "productId": "0193f400-0001-7002-8003-900400050006",
  "title": "Linen shirt",
  "brand": "Habesha Cotton",
  "description": null,
  "audience": "MEN",
  "categoryId": "0193f3ff-0000-7000-8000-000000000012",
  "variants": [
    {
      "variantId": "0193f400-0a0a-7b0b-8c0c-9d0d0e0e0f0f",
      "slug": "linen-shirt-sand",
      "colour": "Sand",
      "price": {
        "amountMinor": 345000,
        "currency": "ETB"
      },
      "compareAt": null,
      "images": [
        "https://img.example/0193f.../card.webp"
      ],
      "originClass": "IMPORTED",
      "offers": [
        {
          "offerId": "0193f400-1111-7222-8333-944455566677",
          "sizeLabel": "M",
          "available": true,
          "garmentMeasurements": {
            "chestMm": 560
          }
        }
      ]
    }
  ],
  "ratingSummary": {
    "average": 4.33,
    "count": 3
  }
}
```

### `GET /product-colours/{variantId}`: getVariant

Stage [0] · module `catalogue` · auth: public · no idempotency key · success `200` · requirements CAT-002, CAT-015

One variant by id with its offers and the sibling variants of the same product. A variant is also readable by slug at `/product-colours/by-slug/{slug}`, which returns the same body (CAT-015).

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `variantId` | id | yes |  |
| `productId` | id | yes |  |
| `slug` | string | yes |  |
| `colour` | string | yes |  |
| `price` | money | yes |  |
| `compareAt` | money\|null | yes |  |
| `offers` | array<object> | yes | `offerId`, `sizeLabel`, `available`, `garmentMeasurements` |
| `siblings` | array<object> | yes | `variantId`, `slug`, `colour`, `thumbnail` |

**Errors:** `CONTENT_NOT_PUBLISHED`, `RESOURCE_NOT_FOUND`

### `GET /product-colours/by-slug/{slug}`: getVariantBySlug

Stage [0] · module `catalogue` · auth: public · no idempotency key · success `200` · requirements CAT-002, CAT-015

Same response as `getVariant`; the slug is a public URL convenience and never a reference stored by another module (CAT-012).

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `variantId` | id | yes |  |
| `productId` | id | yes |  |
| `slug` | string | yes |  |
| `colour` | string | yes |  |
| `price` | money | yes |  |
| `compareAt` | money\|null | yes |  |
| `offers` | array<object> | yes |  |
| `siblings` | array<object> | yes |  |

**Errors:** `CONTENT_NOT_PUBLISHED`, `RESOURCE_NOT_FOUND`

### `POST /offers:resolve`: resolveOffers

Stage [0] · module `catalogue` · auth: anonymous cart cookie or customer session · no idempotency key · success `200` · requirements CAT-016

Bulk id resolution for the bag, orders and saved items. Retired or hidden offers are returned flagged unavailable, never dropped (CAT-014). A read; no idempotency key.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `offerIds` | array<id> | yes | 1 to 100 ids |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `offerId`, `variantId`, `productId`, `status` (ACTIVE, HIDDEN, RETIRED), `available` (bool) |

**Errors:** `VALIDATION_FAILED`

**Example request**

```json
{
  "offerIds": [
    "0193f400-1111-7222-8333-944455566677"
  ]
}
```

**Example response**

```json
{
  "items": [
    {
      "offerId": "0193f400-1111-7222-8333-944455566677",
      "variantId": "0193f400-0a0a-7b0b-8c0c-9d0d0e0e0f0f",
      "productId": "0193f400-0001-7002-8003-900400050006",
      "status": "ACTIVE",
      "available": true
    }
  ]
}
```

### `POST /variants:resolve`: resolveVariants

Stage [0] · module `catalogue` · auth: anonymous cart cookie or customer session · no idempotency key · success `200` · requirements CAT-016

Bulk resolution of variant ids to (variant, product, status). A read; no idempotency key.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `variantIds` | array<id> | yes | 1 to 100 ids |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `variantId`, `productId`, `status`, `slug` |

**Errors:** `VALIDATION_FAILED`

### `GET /product-colours`: searchVariants

Stage [A] · module `search` · auth: public · no idempotency key · success `200` · requirements SRC-004, SRC-005, SRC-006

Search and browse with filters, facets and sorting. Cursor pagination only; the sort is deterministic with ties broken by id (SRC-006). The body of `q` is normalised, tokenised, and matched with typo tolerance and synonyms (SRC-004).

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `q` | string | no |  |
| `categoryId` | id | no |  |
| `brand` | string | no |  |
| `size` | string | no |  |
| `colour` | string | no |  |
| `priceMin` | int | no |  |
| `priceMax` | int | no |  |
| `audience` | enum(WOMEN,MEN,UNISEX,GIRLS,BOYS) | no |  |
| `creatorId` | id | no |  |
| `sort` | enum(RELEVANCE,NEWEST,PRICE_ASC,PRICE_DESC) | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `variantId`, `productId`, `title`, `brand`, `colour`, `price` (money), `compareAt`, `thumbnail`, `available` |
| `facets` | object | yes | Counts for category, brand, size, colour, price band |
| `nextCursor` | string\|null | yes |  |
| `totalEstimate` | int | yes |  |

**Errors:** `VALIDATION_FAILED`

### `GET /search-suggestions`: listSearchSuggestions

Stage [A] · module `search` · auth: public · no idempotency key · success `200` · requirements SRC-007

Prefix suggestions from products, brands and categories within `SEARCH_P95_BUDGET_MS`.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `q` | string | yes | At least 2 characters |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `text`, `kind` (PRODUCT, BRAND, CATEGORY), `targetId` |

**Errors:** `VALIDATION_FAILED`

### `GET /creators`: listCreators

Stage [A] · module `creators` · auth: public · no idempotency key · success `200` · requirements CRT-009

Public list of ACTIVE creators.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `creatorId`, `handle`, `displayName`, `avatarUrl`, `followerCount` |
| `nextCursor` | string\|null | yes |  |

### `GET /creators/{handle}`: getCreator

Stage [A] · module `creators` · auth: public · no idempotency key · success `200` · requirements CRT-009

Public creator page data. The handle is a public URL convenience; looks and follows reference `creatorId`.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `creatorId` | id | yes |  |
| `handle` | string | yes |  |
| `displayName` | string | yes |  |
| `bio` | string\|null | yes |  |
| `links` | array<object> | yes |  |
| `avatarUrl` | string\|null | yes |  |
| `followerCount` | int | yes |  |

**Errors:** `CREATOR_NOT_FOUND`

### `GET /creators/{handle}/looks`: listCreatorLooks

Stage [A] · module `creators` · auth: public · no idempotency key · success `200` · requirements CRT-009, CRT-007

Published looks of a creator. A look with no available item is omitted (CRT-007).

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `lookId`, `title`, `coverImageUrl`, `disclosureLabel`, `publishedAt` |
| `nextCursor` | string\|null | yes |  |

**Errors:** `CREATOR_NOT_FOUND`

### `GET /creators/{handle}/closet`: listCreatorCloset

Stage [A] · module `creators` · auth: public · no idempotency key · success `200` · requirements CRT-008

The creator's closet picks. Picks of inactive variants are omitted (CRT-008).

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `variantId`, `productId`, `note`, `price` (money), `thumbnail` |
| `nextCursor` | string\|null | yes |  |

**Errors:** `CREATOR_NOT_FOUND`

### `GET /looks/{lookId}`: getLook

Stage [A] · module `creators` · auth: public · no idempotency key · success `200` · requirements CRT-009, CRT-006

One published look with its photos, the disclosure label and the exact items (variant and offer) with live price and availability. Carries the attribution link used by `POST /attribution-touches`.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `lookId` | id | yes |  |
| `creatorId` | id | yes |  |
| `title` | string | yes |  |
| `description` | string\|null | yes |  |
| `disclosureLabel` | string | yes |  |
| `assets` | array<object> | yes | `url`, `position` |
| `items` | array<object> | yes | `variantId`, `offerId`, `note`, `price` (money), `available` |
| `publishedAt` | timestamp | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`

### `GET /pages/{slug}`: getPage

Stage [A] · module `content` · auth: public · no idempotency key · success `200` · requirements CNT-001, CNT-005

A published page. A preview token (`previewToken` query) shows a draft without caching until it expires after `CONTENT_PREVIEW_TTL_MINUTES`.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `previewToken` | string | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `pageId` | id | yes |  |
| `slug` | string | yes |  |
| `kind` | enum(HOME,LANDING,POLICY,HELP,SIZE_GUIDE) | yes |  |
| `title` | string | yes |  |
| `versionNo` | int | yes |  |
| `effectiveFrom` | timestamp\|null | yes |  |
| `blocks` | array<object> | yes | `blockType`, `data` |

**Errors:** `CONTENT_NOT_PUBLISHED`

### `GET /config/public`: getPublicConfig

Stage [A] · module `config` · auth: public · no idempotency key · success `200` · requirements CFG-004

Non-secret configuration for the storefront and apps: feature flags in effect, limits shown in the interface, minimum app version. Secrets are never returned.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `flags` | object | yes |  |
| `values` | object | yes |  |
| `minimumAppVersion` | string | yes |  |
| `maintenance` | bool | yes |  |

### `GET /carts/current`: getCart

Stage [0] · module `checkout` · auth: anonymous cart cookie or customer session · no idempotency key · success `200` · requirements CHK-001, CHK-003

The current cart, re-priced and revalidated. An anonymous cart is identified by a random cookie id and merges into the customer's cart on sign-in, summing quantities up to the line maximum (CHK-001).

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `cartId` | id | yes |  |
| `lines` | array<object> | yes | `offerId`, `variantId`, `productId`, `title`, `sizeLabel`, `quantity`, `unitPrice` (money), `lineTotal` (money), `available` |
| `totals` | object | yes | `itemsGross`, `discount`, `delivery`, `total` (all money) |
| `promo` | object\|null | yes | `code`, `explanationLines` |

**Example response**

```json
{
  "cartId": "0193f5a4-0000-7a00-8b00-c0d0e0f01020",
  "lines": [
    {
      "offerId": "0193f400-1111-7222-8333-944455566677",
      "variantId": "0193f400-0a0a-7b0b-8c0c-9d0d0e0e0f0f",
      "productId": "0193f400-0001-7002-8003-900400050006",
      "title": "Linen shirt",
      "sizeLabel": "M",
      "quantity": 1,
      "unitPrice": {
        "amountMinor": 345000,
        "currency": "ETB"
      },
      "lineTotal": {
        "amountMinor": 345000,
        "currency": "ETB"
      },
      "available": true
    }
  ],
  "totals": {
    "itemsGross": {
      "amountMinor": 345000,
      "currency": "ETB"
    },
    "discount": {
      "amountMinor": 0,
      "currency": "ETB"
    },
    "delivery": {
      "amountMinor": 0,
      "currency": "ETB"
    },
    "total": {
      "amountMinor": 345000,
      "currency": "ETB"
    }
  },
  "promo": null
}
```

### `PUT /carts/current/lines/{offerId}`: setCartLine

Stage [0] · module `checkout` · auth: anonymous cart cookie or customer session · `Idempotency-Key` required · success `200` · requirements CHK-002, CHK-003

Set the quantity of an offer in the cart; 0 removes the line. The maximum per line is `CART_MAX_QTY_PER_LINE`. The cart is re-priced; a total that changed since the client last saw it returns `CART_PRICE_CHANGED` with the new totals instead of applying silently (CHK-003).

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `quantity` | int | yes | 0 to `CART_MAX_QTY_PER_LINE` |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `cartId` | id | yes |  |
| `lines` | array<object> | yes |  |
| `totals` | object | yes |  |

**Errors:** `CATALOGUE_OFFER_NOT_FOUND`, `CATALOGUE_OFFER_UNAVAILABLE`, `STOCK_INSUFFICIENT`, `CART_PRICE_CHANGED`, `VALIDATION_FAILED`

**Example request**

```json
{
  "quantity": 2
}
```

### `POST /checkout-sessions`: createCheckoutSession

Stage [0] · module `checkout` · auth: customer session · `Idempotency-Key` required · success `201` · requirements CHK-004

Snapshot the cart into a checkout session: lines, prices, VAT decomposition, delivery fee for the chosen address and totals, plus the seller identity, delivery time and return policy that must be shown (CHK-009). The session reserves stock for `CHECKOUT_RESERVATION_TTL_MINUTES`. Editing the cart supersedes the session.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `addressId` | id | yes |  |
| `deliveryWindow` | object | no | `startsAt`, `endsAt` from the offered windows |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `checkoutSessionId` | id | yes |  |
| `expiresAt` | timestamp | yes |  |
| `lines` | array<object> | yes |  |
| `totals` | object | yes | `itemsGross`, `discount`, `delivery`, `total`, `vatTotal` (all money) |
| `delivery` | object | yes | `zoneKey`, `fee` (money), `earliestWindow` |
| `seller` | object | yes | `name`, `tinMasked`, `address` |
| `returnPolicyPage` | string | yes | Slug of the policy page in force |
| `paymentMethods` | array<object> | yes | `method`, `available`, `walletLimit` (money or null) |

**Errors:** `CART_EMPTY`, `STOCK_INSUFFICIENT`, `CART_PRICE_CHANGED`, `CART_PROMO_EXPIRED`, `CHECKOUT_DELIVERY_UNAVAILABLE`, `DELIVERY_PIN_OUT_OF_ZONE`, `RISK_STEP_UP_REQUIRED`, `PAYMENT_WALLET_LIMIT_EXCEEDED`, `AUTH_DEVICE_VERIFICATION_REQUIRED`

**Example request**

```json
{
  "addressId": "0193f5a3-1a2b-7c3d-8e4f-5a6b7c8d9e01"
}
```

### `POST /orders`: placeOrder

Stage [0] · module `orders` · auth: customer session · `Idempotency-Key` required · success `201` · requirements CHK-005, CHK-004

Place an order from a checkout session in one transaction (CONSISTENCY_AND_SAGAS section 1): order and lines with snapshots, stock reservation converted, payment intent created. The same `Idempotency-Key` returns the first response. A review step (`CHECKOUT_REVIEW_REQUIRED`) must have been acknowledged on the session.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `checkoutSessionId` | id | yes |  |
| `paymentMethod` | string | yes | One of the methods offered by the session |
| `reviewAcknowledged` | bool | yes | Must be true |
| `policyVersionIds` | array<id> | yes | Versions of the terms and returns pages the customer saw (CNT-007) |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `orderId` | id | yes |  |
| `orderNo` | string | yes |  |
| `status` | enum(PENDING_PAYMENT) | yes |  |
| `payment` | object | yes | `intentId`, `action` (REDIRECT, POLL, STAFF_MATCH), `redirectUrl`, `bankReference`, `expiresAt` |
| `totals` | object | yes |  |

**Errors:** `CHECKOUT_REVIEW_REQUIRED`, `CART_PRICE_CHANGED`, `STOCK_INSUFFICIENT`, `RISK_STEP_UP_REQUIRED`, `RISK_REVIEW_REQUIRED`, `PAYMENT_PROVIDER_UNAVAILABLE`, `PAYMENT_WALLET_LIMIT_EXCEEDED`, `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

**Example request**

```json
{
  "checkoutSessionId": "0193f5a5-0000-7a00-8b00-c0d0e0f01021",
  "paymentMethod": "CHAPA_WALLET",
  "reviewAcknowledged": true,
  "policyVersionIds": [
    "0193f3f0-0000-7000-8000-000000000a01",
    "0193f3f0-0000-7000-8000-000000000a02"
  ]
}
```

**Example response**

```json
{
  "orderId": "0193f5a6-7c0e-7a52-8e4b-2b9d6f3c7e11",
  "orderNo": "ZL-4K7M2-Q",
  "status": "PENDING_PAYMENT",
  "payment": {
    "intentId": "0193f5a6-7c11-7c0a-8d33-9f1e2b4c5d66",
    "action": "REDIRECT",
    "redirectUrl": "https://checkout.provider.example/pay/abc123",
    "bankReference": null,
    "expiresAt": "2026-12-03T10:30:00Z"
  },
  "totals": {
    "itemsGross": {
      "amountMinor": 345000,
      "currency": "ETB"
    },
    "discount": {
      "amountMinor": 0,
      "currency": "ETB"
    },
    "delivery": {
      "amountMinor": 0,
      "currency": "ETB"
    },
    "total": {
      "amountMinor": 345000,
      "currency": "ETB"
    }
  }
}
```

### `GET /orders`: listMyOrders

Stage [0] · module `orders` · auth: customer session · no idempotency key · success `200` · requirements ORD-001

The customer's orders, newest first.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `orderId`, `orderNo`, `status`, `placedAt`, `total` (money), `lineCount` |
| `nextCursor` | string\|null | yes |  |

### `GET /orders/{orderId}`: getMyOrder

Stage [0] · module `orders` · auth: customer session · no idempotency key · success `200` · requirements ORD-001

One order with line snapshots, totals and the timeline of events. Order status is derived from line status (ORD-001).

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `orderId` | id | yes |  |
| `orderNo` | string | yes |  |
| `status` | enum(PENDING_PAYMENT,APPROVED,IN_FULFILMENT,SHIPPED,DELIVERED,CLOSED,CANCELLED,EXPIRED) | yes |  |
| `placedAt` | timestamp | yes |  |
| `lines` | array<object> | yes | `orderLineId`, `offerId`, `variantId`, `title`, `sizeLabel`, `quantity`, `unitPrice`, `discount`, `lineGross`, `status` |
| `totals` | object | yes | `itemsGross`, `discount`, `delivery`, `total`, `vatTotal` |
| `timeline` | array<object> | yes | `eventType`, `occurredAt`, `lineId` |

**Errors:** `ORDER_NOT_FOUND`

### `POST /orders/{orderId}/cancellations`: cancelMyOrder

Stage [0] · module `orders` · auth: customer session · `Idempotency-Key` required · success `200` · requirements ORD-005

Cancel until the lines are PICKED: stock is released and a refund starts if paid. After PICKED the request becomes an intercept request for staff (`ORDER_CANNOT_CANCEL` with `interceptOffered`).

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `reasonCode` | string | yes |  |
| `note` | string | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `orderId` | id | yes |  |
| `status` | enum(CANCELLED) | yes |  |
| `refundId` | id\|null | yes |  |

**Errors:** `ORDER_CANNOT_CANCEL`, `ORDER_NOT_FOUND`, `ORDER_INVALID_TRANSITION`

### `GET /orders/{orderId}/payment-status`: getPaymentStatus

Stage [0] · module `payments` · auth: customer session · no idempotency key · success `200` · requirements PAY-004, PAY-005

Poll after a redirect or wallet prompt. `PENDING_CONFIRMATION` and `UNKNOWN` are normal states, not errors (PAY-005).

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `orderId` | id | yes |  |
| `intentStatus` | enum(CREATED,REQUIRES_ACTION,PROCESSING,SUCCEEDED,FAILED,EXPIRED,CANCELLED,UNKNOWN) | yes |  |
| `action` | enum(REDIRECT,POLL,STAFF_MATCH)\|null | yes |  |
| `nextPollAfterSeconds` | int | yes |  |
| `failureCode` | string\|null | yes |  |

**Errors:** `ORDER_NOT_FOUND`

**Example response**

```json
{
  "orderId": "0193f5a6-7c0e-7a52-8e4b-2b9d6f3c7e11",
  "intentStatus": "PROCESSING",
  "action": "POLL",
  "nextPollAfterSeconds": 3,
  "failureCode": null
}
```

### `POST /payment-intents/{intentId}/actions`: retryPayment

Stage [A] · module `payments` · auth: customer session · `Idempotency-Key` required · success `200` · requirements PAY-012

Retry or change the method of an open intent that failed or expired while the order still holds its reservation. At most one open intent exists per order (PAY-002).

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `method` | string | yes | A method currently offered |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `intentId` | id | yes |  |
| `action` | enum(REDIRECT,POLL,STAFF_MATCH) | yes |  |
| `redirectUrl` | string\|null | yes |  |
| `expiresAt` | timestamp | yes |  |

**Errors:** `PAYMENT_PROVIDER_UNAVAILABLE`, `PAYMENT_WALLET_LIMIT_EXCEEDED`, `PAYMENT_REFERENCE_REUSED`, `STATE_INVALID_TRANSITION`, `RESOURCE_NOT_FOUND`

### `GET /orders/{orderId}/invoices`: listMyInvoices

Stage [A] · module `invoicing` · auth: customer session · no idempotency key · success `200` · requirements FIS-007

Registered invoices and credit notes of the order with secure links that open without signing in.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `documentId`, `docType` (INVOICE, CREDIT_NOTE), `number`, `status`, `total` (money), `linkUrl`, `issuedAt` |

**Errors:** `ORDER_NOT_FOUND`, `FISCAL_REGISTRATION_PENDING`

### `GET /orders/{orderId}/delivery`: getMyDelivery

Stage [A] · module `delivery` · auth: customer session · no idempotency key · success `200` · requirements DEL-006

Delivery status, window and tracking. The one-time delivery code is sent by SMS only and is never in this response.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `deliveryId` | id\|null | yes |  |
| `status` | string\|null | yes |  |
| `window` | object\|null | yes | `startsAt`, `endsAt` |
| `trackingNo` | string\|null | yes |  |
| `attempts` | int | yes |  |
| `events` | array<object> | yes | `status`, `occurredAt` |

**Errors:** `ORDER_NOT_FOUND`

### `POST /orders/{orderId}/returns`: createReturn

Stage [A] · module `returns` · auth: customer session · `Idempotency-Key` required · success `201` · requirements RET-001, RET-002

Request a return of delivered lines. Eligibility (window, category exclusions, condition, statutory floor) is evaluated first; a defect needs a photo. Size problems offer an exchange before a refund (RET-005).

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `lines` | array<object> | yes | `orderLineId`, `quantity`, `reasonCode` (BR-RET-007), `photoAssetIds` (required for DEFECTIVE) |
| `customerNote` | string | no |  |
| `preferredPickup` | object | no | `startsAt`, `endsAt` |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `returnId` | id | yes |  |
| `status` | enum(REQUESTED) | yes |  |
| `windowEndsAt` | timestamp | yes |  |
| `exchangeOffered` | bool | yes |  |

**Errors:** `RETURN_WINDOW_CLOSED`, `RETURN_NOT_ELIGIBLE`, `VALIDATION_FAILED`, `ORDER_NOT_FOUND`

**Example request**

```json
{
  "lines": [
    {
      "orderLineId": "0193f5a2-7c10-7f01-a2b3-c4d5e6f70811",
      "quantity": 1,
      "reasonCode": "TOO_SMALL"
    }
  ],
  "customerNote": "Runs small"
}
```

**Example response**

```json
{
  "returnId": "0193f600-0000-7a00-8b00-c0d0e0f01099",
  "status": "REQUESTED",
  "windowEndsAt": "2026-12-12T14:02:10Z",
  "exchangeOffered": true
}
```

### `GET /me/returns/{returnId}`: getMyReturn

Stage [A] · module `returns` · auth: customer session · no idempotency key · success `200` · requirements RET-001

The customer's view of one return. Staff read the same case through `GET /returns/{returnId}`.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `returnId` | id | yes |  |
| `orderId` | id | yes |  |
| `status` | string | yes |  |
| `lines` | array<object> | yes |  |
| `refund` | object\|null | yes | `amount` (money), `status` |
| `timeline` | array<object> | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`

### `POST /attribution-touches`: recordAttributionTouch

Stage [A] · module `attribution` · auth: public · `Idempotency-Key` required · success `202` · requirements ATT-001

Record a click from a look, creator page or creator code. The body carries only ids and the rotating anonymous visit token; no personal data (ATT-001).

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `creatorId` | id | yes |  |
| `lookId` | id | no |  |
| `source` | enum(LOOK,CREATOR_PAGE,CODE,LINK) | yes |  |
| `visitToken` | string | yes | Rotates at least every 24 hours (ANL-004) |
| `campaignId` | id | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `touchId` | id | yes |  |

**Errors:** `VALIDATION_FAILED`, `CREATOR_NOT_FOUND`

### `POST /events`: ingestAnalyticsEvents

Stage [A] · module `analytics-events` · auth: public · no idempotency key · success `202` · requirements ANL-002, ANL-003

Analytics intake, only with the customer's ANALYTICS consent. Fire and forget: the endpoint never blocks the user flow, is size limited (`ANALYTICS_EVENT_MAX_BYTES`) and rate limited. Unknown events or properties are rejected as a whole.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `events` | array<object> | yes | `name`, `version`, `anonymousId`, `occurredAt`, `properties` (declared per event; no free text) |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `accepted` | int | yes |  |

**Errors:** `ANALYTICS_EVENT_REJECTED`

**Example request**

```json
{
  "events": [
    {
      "name": "product_viewed",
      "version": 1,
      "anonymousId": "a1b2c3d4",
      "occurredAt": "2026-12-03T10:00:00Z",
      "properties": {
        "productId": "0193f400-0001-7002-8003-900400050006"
      }
    }
  ]
}
```

**Example response**

```json
{
  "accepted": 1
}
```

### `POST /support-cases`: createSupportCase

Stage [A] · module `support` · auth: customer session · `Idempotency-Key` required · success `201` · requirements SUP-001

The customer opens a case, optionally about an order or a return.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `category` | string | yes |  |
| `subject` | string | yes |  |
| `message` | string | yes |  |
| `orderId` | id | no |  |
| `returnId` | id | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `caseId` | id | yes |  |
| `caseNo` | string | yes |  |
| `status` | enum(OPEN) | yes |  |

**Errors:** `VALIDATION_FAILED`, `ORDER_NOT_FOUND`

### `GET /support-cases/{caseId}`: getMySupportCase

Stage [A] · module `support` · auth: customer session · no idempotency key · success `200` · requirements SUP-001

The customer's view of a case: status and customer-visible notes only.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `caseId` | id | yes |  |
| `caseNo` | string | yes |  |
| `status` | enum(OPEN,PENDING_CUSTOMER,PENDING_INTERNAL,RESOLVED,CLOSED) | yes |  |
| `subject` | string | yes |  |
| `notes` | array<object> | yes | `authorKind` (CUSTOMER, STAFF), `body`, `createdAt` |

**Errors:** `RESOURCE_NOT_FOUND`

### `POST /support-cases/{caseId}/messages`: addSupportCaseMessage

Stage [A] · module `support` · auth: customer session · `Idempotency-Key` required · success `201` · requirements SUP-001

The customer adds a message to their case.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `body` | string | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `noteId` | id | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`, `VALIDATION_FAILED`
