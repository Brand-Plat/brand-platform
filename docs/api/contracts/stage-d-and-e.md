# API contracts: Stage D and E: creators programme, campaigns, forecasting, archive, locations, sites

Conventions, field types and the rules every route here obeys are in [README.md](README.md). This file is the only place these routes are defined; [../API_SURFACE.md](../API_SURFACE.md) lists them.

## Contents

- [`GET /creator-tiers`: listCreatorTiers](#get-creator-tiers-listcreatortiers)
- [`POST /creator-tiers`: createCreatorTier](#post-creator-tiers-createcreatortier)
- [`GET /creator-tier-assignments`: getCreatorTier](#get-creator-tier-assignments-getcreatortier)
- [`GET /me/creator-dashboard`: getCreatorDashboard](#get-mecreator-dashboard-getcreatordashboard)
- [`POST /look-imports`: createLookImport](#post-look-imports-createlookimport)
- [`GET /look-imports/{importId}`: getLookImport](#get-look-importsimportid-getlookimport)
- [`GET /look-ranking-rules`: listLookRankingRules](#get-look-ranking-rules-listlookrankingrules)
- [`PUT /look-ranking-rules/{ruleId}`: setLookRankingRule](#put-look-ranking-rulesruleid-setlookrankingrule)
- [`GET /campaigns`: listCampaigns](#get-campaigns-listcampaigns)
- [`POST /campaigns`: createCampaign](#post-campaigns-createcampaign)
- [`PATCH /campaigns/{campaignId}`: updateCampaign](#patch-campaignscampaignid-updatecampaign)
- [`GET /campaigns/{campaignId}/performance`: getCampaignPerformance](#get-campaignscampaignidperformance-getcampaignperformance)
- [`GET /demand-forecasts`: listDemandForecasts](#get-demand-forecasts-listdemandforecasts)
- [`POST /demand-forecast-runs`: startDemandForecastRun](#post-demand-forecast-runs-startdemandforecastrun)
- [`GET /demand-forecast-runs/{runId}`: getDemandForecastRun](#get-demand-forecast-runsrunid-getdemandforecastrun)
- [`GET /purchase-suggestions`: listPurchaseSuggestions](#get-purchase-suggestions-listpurchasesuggestions)
- [`GET /archive-manifests`: listArchiveManifests](#get-archive-manifests-listarchivemanifests)
- [`POST /archive-restores`: startArchiveRestore](#post-archive-restores-startarchiverestore)
- [`GET /stock-locations`: listStockLocations](#get-stock-locations-liststocklocations)
- [`POST /stock-locations`: createStockLocation](#post-stock-locations-createstocklocation)
- [`POST /stock-transfers`: createStockTransfer](#post-stock-transfers-createstocktransfer)
- [`GET /stock-transfers/{transferId}`: getStockTransfer](#get-stock-transferstransferid-getstocktransfer)
- [`GET /sites`: listSites](#get-sites-listsites)
- [`POST /site-switchovers`: startSiteSwitchover](#post-site-switchovers-startsiteswitchover)
- [`GET /public-tier-status`: getPublicTierStatus](#get-public-tier-status-getpublictierstatus)
- [`GET /loyalty-accounts/{customerId}/entries`: listLoyaltyEntries](#get-loyalty-accountscustomeridentries-listloyaltyentries)
- [`GET /corporate-gift-card-orders/{orderId}`: getCorporateGiftCardOrder](#get-corporate-gift-card-ordersorderid-getcorporategiftcardorder)

### `GET /creator-tiers`: listCreatorTiers

Stage [D] · module `creators` · auth: staff session, permission `creators.manage` · no idempotency key · success `200` · requirements CRT-013

Tier definitions with thresholds and benefits. Tiers are data.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `tierId`, `name`, `minAttributedNet`, `rateBps`, `perks` |

### `POST /creator-tiers`: createCreatorTier

Stage [D] · module `creators` · auth: staff session, permission `creators.manage` · `Idempotency-Key` required · success `202` · requirements CRT-013

Add a tier version. Rate changes need approval and apply only to future accruals.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `name` | string | yes |  |
| `minAttributedNet` | money | yes |  |
| `rateBps` | int | yes |  |
| `perks` | array<string> | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `stateCode` | enum(APPROVAL_REQUIRED) | yes |  |

**Errors:** `APPROVAL_REQUIRED`, `VALIDATION_FAILED`

### `GET /creator-tier-assignments`: getCreatorTier

Stage [D] · module `creators` · auth: staff session, permission `creators.manage` · no idempotency key · success `200` · requirements CRT-013

Current tier and progress towards the next for one creator.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `creatorId` | id | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `tierId` | id | yes |  |
| `progress` | object | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`

### `GET /me/creator-dashboard`: getCreatorDashboard

Stage [D] · module `creators` · auth: customer session · no idempotency key · success `200` · requirements CRT-014

The signed-in creator's own numbers: clicks, attributed orders, net sales, accrued and paid commission. Aggregated only; no customer data.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `from` | timestamp | yes |  |
| `to` | timestamp | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `totals` | object | yes |  |
| `byLook` | array<object> | yes |  |
| `byDay` | array<object> | yes |  |

**Errors:** `AUTH_FORBIDDEN`

Authentication of creators is an open question (OPEN_QUESTIONS); this contract assumes a customer session linked to a VERIFIED creator record.

### `POST /look-imports`: createLookImport

Stage [D] · module `creators` · auth: staff session, permission `creators.manage` · `Idempotency-Key` required · success `202` · requirements CRT-015

Import many looks from a file. Dry run first; applying needs the dry-run id. Runs as a job.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `assetId` | id | yes | Uploaded CSV |
| `dryRun` | bool | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `importId` | id | yes |  |
| `status` | enum(QUEUED) | yes |  |

**Errors:** `VALIDATION_FAILED`

### `GET /look-imports/{importId}`: getLookImport

Stage [D] · module `creators` · auth: staff session, permission `creators.manage` · no idempotency key · success `200` · requirements CRT-015

Status with row-level errors.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `importId` | id | yes |  |
| `status` | enum(QUEUED,RUNNING,DONE,FAILED) | yes |  |
| `rowsOk` | int | yes |  |
| `errors` | array<object> | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`

### `GET /look-ranking-rules`: listLookRankingRules

Stage [D] · module `creators` · auth: staff session, permission `creators.manage` · no idempotency key · success `200` · requirements CRT-016

Rules that demote looks, for example a high return rate (RET-008).

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `ruleId`, `signal`, `threshold`, `penalty` |

### `PUT /look-ranking-rules/{ruleId}`: setLookRankingRule

Stage [D] · module `creators` · auth: staff session, permission `creators.manage` · `Idempotency-Key` required · success `202` · requirements CRT-016

Create or change a rule version; approval required.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `signal` | string | yes |  |
| `threshold` | number | yes |  |
| `penalty` | number | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `stateCode` | enum(APPROVAL_REQUIRED) | yes |  |

**Errors:** `APPROVAL_REQUIRED`, `VALIDATION_FAILED`

### `GET /campaigns`: listCampaigns

Stage [D] · module `content` · auth: staff session, permission `content.edit` · no idempotency key · success `200` · requirements CNT-011

Campaigns with dates, slots and attached looks, promotions and creators.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `status` | enum(DRAFT,SCHEDULED,LIVE,ENDED) | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `campaignId`, `name`, `status`, `startsAt`, `endsAt` |
| `nextCursor` | string\|null | yes |  |

### `POST /campaigns`: createCampaign

Stage [D] · module `content` · auth: staff session, permission `content.edit` · `Idempotency-Key` required · success `201` · requirements CNT-011

Create a campaign.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `name` | string | yes |  |
| `startsAt` | timestamp | yes |  |
| `endsAt` | timestamp | yes |  |
| `promotionIds` | array<id> | no |  |
| `lookIds` | array<id> | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `campaignId` | id | yes |  |

**Errors:** `VALIDATION_FAILED`

### `PATCH /campaigns/{campaignId}`: updateCampaign

Stage [D] · module `content` · auth: staff session, permission `content.edit` · `Idempotency-Key` required · success `200` · requirements CNT-011

Change an unpublished campaign.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `name` | string | no |  |
| `startsAt` | timestamp | no |  |
| `endsAt` | timestamp | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `campaignId` | id | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`, `STATE_INVALID_TRANSITION`

### `GET /campaigns/{campaignId}/performance`: getCampaignPerformance

Stage [D] · module `content` · auth: staff session, permission `content.edit` · no idempotency key · success `200` · requirements CNT-012, ATT-012

Visits, orders and net sales attributed to the campaign.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `visits` | int | yes |  |
| `orders` | int | yes |  |
| `netSales` | money | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`

### `GET /demand-forecasts`: listDemandForecasts

Stage [E] · module `purchasing` · auth: staff session, permission `purchasing.manage` · no idempotency key · success `200` · requirements PUR-012

Forecasts per product and size with model version and error measures.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `productId` | id | no |  |
| `horizonDays` | int | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `forecastId`, `productId`, `variantId`, `horizonDays`, `expectedUnits`, `modelVersion`, `createdAt` |
| `nextCursor` | string\|null | yes |  |

### `POST /demand-forecast-runs`: startDemandForecastRun

Stage [E] · module `purchasing` · auth: staff session, permission `purchasing.manage` · `Idempotency-Key` required · success `202` · requirements PUR-012

Start a forecast job. The job is idempotent per model version and date.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `modelVersion` | string | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `runId` | id | yes |  |
| `status` | enum(QUEUED) | yes |  |

### `GET /demand-forecast-runs/{runId}`: getDemandForecastRun

Stage [E] · module `purchasing` · auth: staff session, permission `purchasing.manage` · no idempotency key · success `200` · requirements PUR-012, PUR-014

Run status and backtest error against actual sales.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `runId` | id | yes |  |
| `status` | enum(QUEUED,RUNNING,DONE,FAILED) | yes |  |
| `wape` | number\|null | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`

### `GET /purchase-suggestions`: listPurchaseSuggestions

Stage [E] · module `purchasing` · auth: staff session, permission `purchasing.manage` · no idempotency key · success `200` · requirements PUR-013

Suggestions produced from forecasts, open purchases and landed-cost lead times. A suggestion never creates a purchase.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `suggestionId`, `variantId`, `suggestedQuantity`, `reason` |

### `GET /archive-manifests`: listArchiveManifests

Stage [E] · module `analytics-events` · auth: staff session, permission `archive.view` · no idempotency key · success `200` · requirements ANL-009

Archived partitions with checksum and restore status.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `manifestId`, `tableName`, `period`, `checksum`, `state` (ARCHIVED, RESTORED) |

### `POST /archive-restores`: startArchiveRestore

Stage [E] · module `analytics-events` · auth: staff session, permission `archive.restore` · `Idempotency-Key` required · success `202` · requirements ANL-009

Restore an archived partition for investigation. Restores are read-only and expire.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `manifestId` | id | yes |  |
| `reason` | string | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `restoreId` | id | yes |  |
| `status` | enum(QUEUED) | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`

### `GET /stock-locations`: listStockLocations

Stage [E] · module `inventory` · auth: staff session, permission `inventory.adjust` · no idempotency key · success `200` · requirements INV-012

Locations (warehouse, showroom).

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `locationId`, `name`, `kind`, `status` |

### `POST /stock-locations`: createStockLocation

Stage [E] · module `inventory` · auth: staff session, permission `inventory.adjust` · `Idempotency-Key` required · success `201` · requirements INV-012

Create a location. Public availability can include a location only when it is flagged sellable.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `name` | string | yes |  |
| `kind` | enum(WAREHOUSE,SHOWROOM) | yes |  |
| `sellable` | bool | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `locationId` | id | yes |  |

**Errors:** `VALIDATION_FAILED`

### `POST /stock-transfers`: createStockTransfer

Stage [E] · module `warehouse` · auth: staff session, permission `warehouse.admin` · `Idempotency-Key` required · success `201` · requirements WHS-011, INV-013

Move stock between locations. Stock leaves the source on dispatch scan and enters the target only on receipt scan.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `fromLocationId` | id | yes |  |
| `toLocationId` | id | yes |  |
| `lines` | array<object> | yes | `variantId`, `quantity` |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `transferId` | id | yes |  |
| `status` | enum(OPEN) | yes |  |

**Errors:** `VALIDATION_FAILED`, `STOCK_INSUFFICIENT`

### `GET /stock-transfers/{transferId}`: getStockTransfer

Stage [E] · module `warehouse` · auth: staff session, permission `warehouse.admin` · no idempotency key · success `200` · requirements WHS-011

Transfer with state and scans.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `transferId` | id | yes |  |
| `status` | enum(OPEN,IN_TRANSIT,RECEIVED,CANCELLED) | yes |  |
| `lines` | array<object> | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`

### `GET /sites`: listSites

Stage [E] · module `config` · auth: staff session, permission `resilience.view` · no idempotency key · success `200` · requirements CFG-006

The primary and second site with replication lag and last drill result.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `siteId`, `role` (ACTIVE, PASSIVE), `replicationLagSeconds`, `lastDrillAt` |

### `POST /site-switchovers`: startSiteSwitchover

Stage [E] · module `config` · auth: staff session, permission `resilience.switchover` · `Idempotency-Key` required · success `202` · requirements CFG-006

Start a planned switchover to the passive site. Requires approval and a written reason; the primary is set read-only first.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `targetSiteId` | id | yes |  |
| `reason` | string | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `switchoverId` | id | yes |  |
| `stateCode` | enum(APPROVAL_REQUIRED) | yes |  |

**Errors:** `APPROVAL_REQUIRED`, `STATE_INVALID_TRANSITION`

### `GET /public-tier-status`: getPublicTierStatus

Stage [E] · module `config` · auth: staff session, permission `resilience.view` · no idempotency key · success `200` · requirements CFG-007

State of the optional offshore public read tier: serving, stale seconds and last sync.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `serving` | bool | yes |  |
| `staleSeconds` | int | yes |  |
| `lastSyncAt` | timestamp | yes |  |

### `GET /loyalty-accounts/{customerId}/entries`: listLoyaltyEntries

Stage [E] · module `stored-value` · auth: staff session, permission `storedvalue.adjust` · no idempotency key · success `200` · requirements SVL-012

Staff view of points entries. Append-only.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `entryId`, `kind`, `points`, `createdAt` |

**Errors:** `RESOURCE_NOT_FOUND`

### `GET /corporate-gift-card-orders/{orderId}`: getCorporateGiftCardOrder

Stage [E] · module `stored-value` · auth: staff session, permission `storedvalue.adjust` · no idempotency key · success `200` · requirements SVL-013

Status of a bulk order and the issued card ids. Codes are delivered once through the agreed channel.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `orderId` | id | yes |  |
| `status` | enum(PENDING_PAYMENT,ISSUED,CANCELLED) | yes |  |
| `quantity` | int | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`
