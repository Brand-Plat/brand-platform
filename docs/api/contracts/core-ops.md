# API contracts: Operations: creators, content, support, search, analytics, warehouse, delivery, webhooks, health

Conventions, field types and the rules every route here obeys are in [README.md](README.md). This file is the only place these routes are defined; [../API_SURFACE.md](../API_SURFACE.md) lists them.

## Contents

- [`POST /creators`: createCreator](#post-creators-createcreator)
- [`GET /staff/creators`: listStaffCreators](#get-staffcreators-liststaffcreators)
- [`PATCH /creators/{creatorId}`: updateCreator](#patch-creatorscreatorid-updatecreator)
- [`POST /creators/{creatorId}/transitions`: transitionCreator](#post-creatorscreatoridtransitions-transitioncreator)
- [`POST /creators/{creatorId}/licences`: createContentLicence](#post-creatorscreatoridlicences-createcontentlicence)
- [`POST /looks`: createLook](#post-looks-createlook)
- [`PATCH /looks/{lookId}`: updateLook](#patch-lookslookid-updatelook)
- [`GET /staff/looks`: listStaffLooks](#get-stafflooks-liststafflooks)
- [`POST /looks/{lookId}/creator-approvals`: recordLookCreatorApproval](#post-lookslookidcreator-approvals-recordlookcreatorapproval)
- [`POST /looks/{lookId}/publication`: publishLook](#post-lookslookidpublication-publishlook)
- [`PUT /creators/{creatorId}/closet`: setCreatorCloset](#put-creatorscreatoridcloset-setcreatorcloset)
- [`POST /pages`: createPage](#post-pages-createpage)
- [`GET /staff/pages`: listStaffPages](#get-staffpages-liststaffpages)
- [`PUT /pages/{pageId}/blocks`: setPageBlocks](#put-pagespageidblocks-setpageblocks)
- [`POST /pages/{pageId}/previews`: createPagePreview](#post-pagespageidpreviews-createpagepreview)
- [`POST /pages/{pageId}/publication`: publishPage](#post-pagespageidpublication-publishpage)
- [`PUT /campaign-slots/{slotKey}`: setCampaignSlot](#put-campaign-slotsslotkey-setcampaignslot)
- [`GET /staff/support-cases`: listSupportCases](#get-staffsupport-cases-listsupportcases)
- [`GET /staff/support-cases/{caseId}`: getStaffSupportCase](#get-staffsupport-casescaseid-getstaffsupportcase)
- [`PATCH /staff/support-cases/{caseId}`: updateSupportCase](#patch-staffsupport-casescaseid-updatesupportcase)
- [`POST /staff/support-cases/{caseId}/notes`: addSupportNote](#post-staffsupport-casescaseidnotes-addsupportnote)
- [`POST /staff/support-cases/{caseId}/macros`: applySupportMacro](#post-staffsupport-casescaseidmacros-applysupportmacro)
- [`POST /customer-lookups`: lookupCustomer](#post-customer-lookups-lookupcustomer)
- [`POST /view-as-sessions`: startViewAsSession](#post-view-as-sessions-startviewassession)
- [`GET /search-zero-results`: listZeroResultQueries](#get-search-zero-results-listzeroresultqueries)
- [`PUT /search-synonyms`: setSearchSynonyms](#put-search-synonyms-setsearchsynonyms)
- [`POST /search-reindexes`: createSearchReindex](#post-search-reindexes-createsearchreindex)
- [`GET /dashboards/{dashboardKey}`: getDashboard](#get-dashboardsdashboardkey-getdashboard)
- [`GET /warehouse-tasks`: listWarehouseTasks](#get-warehouse-tasks-listwarehousetasks)
- [`POST /warehouse-tasks/claims`: claimWarehouseTask](#post-warehouse-tasksclaims-claimwarehousetask)
- [`POST /scans`: createScans](#post-scans-createscans)
- [`POST /pick-confirmations`: confirmPick](#post-pick-confirmations-confirmpick)
- [`POST /pack-confirmations`: confirmPack](#post-pack-confirmations-confirmpack)
- [`POST /handover-confirmations`: confirmHandover](#post-handover-confirmations-confirmhandover)
- [`POST /returns/{returnId}/receipts`: receiveReturn](#post-returnsreturnidreceipts-receivereturn)
- [`POST /cycle-counts`: submitCycleCount](#post-cycle-counts-submitcyclecount)
- [`GET /deliveries`: listDeliveries](#get-deliveries-listdeliveries)
- [`POST /deliveries/{deliveryId}/events`: recordDeliveryEvent](#post-deliveriesdeliveryidevents-recorddeliveryevent)
- [`POST /deliveries/{deliveryId}/confirmation-overrides`: overrideDeliveryConfirmation](#post-deliveriesdeliveryidconfirmation-overrides-overridedeliveryconfirmation)
- [`GET /delivery-zones`: listDeliveryZones](#get-delivery-zones-listdeliveryzones)
- [`PUT /delivery-zones/{zoneId}`: setDeliveryZone](#put-delivery-zoneszoneid-setdeliveryzone)
- [`GET /delivery-partner-scorecards`: listDeliveryScorecards](#get-delivery-partner-scorecards-listdeliveryscorecards)
- [`POST /delivery-reschedules`: createDeliveryReschedule](#post-delivery-reschedules-createdeliveryreschedule)
- [`POST /webhooks/payments/chapa`: receiveChapaWebhook](#post-webhookspaymentschapa-receivechapawebhook)
- [`POST /webhooks/payments/{provider}`: receiveProviderWebhook](#post-webhookspaymentsprovider-receiveproviderwebhook)
- [`POST /webhooks/delivery/{partner}`: receiveDeliveryWebhook](#post-webhooksdeliverypartner-receivedeliverywebhook)
- [`POST /webhooks/fiscal/{provider}`: receiveFiscalWebhook](#post-webhooksfiscalprovider-receivefiscalwebhook)
- [`GET /health/live`: getHealthLive](#get-healthlive-gethealthlive)
- [`GET /health/ready`: getHealthReady](#get-healthready-gethealthready)

### `POST /creators`: createCreator

Stage [A] · module `creators` · auth: staff session, permission `creators.manage` · `Idempotency-Key` required · success `201` · requirements CRT-001

Create a creator record in status PROSPECT. Adults only; the adult confirmation is recorded with a date and the evidence reference.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `displayName` | string | yes |  |
| `handle` | string | yes | 3 to 30 chars, lowercase letters, digits and hyphen, unique |
| `bio` | string | no |  |
| `links` | array<object> | no | `label`, `url` |
| `adultConfirmedOn` | string | yes | YYYY-MM-DD |
| `contactPhone` | string | no | E.164 |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `creatorId` | id | yes |  |
| `handle` | string | yes |  |
| `status` | enum(PROSPECT) | yes |  |

**Errors:** `VALIDATION_FAILED`, `CONFLICT_DUPLICATE`

**Example request**

```json
{
  "displayName": "Selam Tadesse",
  "handle": "selam-styles",
  "adultConfirmedOn": "2026-12-01",
  "links": [
    {
      "label": "Instagram",
      "url": "https://instagram.com/selam"
    }
  ]
}
```

**Example response**

```json
{
  "creatorId": "0193fa00-0000-7a00-8b00-c0d0e0f01700",
  "handle": "selam-styles",
  "status": "PROSPECT"
}
```

### `GET /staff/creators`: listStaffCreators

Stage [A] · module `creators` · auth: staff session, permission `creators.manage` · no idempotency key · success `200` · requirements CRT-001

Creators by status, including private fields.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `status` | enum(PROSPECT,ONBOARDING,ACTIVE,PAUSED,TERMINATED) | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `creatorId`, `handle`, `displayName`, `status`, `lookCount` |
| `nextCursor` | string\|null | yes |  |

### `PATCH /creators/{creatorId}`: updateCreator

Stage [A] · module `creators` · auth: staff session, permission `creators.manage` · `Idempotency-Key` required · success `200` · requirements CRT-001

Edit profile fields.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `displayName` | string | no |  |
| `bio` | string | no |  |
| `links` | array<object> | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `creatorId` | id | yes |  |

**Errors:** `VALIDATION_FAILED`, `CREATOR_NOT_FOUND`

### `POST /creators/{creatorId}/transitions`: transitionCreator

Stage [A] · module `creators` · auth: staff session, permission `creators.manage` · `Idempotency-Key` required · success `200` · requirements CRT-001

Move along machine 13. Termination hides every look of the creator.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `to` | enum(ONBOARDING,ACTIVE,PAUSED,TERMINATED) | yes |  |
| `note` | string | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `creatorId` | id | yes |  |
| `status` | string | yes |  |

**Errors:** `STATE_INVALID_TRANSITION`, `CREATOR_NOT_FOUND`

### `POST /creators/{creatorId}/licences`: createContentLicence

Stage [A] · module `creators` · auth: staff session, permission `creators.manage` · `Idempotency-Key` required · success `201` · requirements CRT-004, CRT-010

Record a content licence: what, where, how long, territory and exclusivity. A look can publish only while a licence covers its photos.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `scope` | string | yes |  |
| `channels` | array<string> | yes |  |
| `startsOn` | string | yes | YYYY-MM-DD |
| `endsOn` | string | no | YYYY-MM-DD |
| `territory` | string | yes |  |
| `exclusive` | bool | yes |  |
| `documentAssetId` | id | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `licenceId` | id | yes |  |

**Errors:** `VALIDATION_FAILED`, `CREATOR_NOT_FOUND`

### `POST /looks`: createLook

Stage [A] · module `creators` · auth: staff session, permission `creators.look.edit` · `Idempotency-Key` required · success `201` · requirements CRT-003, CRT-006

Assemble a look from approved photos and exact items. Items are `variantId` plus `offerId`; a look needs at least one purchasable item to publish.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `creatorId` | id | yes |  |
| `title` | string | yes |  |
| `description` | string | no |  |
| `photoAssetIds` | array<id> | yes |  |
| `items` | array<object> | yes | `variantId`, `offerId` |
| `disclosureLabel` | enum(STYLED_BY_CREATOR,SPONSORED,GIFTED,OWN_PICK) | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `lookId` | id | yes |  |
| `status` | enum(DRAFT) | yes |  |

**Errors:** `LOOK_NO_PURCHASABLE_ITEM`, `MEDIA_PROVENANCE_REQUIRED`, `VALIDATION_FAILED`, `CREATOR_NOT_FOUND`

### `PATCH /looks/{lookId}`: updateLook

Stage [A] · module `creators` · auth: staff session, permission `creators.look.edit` · `Idempotency-Key` required · success `200` · requirements CRT-003

Edit a look while it is not published. Editing a published look returns it to IN_REVIEW.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `title` | string | no |  |
| `description` | string | no |  |
| `photoAssetIds` | array<id> | no |  |
| `items` | array<object> | no |  |
| `disclosureLabel` | string | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `lookId` | id | yes |  |
| `status` | string | yes |  |

**Errors:** `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `GET /staff/looks`: listStaffLooks

Stage [A] · module `creators` · auth: staff session, permission `creators.look.edit` · no idempotency key · success `200` · requirements CRT-003

Looks by status including hidden ones.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `status` | enum(DRAFT,IN_REVIEW,AWAITING_CREATOR,APPROVED,SCHEDULED,PUBLISHED,UNPUBLISHED,ARCHIVED,REJECTED) | no |  |
| `creatorId` | id | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `lookId`, `title`, `creatorId`, `status`, `visible`, `updatedAt` |
| `nextCursor` | string\|null | yes |  |

### `POST /looks/{lookId}/creator-approvals`: recordLookCreatorApproval

Stage [A] · module `creators` · auth: staff session, permission `creators.look.edit` · `Idempotency-Key` required · success `200` · requirements CRT-005

Record the creator's approval of the final look (link click or a staff-recorded approval with date and channel).

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `method` | enum(LINK,STAFF_RECORDED) | yes |  |
| `approvedOn` | string | yes | YYYY-MM-DD |
| `evidenceRef` | string | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `lookId` | id | yes |  |
| `status` | enum(APPROVED) | yes |  |

**Errors:** `STATE_INVALID_TRANSITION`, `RESOURCE_NOT_FOUND`

### `POST /looks/{lookId}/publication`: publishLook

Stage [A] · module `creators` · auth: staff session, permission `creators.look.publish` · `Idempotency-Key` required · success `200` · requirements CRT-004, CRT-005, CRT-007

Publish now or schedule. Requires creator approval and a valid licence on the publication date; the look auto-hides when no item is available.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `publishAt` | timestamp | no |  |
| `action` | enum(PUBLISH,UNPUBLISH) | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `lookId` | id | yes |  |
| `status` | string | yes |  |

**Errors:** `LOOK_LICENCE_INVALID`, `LOOK_NO_PURCHASABLE_ITEM`, `STATE_INVALID_TRANSITION`, `RESOURCE_NOT_FOUND`

### `PUT /creators/{creatorId}/closet`: setCreatorCloset

Stage [A] · module `creators` · auth: staff session, permission `creators.manage` · `Idempotency-Key` required · success `200` · requirements CRT-008

Replace the creator's closet picks, in order.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `variantId`, `note` |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `creatorId` | id | yes |  |
| `count` | int | yes |  |

**Errors:** `VALIDATION_FAILED`, `CREATOR_NOT_FOUND`

### `POST /pages`: createPage

Stage [A] · module `content` · auth: staff session, permission `content.edit` · `Idempotency-Key` required · success `201` · requirements CNT-001

Create a page in DRAFT.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `pageType` | enum(HOME,LANDING,POLICY,HELP,SIZE_GUIDE) | yes |  |
| `slug` | string | yes |  |
| `title` | string | yes |  |
| `effectiveFrom` | string | no | YYYY-MM-DD |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `pageId` | id | yes |  |
| `version` | int | yes |  |
| `status` | enum(DRAFT) | yes |  |

**Errors:** `VALIDATION_FAILED`, `CONFLICT_DUPLICATE`

### `GET /staff/pages`: listStaffPages

Stage [A] · module `content` · auth: staff session, permission `content.edit` · no idempotency key · success `200` · requirements CNT-001

Pages with latest version and status.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `pageType` | string | no |  |
| `status` | enum(DRAFT,SCHEDULED,PUBLISHED,UNPUBLISHED) | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `pageId`, `slug`, `pageType`, `status`, `version`, `weightKb` |
| `nextCursor` | string\|null | yes |  |

### `PUT /pages/{pageId}/blocks`: setPageBlocks

Stage [A] · module `content` · auth: staff session, permission `content.edit` · `Idempotency-Key` required · success `200` · requirements CNT-002, CNT-003, CNT-008

Replace the ordered blocks of the draft version. Each payload is validated against its block type; rails store references only. The response warns when image weight exceeds the page budget.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `blocks` | array<object> | yes | `type` (HERO, PRODUCT_RAIL, LOOK_RAIL, TEXT, IMAGE, BANNER), `payload` (object) |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `pageId` | id | yes |  |
| `version` | int | yes |  |
| `weightKb` | int | yes |  |
| `warnings` | array<string> | yes |  |

**Errors:** `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `POST /pages/{pageId}/previews`: createPagePreview

Stage [A] · module `content` · auth: staff session, permission `content.edit` · `Idempotency-Key` required · success `201` · requirements CNT-005

Signed preview link that shows drafts; it expires after `CONTENT_PREVIEW_TTL_MINUTES`.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `previewUrl` | string | yes |  |
| `expiresAt` | timestamp | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`

### `POST /pages/{pageId}/publication`: publishPage

Stage [A] · module `content` · auth: staff session, permission `content.publish` · `Idempotency-Key` required · success `200` · requirements CNT-004, CNT-006, CNT-007

Publish now or at a scheduled Africa/Addis_Ababa time (stored UTC). Policy pages need `effectiveFrom` and keep history. Publishing emits `content.published` and invalidates caches.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `action` | enum(PUBLISH,UNPUBLISH) | yes |  |
| `scheduledForLocal` | string | no | YYYY-MM-DDTHH:MM in Africa/Addis_Ababa |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `pageId` | id | yes |  |
| `status` | string | yes |  |
| `publishedVersion` | int\|null | yes |  |

**Errors:** `STATE_INVALID_TRANSITION`, `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `PUT /campaign-slots/{slotKey}`: setCampaignSlot

Stage [A] · module `content` · auth: staff session, permission `content.publish` · `Idempotency-Key` required · success `200` · requirements CNT-009

Assign content to a slot (homepage hero, category banner) with start, end and priority.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `entries` | array<object> | yes | `pageId` or `blockRef`, `startsAt`, `endsAt`, `priority` |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `slotKey` | string | yes |  |
| `activeEntry` | object\|null | yes |  |

**Errors:** `VALIDATION_FAILED`

### `GET /staff/support-cases`: listSupportCases

Stage [A] · module `support` · auth: staff session, permission `support.case` · no idempotency key · success `200` · requirements SUP-001, SUP-009

Cases by status, category, assignee and SLA. Free-text search covers only notes that contain no personal data.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `status` | enum(OPEN,PENDING_CUSTOMER,PENDING_INTERNAL,RESOLVED,CLOSED) | no |  |
| `category` | string | no |  |
| `assigneeId` | id | no |  |
| `sla` | enum(DUE_SOON,BREACHED) | no |  |
| `orderNo` | string | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `caseId`, `category`, `priority`, `status`, `assigneeId`, `firstResponseDueAt`, `openedAt` |
| `nextCursor` | string\|null | yes |  |

### `GET /staff/support-cases/{caseId}`: getStaffSupportCase

Stage [A] · module `support` · auth: staff session, permission `support.case` · no idempotency key · success `200` · requirements SUP-001, SUP-006

One case with messages, notes (append-only) and linked order or return. Contact fields stay masked until revealed.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `caseId` | id | yes |  |
| `status` | string | yes |  |
| `messages` | array<object> | yes |  |
| `notes` | array<object> | yes |  |
| `orderId` | id\|null | yes |  |
| `returnId` | id\|null | yes |  |
| `privacyFlags` | object | yes | `requestOpen`, `legalHold` |

**Errors:** `RESOURCE_NOT_FOUND`

### `PATCH /staff/support-cases/{caseId}`: updateSupportCase

Stage [A] · module `support` · auth: staff session, permission `support.case` · `Idempotency-Key` required · success `200` · requirements SUP-001

Change status, assignee or priority.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `status` | enum(PENDING_CUSTOMER,PENDING_INTERNAL,RESOLVED,CLOSED) | no |  |
| `assigneeId` | id | no |  |
| `priority` | enum(LOW,NORMAL,HIGH,URGENT) | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `caseId` | id | yes |  |
| `status` | string | yes |  |

**Errors:** `STATE_INVALID_TRANSITION`, `RESOURCE_NOT_FOUND`

### `POST /staff/support-cases/{caseId}/notes`: addSupportNote

Stage [A] · module `support` · auth: staff session, permission `support.case` · `Idempotency-Key` required · success `201` · requirements SUP-006

Append a note. Notes are never edited; a correction is a new note with `correctsNoteId`.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `body` | string | yes |  |
| `correctsNoteId` | id | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `noteId` | id | yes |  |

**Errors:** `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `POST /staff/support-cases/{caseId}/macros`: applySupportMacro

Stage [A] · module `support` · auth: staff session, permission `support.case` · `Idempotency-Key` required · success `200` · requirements SUP-005

Apply a versioned macro: sends the canned reply and runs its actions (a refund action creates a refund request, never a refund).

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `macroKey` | string | yes |  |
| `macroVersion` | int | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `caseId` | id | yes |  |
| `actions` | array<object> | yes | `action`, `result` |

**Errors:** `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `POST /customer-lookups`: lookupCustomer

Stage [A] · module `support` · auth: staff session, permission `support.case` · `Idempotency-Key` required · success `200` · requirements SUP-003

Find a customer by order number or by phone (hash lookup). Results are masked; revealing a field needs `support.pii.reveal` and is audited.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `orderNo` | string | no |  |
| `phone` | string | no | E.164 |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `matches` | array<object> | yes | `customerId`, `maskedPhone`, `orderCount` |

**Errors:** `VALIDATION_FAILED`

### `POST /view-as-sessions`: startViewAsSession

Stage [A] · module `support` · auth: staff session, permission `support.view_as` · `Idempotency-Key` required · success `201` · requirements SUP-004

Read-only view of the account as the customer sees it, for at most `SUPPORT_VIEW_AS_MAX_MINUTES`. Blocked while a privacy request or legal hold bars it.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `customerId` | id | yes |  |
| `reason` | string | yes |  |
| `caseId` | id | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `sessionId` | id | yes |  |
| `expiresAt` | timestamp | yes |  |
| `viewUrl` | string | yes |  |

**Errors:** `PRIVACY_REQUEST_ON_HOLD`, `VALIDATION_FAILED`

### `GET /search-zero-results`: listZeroResultQueries

Stage [A] · module `search` · auth: staff session, permission `search.synonyms.edit` · no idempotency key · success `200` · requirements SRC-008

Normalised zero-result queries with counts, newest and highest first.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `from` | timestamp | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `query`, `count`, `lastSeenAt` |
| `nextCursor` | string\|null | yes |  |

### `PUT /search-synonyms`: setSearchSynonyms

Stage [A] · module `search` · auth: staff session, permission `search.synonyms.edit` · `Idempotency-Key` required · success `200` · requirements SRC-004

Replace the synonym set. The change applies on the next index refresh.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `groups` | array<object> | yes | `terms` (array of string) |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `groupCount` | int | yes |  |

**Errors:** `VALIDATION_FAILED`

### `POST /search-reindexes`: createSearchReindex

Stage [A] · module `search` · auth: staff session, permission `search.reindex` · `Idempotency-Key` required · success `202` · requirements SRC-003

Start a full rebuild into a new index and swap when complete.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `jobId` | id | yes |  |
| `status` | enum(QUEUED) | yes |  |

**Errors:** `CONFLICT_DUPLICATE`

### `GET /dashboards/{dashboardKey}`: getDashboard

Stage [A] · module `analytics-events` · auth: staff session, permission `analytics.view` · no idempotency key · success `200` · requirements ANL-007

Pre-aggregated dashboard: FUNNEL, SEARCH_QUALITY, STOCK_OUTS, DELIVERY_TIMES, RETURN_REASONS. No personal data.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `fromLocalDate` | string | yes | YYYY-MM-DD |
| `toLocalDate` | string | yes | YYYY-MM-DD |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `dashboardKey` | string | yes |  |
| `series` | array<object> | yes |  |
| `generatedAt` | timestamp | yes |  |

**Errors:** `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `GET /warehouse-tasks`: listWarehouseTasks

Stage [A] · module `warehouse` · auth: warehouse device session · no idempotency key · success `200` · requirements WHS-001, WHS-009

Open tasks for this device's site, oldest due first. The expected quantity of count tasks is not included (blind counts).

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `type` | enum(PICK,PACK,HANDOVER,RECEIVE,COUNT,RETURN,TRANSFER) | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `taskId`, `type`, `status`, `orderRef`, `dueAt`, `lines`, `lockedBy` |
| `nextCursor` | string\|null | yes |  |

### `POST /warehouse-tasks/claims`: claimWarehouseTask

Stage [A] · module `warehouse` · auth: warehouse device session · `Idempotency-Key` required · success `200` · requirements WHS-009

Pull the next task; the task is locked so two people cannot take the same one.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `type` | string | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `task` | object\|null | yes |  |

**Errors:** `CONFLICT_DUPLICATE`

### `POST /scans`: createScans

Stage [A] · module `warehouse` · auth: warehouse device session · `Idempotency-Key` required · success `200` · requirements WHS-002, WHS-004, WHS-005

Submit scans in order, one or many (offline replay). Each carries a client scan id, device id and client timestamp; the server adds its own timestamp. Replays of the same client id return the first result.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `scans` | array<object> | yes | `clientScanId` (id), `taskId`, `code`, `scannedAt` (timestamp), `binCode` (optional), `quantity` (optional) |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `results` | array<object> | yes | `clientScanId`, `result` (OK, REJECTED, DUPLICATE), `errorCode`, `message` |

**Errors:** `WAREHOUSE_SCAN_UNKNOWN_ITEM`, `VALIDATION_FAILED`

**Example request**

```json
{
  "scans": [
    {
      "clientScanId": "0193fb00-0000-7a00-8b00-c0d0e0f01800",
      "taskId": "0193fb00-1111-7a00-8b00-c0d0e0f01801",
      "code": "8710000012345",
      "scannedAt": "2026-12-03T08:15:02Z"
    }
  ]
}
```

**Example response**

```json
{
  "results": [
    {
      "clientScanId": "0193fb00-0000-7a00-8b00-c0d0e0f01800",
      "result": "OK",
      "errorCode": null,
      "message": null
    }
  ]
}
```

### `POST /pick-confirmations`: confirmPick

Stage [A] · module `warehouse` · auth: warehouse device session · `Idempotency-Key` required · success `200` · requirements WHS-002, WHS-007

The signed-in warehouse user needs `warehouse.pick` on the device session. Close the pick step. A short pick or damaged item records an exception with a reason and creates an exception task.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `taskId` | id | yes |  |
| `exceptions` | array<object> | no | `orderLineId`, `reasonCode`, `quantity` |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `taskId` | id | yes |  |
| `status` | enum(DONE,EXCEPTION) | yes |  |

**Errors:** `STATE_INVALID_TRANSITION`, `RESOURCE_NOT_FOUND`

### `POST /pack-confirmations`: confirmPack

Stage [A] · module `warehouse` · auth: warehouse device session · `Idempotency-Key` required · success `200` · requirements WHS-003

The signed-in warehouse user needs `warehouse.pack` on the device session. Close the pack step once every item is scanned; the packing slip and parcel label become printable.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `taskId` | id | yes |  |
| `parcelWeightGrams` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `taskId` | id | yes |  |
| `parcelId` | id | yes |  |
| `labelUrl` | string | yes |  |

**Errors:** `STATE_INVALID_TRANSITION`, `RESOURCE_NOT_FOUND`

### `POST /handover-confirmations`: confirmHandover

Stage [A] · module `warehouse` · auth: warehouse device session · `Idempotency-Key` required · success `200` · requirements WHS-008

The signed-in warehouse user needs `warehouse.pack` on the device session. Scan parcels handed to the delivery partner. Line status moves to SHIPPED only here; a delivery record and the one-time delivery code SMS follow.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `partner` | string | yes |  |
| `parcelIds` | array<id> | yes |  |
| `handedOverAt` | timestamp | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `deliveryIds` | array<id> | yes |  |

**Errors:** `STATE_INVALID_TRANSITION`, `RESOURCE_NOT_FOUND`

### `POST /returns/{returnId}/receipts`: receiveReturn

Stage [A] · module `returns` · auth: warehouse device session · `Idempotency-Key` required · success `200` · requirements RET-003

The signed-in warehouse user needs `returns.inspect` on the device session. Record that a return parcel arrived and what was counted, blind of the claimed quantity.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `countedQuantity` | int | yes |  |
| `note` | string | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `returnId` | id | yes |  |
| `status` | string | yes |  |

**Errors:** `STATE_INVALID_TRANSITION`, `RESOURCE_NOT_FOUND`

### `POST /cycle-counts`: submitCycleCount

Stage [A] · module `inventory` · auth: warehouse device session · `Idempotency-Key` required · success `200` · requirements INV-007

The signed-in warehouse user needs `warehouse.count` on the device session. Submit blind count results for a location or item set. A variance beyond the threshold opens an approval for the adjustment; nothing adjusts stock directly.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `clientCountId` | id | yes |  |
| `taskId` | id | no |  |
| `counts` | array<object> | yes | `offerId`, `binCode` (optional), `countedQuantity` |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `countId` | id | yes |  |
| `variances` | array<object> | yes | `offerId`, `delta` |
| `stateCode` | enum(APPROVAL_REQUIRED)\|null | yes |  |

**Errors:** `APPROVAL_REQUIRED`, `VALIDATION_FAILED`

### `GET /deliveries`: listDeliveries

Stage [A] · module `delivery` · auth: staff session, permission `delivery.manage` · no idempotency key · success `200` · requirements DEL-007

Deliveries by status, partner and zone.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `status` | string | no |  |
| `partner` | string | no |  |
| `zoneId` | id | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `deliveryId`, `orderId`, `partner`, `status`, `windowStart`, `windowEnd`, `attempts` |
| `nextCursor` | string\|null | yes |  |

### `POST /deliveries/{deliveryId}/events`: recordDeliveryEvent

Stage [A] · module `delivery` · auth: staff session, permission `delivery.manage` · `Idempotency-Key` required · success `201` · requirements DEL-004, DEL-005

Manual scan when the partner has no API: IN_TRANSIT, OUT_FOR_DELIVERY, DELIVERED, FAILED_ATTEMPT. A failed attempt needs a reason; after `DELIVERY_MAX_ATTEMPTS` the parcel is marked for return.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `event` | enum(IN_TRANSIT,OUT_FOR_DELIVERY,DELIVERED,FAILED_ATTEMPT) | yes |  |
| `reasonCode` | string | no |  |
| `occurredAt` | timestamp | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `deliveryId` | id | yes |  |
| `status` | string | yes |  |

**Errors:** `STATE_INVALID_TRANSITION`, `RESOURCE_NOT_FOUND`

### `POST /deliveries/{deliveryId}/confirmation-overrides`: overrideDeliveryConfirmation

Stage [0] · module `delivery` · auth: staff session, permission `delivery.manage` · `Idempotency-Key` required · success `200` · requirements DEL-002

Confirm delivery without the code. Needs a reason and an approval; audited.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `reason` | string | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `deliveryId` | id | yes |  |
| `status` | string | yes |  |
| `stateCode` | enum(APPROVAL_REQUIRED)\|null | yes |  |

**Errors:** `APPROVAL_REQUIRED`, `STATE_INVALID_TRANSITION`, `RESOURCE_NOT_FOUND`

### `GET /delivery-zones`: listDeliveryZones

Stage [A] · module `delivery` · auth: staff session, permission `delivery.manage` · no idempotency key · success `200` · requirements DEL-003

Zones with fee and polygon.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `zoneId`, `name`, `fee` (money), `polygon` (GeoJSON), `active` |

### `PUT /delivery-zones/{zoneId}`: setDeliveryZone

Stage [A] · module `delivery` · auth: staff session, permission `delivery.manage` · `Idempotency-Key` required · success `200` · requirements DEL-003, DEL-006

Replace a zone's fee, polygon and cut-offs. Polygons may not overlap another active zone.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `name` | string | yes |  |
| `fee` | money | yes |  |
| `polygon` | object | yes |  |
| `cutoffLocalTime` | string | no | HH:MM |
| `active` | bool | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `zoneId` | id | yes |  |

**Errors:** `VALIDATION_FAILED`

### `GET /delivery-partner-scorecards`: listDeliveryScorecards

Stage [A] · module `delivery` · auth: staff session, permission `delivery.manage` · no idempotency key · success `200` · requirements DEL-007

On-time rate, first-attempt success, failed rate and damage rate per partner.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `fromLocalDate` | string | yes | YYYY-MM-DD |
| `toLocalDate` | string | yes | YYYY-MM-DD |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `partner`, `onTimeBps`, `firstAttemptBps`, `failedBps`, `damageBps`, `sampleSize` |

### `POST /delivery-reschedules`: createDeliveryReschedule

Stage [A] · module `delivery` · auth: public · `Idempotency-Key` required · success `200` · requirements DEL-005

The SMS link target: the customer picks a new window after a failed attempt. The link token is single use.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `token` | string | yes |  |
| `windowStart` | timestamp | yes |  |
| `windowEnd` | timestamp | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `deliveryId` | id | yes |  |
| `windowStart` | timestamp | yes |  |
| `windowEnd` | timestamp | yes |  |

**Errors:** `VALIDATION_FAILED`, `DELIVERY_CODE_INVALID`

### `POST /webhooks/payments/chapa`: receiveChapaWebhook

Stage [0] · module `payments` · auth: provider webhook (signature or lookup verification) · no idempotency key · success `200` · requirements PAY-003, PAY-004

Chapa callback. The raw body is stored (whitelisted fields only), deduplicated by provider and event id, and always followed by a verify call before any state changes. Answers 200 once persisted, even for a duplicate.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `received` | bool | yes |  |

**Errors:** `VALIDATION_FAILED`

### `POST /webhooks/payments/{provider}`: receiveProviderWebhook

Stage [B] · module `payments` · auth: provider webhook (signature or lookup verification) · no idempotency key · success `200` · requirements PAY-013

Second payment provider callback with a signature; same persistence, deduplication and verification as Chapa.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `received` | bool | yes |  |

**Errors:** `VALIDATION_FAILED`

### `POST /webhooks/delivery/{partner}`: receiveDeliveryWebhook

Stage [A] · module `delivery` · auth: provider webhook (signature or lookup verification) · no idempotency key · success `200` · requirements DEL-004

Delivery partner status event, normalised to the delivery event list. Offered only when the partner has an API.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `received` | bool | yes |  |

**Errors:** `VALIDATION_FAILED`

### `POST /webhooks/fiscal/{provider}`: receiveFiscalWebhook

Stage [A] · module `invoicing` · auth: provider webhook (signature or lookup verification) · no idempotency key · success `200` · requirements FIS-008

Fiscal provider registration result. Offered only when the provider has an API; updates the document by its idempotent key.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `received` | bool | yes |  |

**Errors:** `VALIDATION_FAILED`

### `GET /health/live`: getHealthLive

Stage [0] · module `config` · auth: internal network only (no signature, never public) · no idempotency key · success `200` · requirements none (infrastructure contract)

Process liveness. Internal network only, never public.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `status` | enum(OK) | yes |  |

### `GET /health/ready`: getHealthReady

Stage [0] · module `config` · auth: internal network only (no signature, never public) · no idempotency key · success `200` · requirements none (infrastructure contract)

Readiness: database, Redis and secret store reachable. Internal only.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `status` | enum(OK,DEGRADED) | yes |  |
| `checks` | array<object> | yes | `name`, `ok` |

**Errors:** `SYSTEM_MAINTENANCE`
