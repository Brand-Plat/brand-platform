# API contracts: Notification templates, preferences and consents

Conventions, field types and the rules every route here obeys are in [README.md](README.md). This file is the only place these routes are defined; [../API_SURFACE.md](../API_SURFACE.md) lists them.

## Contents

- [`GET /notification-templates`: listNotificationTemplates](#get-notification-templates-listnotificationtemplates)
- [`POST /notification-templates`: createNotificationTemplate](#post-notification-templates-createnotificationtemplate)
- [`GET /notification-templates/{templateId}`: getNotificationTemplate](#get-notification-templatestemplateid-getnotificationtemplate)
- [`POST /notification-templates/{templateId}/versions`: createNotificationTemplateVersion](#post-notification-templatestemplateidversions-createnotificationtemplateversion)
- [`POST /notification-template-versions/{versionId}/previews`: previewNotificationTemplateVersion](#post-notification-template-versionsversionidpreviews-previewnotificationtemplateversion)
- [`POST /notification-template-versions/{versionId}/publication`: publishNotificationTemplateVersion](#post-notification-template-versionsversionidpublication-publishnotificationtemplateversion)
- [`POST /notification-delivery-searches`: searchNotificationDeliveries](#post-notification-delivery-searches-searchnotificationdeliveries)
- [`GET /notification-deliveries/{deliveryId}`: getNotificationDelivery](#get-notification-deliveriesdeliveryid-getnotificationdelivery)
- [`GET /me/notification-preferences`: getNotificationPreferences](#get-menotification-preferences-getnotificationpreferences)
- [`PUT /me/notification-preferences`: setNotificationPreferences](#put-menotification-preferences-setnotificationpreferences)
- [`GET /me/consents`: listMyConsents](#get-meconsents-listmyconsents)
- [`POST /me/consents`: grantConsent](#post-meconsents-grantconsent)
- [`DELETE /me/consents/{consentId}`: withdrawConsent](#delete-meconsentsconsentid-withdrawconsent)
- [`POST /unsubscriptions`: unsubscribeByToken](#post-unsubscriptions-unsubscribebytoken)
- [`GET /consent-wordings`: listConsentWordings](#get-consent-wordings-listconsentwordings)
- [`POST /consent-wordings`: createConsentWording](#post-consent-wordings-createconsentwording)

### `GET /notification-templates`: listNotificationTemplates

Stage [A] · module `notifications` · auth: staff session, permission `notifications.template.edit` · no idempotency key · success `200` · requirements NTF-001

Templates with their published version.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `type` | enum(TRANSACTIONAL,SECURITY,MARKETING) | no |  |
| `channel` | enum(SMS,IN_APP,PUSH,EMAIL) | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `templateId`, `key`, `type`, `channel`, `publishedVersion`, `updatedAt` |
| `nextCursor` | string\|null | yes |  |

**Errors:** `VALIDATION_FAILED`

### `POST /notification-templates`: createNotificationTemplate

Stage [A] · module `notifications` · auth: staff session, permission `notifications.template.edit` · `Idempotency-Key` required · success `201` · requirements NTF-001

Create a template identity bound to an event type and channel.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `key` | string | yes | Unique, lowercase with dots |
| `type` | enum(TRANSACTIONAL,SECURITY,MARKETING) | yes |  |
| `channel` | enum(SMS,IN_APP,PUSH,EMAIL) | yes |  |
| `eventType` | string | yes | Event that triggers it |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `templateId` | id | yes |  |

**Errors:** `VALIDATION_FAILED`

### `GET /notification-templates/{templateId}`: getNotificationTemplate

Stage [A] · module `notifications` · auth: staff session, permission `notifications.template.edit` · no idempotency key · success `200` · requirements NTF-001

A template with all versions.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `templateId` | id | yes |  |
| `key` | string | yes |  |
| `versions` | array<object> | yes | `versionId`, `number`, `status` (DRAFT, PUBLISHED, RETIRED), `body`, `placeholders` |

**Errors:** `RESOURCE_NOT_FOUND`

### `POST /notification-templates/{templateId}/versions`: createNotificationTemplateVersion

Stage [A] · module `notifications` · auth: staff session, permission `notifications.template.edit` · `Idempotency-Key` required · success `201` · requirements NTF-001, NTF-009

Create a draft version. Versions are immutable once published.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `body` | string | yes | Text with `{placeholder}` markers; English; Ethiopic characters allowed |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `versionId` | id | yes |  |
| `placeholders` | array<string> | yes |  |
| `segments` | object | yes | `gsm7` and `unicode` segment counts for the body (NTF-009) |

**Errors:** `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `POST /notification-template-versions/{versionId}/previews`: previewNotificationTemplateVersion

Stage [A] · module `notifications` · auth: staff session, permission `notifications.template.edit` · no idempotency key · success `200` · requirements NTF-001, NTF-009

Render a draft with a sample payload and report segments and missing placeholders. Sends nothing.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `payload` | object | yes | Sample values; synthetic only |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `text` | string | yes |  |
| `segments` | int | yes |  |
| `encoding` | enum(GSM7,UNICODE) | yes |  |
| `missingPlaceholders` | array<string> | yes |  |

**Errors:** `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `POST /notification-template-versions/{versionId}/publication`: publishNotificationTemplateVersion

Stage [A] · module `notifications` · auth: staff session, permission `notifications.template.edit` · `Idempotency-Key` required · success `200` · requirements NTF-001

Publish a version. Fails when a placeholder does not exist in the event payload schema.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `versionId` | id | yes |  |
| `status` | enum(PUBLISHED) | yes |  |

**Errors:** `VALIDATION_FAILED`, `STATE_INVALID_TRANSITION`, `RESOURCE_NOT_FOUND`

### `POST /notification-delivery-searches`: searchNotificationDeliveries

Stage [A] · module `notifications` · auth: staff session, permission `notifications.log.view` · no idempotency key · success `200` · requirements NTF-003, NTF-005

Find deliveries for support. The phone number is sent in the body (never in a URL), hashed with the log key and matched; it is not stored by this call and the search is audited.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `phone` | string | yes | Any accepted Ethiopian format |
| `from` | timestamp | no |  |
| `to` | timestamp | no |  |
| `limit` | int | no | 1 to 100 |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `deliveryId`, `templateKey`, `channel`, `state` (QUEUED, SENT, DELIVERED, FAILED, SUPPRESSED), `provider`, `createdAt` |

**Errors:** `VALIDATION_INVALID_PHONE_ET`, `VALIDATION_FAILED`

### `GET /notification-deliveries/{deliveryId}`: getNotificationDelivery

Stage [A] · module `notifications` · auth: staff session, permission `notifications.log.view` · no idempotency key · success `200` · requirements NTF-003, NTF-004, NTF-005

One delivery with provider, error class and failover attempt. No destination number is ever returned.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `deliveryId` | id | yes |  |
| `templateKey` | string | yes |  |
| `channel` | string | yes |  |
| `state` | enum(QUEUED,SENT,DELIVERED,FAILED,SUPPRESSED) | yes |  |
| `provider` | string | yes |  |
| `attempts` | array<object> | yes |  |
| `suppressedReason` | string\|null | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`

### `GET /me/notification-preferences`: getNotificationPreferences

Stage [A] · module `notifications` · auth: customer session · no idempotency key · success `200` · requirements NTF-007

The customer's preferences per channel and category.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `channel`, `category` (TRANSACTIONAL, MARKETING), `enabled`, `updatedAt` |

SECURITY messages cannot be switched off and are not listed.

### `PUT /me/notification-preferences`: setNotificationPreferences

Stage [A] · module `notifications` · auth: customer session · `Idempotency-Key` required · success `200` · requirements NTF-007

Replace preferences. Enabling MARKETING also records a consent through the consent routes.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `channel`, `category`, `enabled` |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes |  |

**Errors:** `VALIDATION_FAILED`

### `GET /me/consents`: listMyConsents

Stage [A] · module `notifications` · auth: customer session · no idempotency key · success `200` · requirements NTF-007

Consent history: grants and withdrawals with wording version and time.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `consentId`, `purpose` (MARKETING_SMS, MARKETING_EMAIL), `wordingVersion`, `channel`, `grantedAt`, `withdrawnAt` |

Analytics and personalisation consents are in `GET /me/privacy-consents` [C] (identity).

### `POST /me/consents`: grantConsent

Stage [A] · module `notifications` · auth: customer session · `Idempotency-Key` required · success `201` · requirements NTF-007

Grant a marketing consent for one channel. The wording shown must be the current wording version.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `purpose` | enum(MARKETING_SMS,MARKETING_EMAIL) | yes |  |
| `wordingVersion` | string | yes |  |
| `channel` | enum(SMS,EMAIL) | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `consentId` | id | yes |  |
| `grantedAt` | timestamp | yes |  |

**Errors:** `VALIDATION_FAILED`

### `DELETE /me/consents/{consentId}`: withdrawConsent

Stage [A] · module `notifications` · auth: customer session · no idempotency key · success `204` · requirements NTF-007

Withdraw a consent. It takes effect immediately; queued marketing messages are suppressed.

**Errors:** `RESOURCE_NOT_FOUND`

### `POST /unsubscriptions`: unsubscribeByToken

Stage [A] · module `notifications` · auth: public · `Idempotency-Key` required · success `204` · requirements NTF-007

Opt out from a link or reply in a marketing message. The token is signed and single purpose; it carries no phone number.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `token` | string | yes |  |

**Errors:** `VALIDATION_FAILED`

### `GET /consent-wordings`: listConsentWordings

Stage [A] · module `notifications` · auth: staff session, permission `notifications.template.edit` · no idempotency key · success `200` · requirements NTF-007

Versioned wording texts shown when consent is requested.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `wordingVersion`, `purpose`, `text`, `effectiveFrom` |

### `POST /consent-wordings`: createConsentWording

Stage [A] · module `notifications` · auth: staff session, permission `notifications.template.edit` · `Idempotency-Key` required · success `201` · requirements NTF-007

Add a new wording version. Earlier versions stay readable so each consent can be proven.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `purpose` | enum(MARKETING_SMS,MARKETING_EMAIL) | yes |  |
| `text` | string | yes | English |
| `effectiveFrom` | timestamp | yes |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `wordingVersion` | string | yes |  |

**Errors:** `VALIDATION_FAILED`
