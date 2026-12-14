# API contracts: Stage C: reviews, saved items, boards, follows, fit, recommendations and consents

Conventions, field types and the rules every route here obeys are in [README.md](README.md). This file is the only place these routes are defined; [../API_SURFACE.md](../API_SURFACE.md) lists them.

## Contents

- [`GET /products/{productId}/reviews`: listProductReviews](#get-productsproductidreviews-listproductreviews)
- [`POST /products/{productId}/reviews`: createReview](#post-productsproductidreviews-createreview)
- [`PATCH /reviews/{reviewId}`: updateReview](#patch-reviewsreviewid-updatereview)
- [`DELETE /reviews/{reviewId}`: deleteReview](#delete-reviewsreviewid-deletereview)
- [`POST /reviews/{reviewId}/votes`: voteReview](#post-reviewsreviewidvotes-votereview)
- [`POST /reviews/{reviewId}/reports`: reportReview](#post-reviewsreviewidreports-reportreview)
- [`GET /review-moderation-queue`: listReviewModerationQueue](#get-review-moderation-queue-listreviewmoderationqueue)
- [`POST /reviews/{reviewId}/moderation-decisions`: decideReviewModeration](#post-reviewsreviewidmoderation-decisions-decidereviewmoderation)
- [`GET /me/saved-items`: listSavedItems](#get-mesaved-items-listsaveditems)
- [`PUT /me/saved-items/{variantId}`: saveItem](#put-mesaved-itemsvariantid-saveitem)
- [`DELETE /me/saved-items/{variantId}`: removeSavedItem](#delete-mesaved-itemsvariantid-removesaveditem)
- [`POST /me/saved-items/merges`: mergeAnonymousSavedItems](#post-mesaved-itemsmerges-mergeanonymoussaveditems)
- [`GET /me/boards`: listBoards](#get-meboards-listboards)
- [`POST /me/boards`: createBoard](#post-meboards-createboard)
- [`PATCH /me/boards/{boardId}`: updateBoard](#patch-meboardsboardid-updateboard)
- [`DELETE /me/boards/{boardId}`: deleteBoard](#delete-meboardsboardid-deleteboard)
- [`GET /boards/{shareToken}`: getSharedBoard](#get-boardssharetoken-getsharedboard)
- [`POST /me/boards/{boardId}/shares`: createBoardShare](#post-meboardsboardidshares-createboardshare)
- [`DELETE /me/boards/{boardId}/shares`: revokeBoardShare](#delete-meboardsboardidshares-revokeboardshare)
- [`GET /me/follows`: listFollows](#get-mefollows-listfollows)
- [`PUT /me/follows/{creatorId}`: followCreator](#put-mefollowscreatorid-followcreator)
- [`DELETE /me/follows/{creatorId}`: unfollowCreator](#delete-mefollowscreatorid-unfollowcreator)
- [`GET /me/feed`: getFeed](#get-mefeed-getfeed)
- [`GET /products/{productId}/fit-summary`: getFitSummary](#get-productsproductidfit-summary-getfitsummary)
- [`POST /fit-feedback`: createFitFeedback](#post-fit-feedback-createfitfeedback)
- [`GET /products/{productId}/recommended-size`: getRecommendedSize](#get-productsproductidrecommended-size-getrecommendedsize)
- [`GET /products/{productId}/related`: listRelatedProducts](#get-productsproductidrelated-listrelatedproducts)
- [`GET /me/recommendations`: listRecommendations](#get-merecommendations-listrecommendations)
- [`GET /me/privacy-consents`: listPrivacyConsents](#get-meprivacy-consents-listprivacyconsents)
- [`PUT /me/privacy-consents/{purpose}`: setPrivacyConsent](#put-meprivacy-consentspurpose-setprivacyconsent)
- [`POST /consent-linking-requests`: createConsentLinkingRequest](#post-consent-linking-requests-createconsentlinkingrequest)

### `GET /products/{productId}/reviews`: listProductReviews

Stage [C] · module `reviews` · auth: public · no idempotency key · success `200` · requirements REV-001, REV-002

Published reviews for a product, with rating summary. Only reviews from verified purchasers are shown.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `rating` | int | no | 1 to 5 |
| `sort` | enum(NEWEST,HELPFUL) | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `summary` | object | yes | `average`, `count`, `distribution` |
| `items` | array<object> | yes | `reviewId`, `rating`, `title`, `body`, `sizePurchased`, `fitRating`, `helpfulCount`, `createdAt`, `displayName` |
| `nextCursor` | string\|null | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`

### `POST /products/{productId}/reviews`: createReview

Stage [C] · module `reviews` · auth: customer session · `Idempotency-Key` required · success `201` · requirements REV-001, REV-003

Create a review. Allowed only after a delivered order containing a variant of this product; one review per customer per product.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `orderLineId` | id | yes |  |
| `rating` | int | yes | 1 to 5 |
| `title` | string | no | Up to 80 characters |
| `body` | string | no | Up to 2000 characters |
| `photoAssetIds` | array<id> | no | Up to 3 uploaded images |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `reviewId` | id | yes |  |
| `status` | enum(PENDING_MODERATION) | yes |  |

**Errors:** `REVIEW_NOT_ELIGIBLE`, `CONFLICT_DUPLICATE`, `VALIDATION_FAILED`

### `PATCH /reviews/{reviewId}`: updateReview

Stage [C] · module `reviews` · auth: customer session · `Idempotency-Key` required · success `200` · requirements REV-001

Edit own review within the edit window; it returns to moderation.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `rating` | int | no |  |
| `title` | string | no |  |
| `body` | string | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `reviewId` | id | yes |  |
| `status` | enum(PENDING_MODERATION) | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`, `STATE_INVALID_TRANSITION`

### `DELETE /reviews/{reviewId}`: deleteReview

Stage [C] · module `reviews` · auth: customer session · no idempotency key · success `204` · requirements REV-001

Withdraw own review.

**Errors:** `RESOURCE_NOT_FOUND`

### `POST /reviews/{reviewId}/votes`: voteReview

Stage [C] · module `reviews` · auth: customer session · `Idempotency-Key` required · success `200` · requirements REV-004

Mark a review helpful. One vote per customer; repeating the call is a no-op.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `helpfulCount` | int | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`

### `POST /reviews/{reviewId}/reports`: reportReview

Stage [C] · module `reviews` · auth: customer session · `Idempotency-Key` required · success `202` · requirements REV-005

Report a review for moderation.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `reason` | enum(ABUSIVE,PERSONAL_DATA,OFF_TOPIC,FAKE) | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `stateCode` | enum(ACCEPTED) | yes |  |

### `GET /review-moderation-queue`: listReviewModerationQueue

Stage [C] · module `reviews` · auth: staff session, permission `reviews.moderate` · no idempotency key · success `200` · requirements REV-005

Reviews waiting for moderation, oldest first.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `status` | enum(PENDING_MODERATION,REPORTED) | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `reviewId`, `productId`, `status`, `reportCount`, `createdAt` |
| `nextCursor` | string\|null | yes |  |

### `POST /reviews/{reviewId}/moderation-decisions`: decideReviewModeration

Stage [C] · module `reviews` · auth: staff session, permission `reviews.moderate` · `Idempotency-Key` required · success `200` · requirements REV-005, REV-006

Publish or reject a review. Rejections store a reason; the customer is notified.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `decision` | enum(PUBLISH,REJECT) | yes |  |
| `reason` | string | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `reviewId` | id | yes |  |
| `status` | enum(PUBLISHED,REJECTED) | yes |  |

**Errors:** `STATE_INVALID_TRANSITION`, `RESOURCE_NOT_FOUND`

### `GET /me/saved-items`: listSavedItems

Stage [C] · module `saved-items` · auth: customer session · no idempotency key · success `200` · requirements SAV-001, CAT-017

Saved items with live price and availability resolved through the catalogue facade.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `boardId` | id | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `savedItemId`, `variantId`, `offerId` (null when none is preferred), `boardId`, `availability`, `price` (money), `savedAt` |
| `nextCursor` | string\|null | yes |  |

### `PUT /me/saved-items/{variantId}`: saveItem

Stage [C] · module `saved-items` · auth: customer session · `Idempotency-Key` required · success `200` · requirements SAV-001, CAT-017

Save a variant. Stores `variantId` and an optional preferred `offerId`, never an offer alone. Repeating the call is a no-op.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `offerId` | id | no |  |
| `boardId` | id | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `savedItemId` | id | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`, `VALIDATION_FAILED`

### `DELETE /me/saved-items/{variantId}`: removeSavedItem

Stage [C] · module `saved-items` · auth: customer session · no idempotency key · success `204` · requirements SAV-001

Remove a saved item.

**Errors:** `RESOURCE_NOT_FOUND`

### `POST /me/saved-items/merges`: mergeAnonymousSavedItems

Stage [C] · module `saved-items` · auth: customer session · `Idempotency-Key` required · success `200` · requirements SAV-002

Merge items saved on a device before sign-in into the account.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `variantId`, `offerId?` |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `merged` | int | yes |  |
| `skipped` | int | yes |  |

### `GET /me/boards`: listBoards

Stage [C] · module `saved-items` · auth: customer session · no idempotency key · success `200` · requirements SAV-003

The customer's boards.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `boardId`, `name`, `itemCount` |

### `POST /me/boards`: createBoard

Stage [C] · module `saved-items` · auth: customer session · `Idempotency-Key` required · success `201` · requirements SAV-003

Create a board. Boards are private; sharing is Stage E (SAV-004).

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `name` | string | yes | 1 to 60 characters |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `boardId` | id | yes |  |

**Errors:** `VALIDATION_FAILED`

### `PATCH /me/boards/{boardId}`: updateBoard

Stage [C] · module `saved-items` · auth: customer session · `Idempotency-Key` required · success `200` · requirements SAV-003

Rename a board.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `name` | string | yes | 1 to 60 characters |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `boardId` | id | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`

### `DELETE /me/boards/{boardId}`: deleteBoard

Stage [C] · module `saved-items` · auth: customer session · no idempotency key · success `204` · requirements SAV-003

Delete a board. Items move to the default list.

**Errors:** `RESOURCE_NOT_FOUND`

### `GET /boards/{shareToken}`: getSharedBoard

Stage [E] · module `saved-items` · auth: public · no idempotency key · success `200` · requirements SAV-004

A shared board by its unguessable token. It shows items and live availability, never the owner's identity.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `name` | string | yes |  |
| `items` | array<object> | yes | `productId`, `variantId`, `availability`, `price` (money) |

**Errors:** `RESOURCE_NOT_FOUND`

### `POST /me/boards/{boardId}/shares`: createBoardShare

Stage [E] · module `saved-items` · auth: customer session · `Idempotency-Key` required · success `201` · requirements SAV-004

Create a share link for one board. The token has at least 128 bits of randomness and is shown once.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `shareToken` | string | yes |  |
| `createdAt` | timestamp | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`

### `DELETE /me/boards/{boardId}/shares`: revokeBoardShare

Stage [E] · module `saved-items` · auth: customer session · no idempotency key · success `204` · requirements SAV-004

Revoke the share link. The old token stops working at once.

**Errors:** `RESOURCE_NOT_FOUND`

### `GET /me/follows`: listFollows

Stage [C] · module `social` · auth: customer session · no idempotency key · success `200` · requirements SOC-001

Creators the customer follows.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `creatorId`, `handle`, `followedAt` |

### `PUT /me/follows/{creatorId}`: followCreator

Stage [C] · module `social` · auth: customer session · `Idempotency-Key` required · success `200` · requirements SOC-001

Follow a creator. Repeating the call is a no-op.

**Errors:** `RESOURCE_NOT_FOUND`

### `DELETE /me/follows/{creatorId}`: unfollowCreator

Stage [C] · module `social` · auth: customer session · no idempotency key · success `204` · requirements SOC-001

Unfollow.

### `GET /me/feed`: getFeed

Stage [C] · module `social` · auth: customer session · no idempotency key · success `200` · requirements SOC-002

New looks from followed creators, newest first. Looks with no available item are omitted (CRT-007).

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `lookId`, `creatorId`, `publishedAt`, `availableItemCount` |
| `nextCursor` | string\|null | yes |  |

### `GET /products/{productId}/fit-summary`: getFitSummary

Stage [C] · module `fit` · auth: public · no idempotency key · success `200` · requirements FIT-002

Aggregated fit feedback: share saying small, true to size, large. Shown only above the minimum sample size.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `sampleSize` | int | yes |  |
| `runsSmall` | number | yes |  |
| `trueToSize` | number | yes |  |
| `runsLarge` | number | yes |  |

Below `FIT_MIN_SAMPLE` the response has `sampleSize` and no percentages.

### `POST /fit-feedback`: createFitFeedback

Stage [C] · module `fit` · auth: customer session · `Idempotency-Key` required · success `201` · requirements FIT-001

Record how a delivered size fitted. One entry per order line.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `orderLineId` | id | yes |  |
| `fit` | enum(SMALL,TRUE_TO_SIZE,LARGE) | yes |  |
| `heightCm` | int | no |  |
| `usualSize` | string | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `feedbackId` | id | yes |  |

**Errors:** `REVIEW_NOT_ELIGIBLE`, `CONFLICT_DUPLICATE`, `VALIDATION_FAILED`

### `GET /products/{productId}/recommended-size`: getRecommendedSize

Stage [C] · module `fit` · auth: anonymous cart cookie or customer session · no idempotency key · success `200` · requirements FIT-003

A size suggestion from the customer's own past feedback and the product's measurements. Returns no suggestion when data is insufficient.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `suggestedOfferId` | id\|null | yes |  |
| `basis` | enum(OWN_HISTORY,PRODUCT_FEEDBACK,NONE) | yes |  |

### `GET /products/{productId}/related`: listRelatedProducts

Stage [C] · module `recommendations` · auth: public · no idempotency key · success `200` · requirements RCM-001

Related items by category, brand and co-viewed signals. Same response shape as a product list.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `productId`, `title`, `price` (money), `imageUrl` |

### `GET /me/recommendations`: listRecommendations

Stage [C] · module `recommendations` · auth: customer session · no idempotency key · success `200` · requirements RCM-002

Personal recommendations. Returns the non-personal fallback list when the customer has not consented to personalisation.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `placement` | enum(HOME,PRODUCT,BAG) | yes |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `productId`, `reason` |
| `personalised` | bool | yes |  |

### `GET /me/privacy-consents`: listPrivacyConsents

Stage [C] · module `identity` · auth: customer session · no idempotency key · success `200` · requirements IDN-011

Analytics and personalisation consents with wording version. Marketing consents are in `/me/consents`.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `purpose` (ANALYTICS, PERSONALISATION), `granted`, `wordingVersion`, `updatedAt` |

### `PUT /me/privacy-consents/{purpose}`: setPrivacyConsent

Stage [C] · module `identity` · auth: customer session · `Idempotency-Key` required · success `200` · requirements IDN-011, IDN-013

Grant or withdraw. Withdrawal deletes derived personalisation data within the configured period.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `granted` | bool | yes |  |
| `wordingVersion` | string | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `purpose` | string | yes |  |
| `granted` | bool | yes |  |

**Errors:** `VALIDATION_FAILED`

### `POST /consent-linking-requests`: createConsentLinkingRequest

Stage [C] · module `identity` · auth: staff session, permission `identity.consent.link` · `Idempotency-Key` required · success `202` · requirements IDN-012

Staff tool to link a pre-sign-in anonymous visit token to an account when the customer asked for it. Requires approval and writes an audit entry.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `customerId` | id | yes |  |
| `visitTokenHash` | string | yes | 64 lowercase hex of the stored hash |
| `writtenRequestRef` | string | yes | Reference of the customer's written request (IDN-012); required |
| `reason` | string | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `stateCode` | enum(APPROVAL_REQUIRED) | yes |  |

**Errors:** `APPROVAL_REQUIRED`, `VALIDATION_FAILED`
