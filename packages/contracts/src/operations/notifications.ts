import { z } from 'zod';
import { id, limit, record, text, timestamp } from '../fields.ts';
import { operation } from '../operation.ts';
import * as shapes from '../shapes.ts';

/** Templates with their published version. */
export const listNotificationTemplates = operation({
  id: 'listNotificationTemplates',
  method: 'GET',
  path: '/notification-templates',
  stage: 'A',
  module: 'notifications',
  auth: { kind: 'staff', permission: 'notifications.template.edit' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    type: z.enum(['TRANSACTIONAL', 'SECURITY', 'MARKETING']).optional(),
    channel: z.enum(['SMS', 'IN_APP', 'PUSH', 'EMAIL']).optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        templateId: id,
        key: z.string(),
        type: z.string(),
        channel: z.string(),
        eventType: z.string(),
        publishedVersion: z.int().nullable(),
        draftVersion: z.int().nullable(),
        updatedAt: timestamp,
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: ['VALIDATION_FAILED'],
});

/** Create a template identity bound to an event type and channel. */
export const createNotificationTemplate = operation({
  id: 'createNotificationTemplate',
  method: 'POST',
  path: '/notification-templates',
  stage: 'A',
  module: 'notifications',
  auth: { kind: 'staff', permission: 'notifications.template.edit' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    key: text,
    type: z.enum(['TRANSACTIONAL', 'SECURITY', 'MARKETING']),
    channel: z.enum(['SMS', 'IN_APP', 'PUSH', 'EMAIL']),
    eventType: text,
  }),
  response: z.looseObject({
    templateId: id,
  }),
  errors: ['VALIDATION_FAILED'],
});

/** A template with all versions. */
export const getNotificationTemplate = operation({
  id: 'getNotificationTemplate',
  method: 'GET',
  path: '/notification-templates/{templateId}',
  stage: 'A',
  module: 'notifications',
  auth: { kind: 'staff', permission: 'notifications.template.edit' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    templateId: id,
    key: z.string(),
    versions: z.array(
      z.looseObject({
        versionId: id,
        number: z.int(),
        status: z.string(),
        body: z.string(),
        placeholders: z.array(z.string()),
        segments: z.int(),
        createdAt: timestamp,
        createdBy: z.string(),
      }),
    ),
    type: z.string(),
    channel: z.string(),
  }),
  errors: ['RESOURCE_NOT_FOUND'],
});

/** Create a draft version. Versions are immutable once published. */
export const createNotificationTemplateVersion = operation({
  id: 'createNotificationTemplateVersion',
  method: 'POST',
  path: '/notification-templates/{templateId}/versions',
  stage: 'A',
  module: 'notifications',
  auth: { kind: 'staff', permission: 'notifications.template.edit' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    body: text,
  }),
  response: z.looseObject({
    versionId: id,
    placeholders: z.array(z.string()),
    segments: z.looseObject({ gsm7: z.int(), unicode: z.int() }),
  }),
  errors: ['VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Render a draft with a sample payload and report segments and missing placeholders. Sends nothing. */
export const previewNotificationTemplateVersion = operation({
  id: 'previewNotificationTemplateVersion',
  method: 'POST',
  path: '/notification-template-versions/{versionId}/previews',
  stage: 'A',
  module: 'notifications',
  auth: { kind: 'staff', permission: 'notifications.template.edit' },
  idempotencyKey: false,
  success: 200,
  body: z.strictObject({
    payload: record,
  }),
  response: z.looseObject({
    text: z.string(),
    segments: z.int(),
    encoding: z.enum(['GSM7', 'UNICODE']),
    missingPlaceholders: z.array(z.string()),
  }),
  errors: ['VALIDATION_FAILED', 'RESOURCE_NOT_FOUND'],
});

/** Publish a version. Fails when a placeholder does not exist in the event payload schema. */
export const publishNotificationTemplateVersion = operation({
  id: 'publishNotificationTemplateVersion',
  method: 'POST',
  path: '/notification-template-versions/{versionId}/publication',
  stage: 'A',
  module: 'notifications',
  auth: { kind: 'staff', permission: 'notifications.template.edit' },
  idempotencyKey: true,
  success: 200,
  response: z.looseObject({
    versionId: id,
    status: z.enum(['PUBLISHED']),
  }),
  errors: ['VALIDATION_FAILED', 'STATE_INVALID_TRANSITION', 'RESOURCE_NOT_FOUND'],
});

/** Find deliveries for support. The phone number is sent in the body (never in a URL), hashed with the log key and matched; it is not stored by this call and the search is audited. */
export const searchNotificationDeliveries = operation({
  id: 'searchNotificationDeliveries',
  method: 'POST',
  path: '/notification-delivery-searches',
  stage: 'A',
  module: 'notifications',
  auth: { kind: 'staff', permission: 'notifications.log.view' },
  idempotencyKey: false,
  success: 200,
  body: z.strictObject({
    phone: text,
    from: timestamp.optional(),
    to: timestamp.optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: shapes.notificationRows,
  }),
  errors: ['VALIDATION_INVALID_PHONE_ET', 'VALIDATION_FAILED'],
});

/** One delivery with provider, error class and failover attempt. No destination number is ever returned. */
export const getNotificationDelivery = operation({
  id: 'getNotificationDelivery',
  method: 'GET',
  path: '/notification-deliveries/{deliveryId}',
  stage: 'A',
  module: 'notifications',
  auth: { kind: 'staff', permission: 'notifications.log.view' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    deliveryId: id,
    templateKey: z.string(),
    channel: z.string(),
    state: z.enum(['QUEUED', 'SENT', 'DELIVERED', 'FAILED', 'SUPPRESSED']),
    provider: z.string(),
    attempts: z.array(z.looseObject({ at: timestamp, provider: z.string(), result: z.string() })),
    suppressedReason: z.string().nullable(),
  }),
  errors: ['RESOURCE_NOT_FOUND'],
});

/** The customer's preferences per channel and category. */
export const getNotificationPreferences = operation({
  id: 'getNotificationPreferences',
  method: 'GET',
  path: '/me/notification-preferences',
  stage: 'A',
  module: 'notifications',
  auth: { kind: 'customer' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(
      z.looseObject({ channel: z.string(), category: z.string(), enabled: z.boolean(), updatedAt: timestamp }),
    ),
  }),
  errors: [],
});

/** Replace preferences. Enabling MARKETING also records a consent through the consent routes. */
export const setNotificationPreferences = operation({
  id: 'setNotificationPreferences',
  method: 'PUT',
  path: '/me/notification-preferences',
  stage: 'A',
  module: 'notifications',
  auth: { kind: 'customer' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    items: z.array(z.strictObject({ channel: text, category: text, enabled: z.boolean() })),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({ channel: z.string(), category: z.string(), enabled: z.boolean(), updatedAt: timestamp }),
    ),
  }),
  errors: ['VALIDATION_FAILED'],
});

/** Consent history: grants and withdrawals with wording version and time. */
export const listMyConsents = operation({
  id: 'listMyConsents',
  method: 'GET',
  path: '/me/consents',
  stage: 'A',
  module: 'notifications',
  auth: { kind: 'customer' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        consentId: id,
        purpose: z.string(),
        wordingVersion: z.string(),
        channel: z.string(),
        grantedAt: timestamp,
        withdrawnAt: timestamp.nullable(),
      }),
    ),
  }),
  errors: [],
});

/** Grant a marketing consent for one channel. The wording shown must be the current wording version. */
export const grantConsent = operation({
  id: 'grantConsent',
  method: 'POST',
  path: '/me/consents',
  stage: 'A',
  module: 'notifications',
  auth: { kind: 'customer' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    purpose: z.enum(['MARKETING_SMS', 'MARKETING_EMAIL']),
    wordingVersion: text,
    channel: z.enum(['SMS', 'EMAIL']),
  }),
  response: z.looseObject({
    consentId: id,
    grantedAt: timestamp,
  }),
  errors: ['VALIDATION_FAILED'],
});

/** Withdraw a consent. It takes effect immediately; queued marketing messages are suppressed. */
export const withdrawConsent = operation({
  id: 'withdrawConsent',
  method: 'DELETE',
  path: '/me/consents/{consentId}',
  stage: 'A',
  module: 'notifications',
  auth: { kind: 'customer' },
  idempotencyKey: false,
  success: 204,
  errors: ['RESOURCE_NOT_FOUND'],
});

/** Opt out from a link or reply in a marketing message. The token is signed and single purpose; it carries no phone number. */
export const unsubscribeByToken = operation({
  id: 'unsubscribeByToken',
  method: 'POST',
  path: '/unsubscriptions',
  stage: 'A',
  module: 'notifications',
  auth: { kind: 'public' },
  idempotencyKey: true,
  success: 204,
  body: z.strictObject({
    token: text,
  }),
  errors: ['VALIDATION_FAILED'],
});

/** Versioned wording texts shown when consent is requested. */
export const listConsentWordings = operation({
  id: 'listConsentWordings',
  method: 'GET',
  path: '/consent-wordings',
  stage: 'A',
  module: 'notifications',
  auth: { kind: 'staff', permission: 'notifications.template.edit' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        wordingVersion: z.string(),
        purpose: z.string(),
        text: z.string(),
        effectiveFrom: timestamp,
        grantedCount: z.int(),
      }),
    ),
  }),
  errors: [],
});

/** Add a new wording version. Earlier versions stay readable so each consent can be proven. */
export const createConsentWording = operation({
  id: 'createConsentWording',
  method: 'POST',
  path: '/consent-wordings',
  stage: 'A',
  module: 'notifications',
  auth: { kind: 'staff', permission: 'notifications.template.edit' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    purpose: z.enum(['MARKETING_SMS', 'MARKETING_EMAIL']),
    text: text,
    effectiveFrom: timestamp,
  }),
  response: z.looseObject({
    wordingVersion: z.string(),
  }),
  errors: ['VALIDATION_FAILED'],
});
