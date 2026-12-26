import { z } from 'zod';
import { id, limit, money, picture, record, text, timestamp } from '../fields.ts';
import { operation } from '../operation.ts';
import * as shapes from '../shapes.ts';

/** Send a six-digit code by SMS. The limits (per number, device, network, day) are checked before the SMS gateway is called, so a refused request costs nothing. The phone number is in the body only, never in a URL. */
export const createOtpChallenge = operation({
  id: 'createOtpChallenge',
  method: 'POST',
  path: '/otp-challenges',
  stage: '0',
  module: 'identity',
  auth: { kind: 'public' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    phone: text,
    purpose: z.enum(['LOGIN', 'PHONE_CHANGE', 'STEP_UP']),
    deviceId: text.optional(),
  }),
  response: z.looseObject({
    challengeId: id,
    expiresAt: timestamp,
    resendAfterSeconds: z.int(),
    demoCode: z.string().optional(),
  }),
  errors: ['VALIDATION_INVALID_PHONE_ET', 'AUTH_OTP_RATE_LIMITED', 'VALIDATION_FAILED'],
});

/** Exchange a challenge and code for a session. A new customer is created on first success. A device not seen before for this customer gets a `LIMITED` session until step-up (IDN-004). Web clients receive the session as a secure HTTP-only cookie and the body carries no token; app clients receive `sessionToken` once. */
export const createSession = operation({
  id: 'createSession',
  method: 'POST',
  path: '/sessions',
  stage: '0',
  module: 'identity',
  auth: { kind: 'public' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    challengeId: id,
    code: text,
    device: record,
  }),
  response: z.looseObject({
    customerId: id,
    sessionToken: z.string().nullable(),
    expiresAt: timestamp,
    limited: z.boolean(),
    isNewCustomer: z.boolean(),
  }),
  errors: ['AUTH_OTP_INVALID', 'AUTH_OTP_EXPIRED', 'AUTH_OTP_RATE_LIMITED', 'VALIDATION_FAILED'],
});

/** Sign out. The session is added to the revocation list at once. */
export const revokeCurrentSession = operation({
  id: 'revokeCurrentSession',
  method: 'DELETE',
  path: '/sessions/current',
  stage: '0',
  module: 'identity',
  auth: { kind: 'customer' },
  idempotencyKey: false,
  success: 204,
  errors: ['AUTH_TOKEN_REVOKED'],
});

/** The signed-in customer. The phone number is masked; the full number is never returned. */
export const getMe = operation({
  id: 'getMe',
  method: 'GET',
  path: '/me',
  stage: '0',
  module: 'identity',
  auth: { kind: 'customer' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    customerId: id,
    status: z.enum(['ACTIVE', 'LOCKED']),
    limited: z.boolean(),
    name: z.string().nullable(),
    picture,
    email: z.string().nullable(),
    phoneMasked: z.string(),
    createdAt: timestamp,
  }),
  errors: [],
});

/** Change name or email. A phone number change is a separate flow (`POST /me/phone-changes`). */
export const updateMe = operation({
  id: 'updateMe',
  method: 'PATCH',
  path: '/me',
  stage: 'A',
  module: 'identity',
  auth: { kind: 'customer' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    name: text.optional(),
    email: text.nullable().optional(),
    pictureId: id.nullable().optional(),
  }),
  response: z.looseObject({
    customerId: id,
    name: z.string().nullable(),
    email: z.string().nullable(),
  }),
  errors: ['VALIDATION_FAILED', 'AUTH_DEVICE_VERIFICATION_REQUIRED'],
});

/** Start a phone number change: a code goes to the new number and a step-up code to the trusted device. A 24-hour cooling period applies to risky actions after completion and the old number is notified (IDN-006). */
export const createPhoneChange = operation({
  id: 'createPhoneChange',
  method: 'POST',
  path: '/me/phone-changes',
  stage: 'A',
  module: 'identity',
  auth: { kind: 'customer' },
  idempotencyKey: true,
  success: 202,
  body: z.strictObject({
    newPhone: text,
    newNumberChallengeId: id,
    newNumberCode: text,
    stepUpChallengeId: id,
    stepUpCode: text,
  }),
  response: z.looseObject({
    stateCode: z.enum(['COOLING_PERIOD_STARTED']),
    riskyActionsUnlockAt: timestamp,
  }),
  errors: [
    'VALIDATION_INVALID_PHONE_ET',
    'AUTH_OTP_INVALID',
    'AUTH_OTP_EXPIRED',
    'AUTH_PHONE_ALREADY_REGISTERED',
    'AUTH_DEVICE_VERIFICATION_REQUIRED',
  ],
});

/** The address book. Addresses live in the vault and are returned only to their owner. */
export const listAddresses = operation({
  id: 'listAddresses',
  method: 'GET',
  path: '/me/addresses',
  stage: 'A',
  module: 'identity',
  auth: { kind: 'customer' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        addressId: id,
        label: z.string().nullable(),
        recipientName: z.string(),
        contactPhoneMasked: z.string(),
        line1: z.string(),
        landmark: z.string(),
        subCity: z.string(),
        pin: z.looseObject({ lat: z.number(), lng: z.number() }),
        zoneKey: z.string(),
        isDefault: z.boolean(),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** Add an address. A landmark is required because street addresses are unreliable (BR-DEL). The pin is checked against the delivery zones. */
export const createAddress = operation({
  id: 'createAddress',
  method: 'POST',
  path: '/me/addresses',
  stage: 'A',
  module: 'identity',
  auth: { kind: 'customer' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    label: text.optional(),
    recipientName: text,
    contactPhone: text,
    line1: text,
    landmark: text,
    subCity: text,
    pin: record,
    isDefault: z.boolean().optional(),
  }),
  response: z.looseObject({
    addressId: id,
    zoneKey: z.string(),
  }),
  errors: [
    'VALIDATION_LANDMARK_REQUIRED',
    'DELIVERY_PIN_OUT_OF_ZONE',
    'DELIVERY_PIN_OUTSIDE_ETHIOPIA',
    'AUTH_DEVICE_VERIFICATION_REQUIRED',
    'VALIDATION_FAILED',
  ],
});

/** Change an address. Orders already placed keep their own snapshot. */
export const updateAddress = operation({
  id: 'updateAddress',
  method: 'PATCH',
  path: '/me/addresses/{addressId}',
  stage: 'A',
  module: 'identity',
  auth: { kind: 'customer' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    label: text.optional(),
    recipientName: text.optional(),
    contactPhone: text.optional(),
    line1: text.optional(),
    landmark: text.optional(),
    subCity: text.optional(),
    pin: record.optional(),
    isDefault: z.boolean().optional(),
  }),
  response: z.looseObject({
    addressId: id,
    zoneKey: z.string(),
  }),
  errors: [
    'VALIDATION_LANDMARK_REQUIRED',
    'DELIVERY_PIN_OUT_OF_ZONE',
    'DELIVERY_PIN_OUTSIDE_ETHIOPIA',
    'AUTH_DEVICE_VERIFICATION_REQUIRED',
    'RESOURCE_NOT_FOUND',
  ],
});

/** Remove an address from the address book. */
export const deleteAddress = operation({
  id: 'deleteAddress',
  method: 'DELETE',
  path: '/me/addresses/{addressId}',
  stage: 'A',
  module: 'identity',
  auth: { kind: 'customer' },
  idempotencyKey: false,
  success: 204,
  errors: ['RESOURCE_NOT_FOUND'],
});

/** Ask for access, export, correction, deletion or objection. Deletion is executed by key destruction after approval (PRM-003) and is refused while a legal hold exists. */
export const createPrivacyRequest = operation({
  id: 'createPrivacyRequest',
  method: 'POST',
  path: '/me/privacy-requests',
  stage: 'A',
  module: 'identity',
  auth: { kind: 'customer' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    kind: z.enum(['ACCESS', 'EXPORT', 'CORRECTION', 'DELETION', 'OBJECTION']),
    note: text.optional(),
  }),
  response: z.looseObject({
    requestId: id,
    status: z.enum(['RECEIVED']),
    dueAt: timestamp,
  }),
  errors: ['PRIVACY_REQUEST_ON_HOLD', 'VALIDATION_FAILED'],
});

/** The customer's own requests and their status. */
export const listMyPrivacyRequests = operation({
  id: 'listMyPrivacyRequests',
  method: 'GET',
  path: '/me/privacy-requests',
  stage: 'A',
  module: 'identity',
  auth: { kind: 'customer' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        requestId: id,
        kind: z.string(),
        status: z.string(),
        receivedAt: timestamp,
        dueAt: timestamp,
        completedAt: timestamp.nullable(),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** The category tree with VAT class hidden from the public view. */
export const listCategories = operation({
  id: 'listCategories',
  method: 'GET',
  path: '/categories',
  stage: '0',
  module: 'catalogue',
  auth: { kind: 'public' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        categoryId: id,
        parentId: id.nullable(),
        key: z.string(),
        name: z.string(),
        childCount: z.int(),
        vatClass: z.string(),
      }),
    ),
  }),
  errors: [],
});

/** Product detail: the product, its active variants (colours) and, for each, its offers (sizes) with availability, current price and published measurements. Only ACTIVE variants and non-retired offers are returned; KIDS products are hidden unless `catalogue.kids_enabled` is true (CAT-004). */
export const getProduct = operation({
  id: 'getProduct',
  method: 'GET',
  path: '/products/{productId}',
  stage: '0',
  module: 'catalogue',
  auth: { kind: 'public' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    productId: id,
    title: z.string(),
    brand: z.string(),
    description: z.string().nullable(),
    audience: z.enum(['WOMEN', 'MEN', 'UNISEX', 'GIRLS', 'BOYS']),
    categoryId: id,
    variants: z.array(
      z.looseObject({
        variantId: id,
        slug: z.string(),
        colour: z.string(),
        price: money,
        compareAt: money.nullable(),
        images: z.array(z.looseObject({ url: z.string(), shotType: z.string() })),
        originClass: z.string(),
        offers: z.array(z.looseObject({ offerId: id, sizeLabel: z.string(), available: z.boolean() })),
      }),
    ),
    ratingSummary: record.nullable(),
  }),
  errors: ['CONTENT_NOT_PUBLISHED', 'RESOURCE_NOT_FOUND'],
});

/** One variant by id with its offers and the sibling variants of the same product. A variant is also readable by slug at `/product-colours/by-slug/{slug}`, which returns the same body (CAT-015). */
export const getVariant = operation({
  id: 'getVariant',
  method: 'GET',
  path: '/product-colours/{variantId}',
  stage: '0',
  module: 'catalogue',
  auth: { kind: 'public' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    variantId: id,
    productId: id,
    slug: z.string(),
    colour: z.string(),
    price: money,
    compareAt: money.nullable(),
    offers: z.array(
      z.looseObject({
        offerId: id,
        sizeLabel: z.string(),
        available: z.boolean(),
        lowStock: z.int().nullable(),
        garmentMeasurements: record,
      }),
    ),
    siblings: z.array(
      z.looseObject({ variantId: id, slug: z.string(), colour: z.string(), thumbnail: z.string().nullable() }),
    ),
    title: z.string(),
    brand: z.string(),
  }),
  errors: ['CONTENT_NOT_PUBLISHED', 'RESOURCE_NOT_FOUND'],
});

/** Same response as `getVariant`; the slug is a public URL convenience and never a reference stored by another module (CAT-012). */
export const getVariantBySlug = operation({
  id: 'getVariantBySlug',
  method: 'GET',
  path: '/product-colours/by-slug/{slug}',
  stage: '0',
  module: 'catalogue',
  auth: { kind: 'public' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    variantId: id,
    productId: id,
    slug: z.string(),
    colour: z.string(),
    price: money,
    compareAt: money.nullable(),
    offers: z.array(
      z.looseObject({
        offerId: id,
        sizeLabel: z.string(),
        available: z.boolean(),
        lowStock: z.int().nullable(),
        garmentMeasurements: record,
      }),
    ),
    siblings: z.array(
      z.looseObject({ variantId: id, slug: z.string(), colour: z.string(), thumbnail: z.string().nullable() }),
    ),
    title: z.string(),
    brand: z.string(),
  }),
  errors: ['CONTENT_NOT_PUBLISHED', 'RESOURCE_NOT_FOUND'],
});

/** Bulk id resolution for the bag, orders and saved items. Retired or hidden offers are returned flagged unavailable, never dropped (CAT-014). A read; no idempotency key. */
export const resolveOffers = operation({
  id: 'resolveOffers',
  method: 'POST',
  path: '/offers:resolve',
  stage: '0',
  module: 'catalogue',
  auth: { kind: 'cart' },
  idempotencyKey: false,
  success: 200,
  body: z.strictObject({
    offerIds: z.array(id),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({ offerId: id, variantId: id, productId: id, status: z.string(), available: z.boolean() }),
    ),
  }),
  errors: ['VALIDATION_FAILED'],
});

/** Bulk resolution of variant ids to (variant, product, status). A read; no idempotency key. */
export const resolveVariants = operation({
  id: 'resolveVariants',
  method: 'POST',
  path: '/variants:resolve',
  stage: '0',
  module: 'catalogue',
  auth: { kind: 'cart' },
  idempotencyKey: false,
  success: 200,
  body: z.strictObject({
    variantIds: z.array(id),
  }),
  response: z.looseObject({
    items: z.array(z.looseObject({ variantId: id, productId: id, status: z.string(), slug: z.string() })),
  }),
  errors: ['VALIDATION_FAILED'],
});

/** Search and browse with filters, facets and sorting. Cursor pagination only; the sort is deterministic with ties broken by id (SRC-006). The body of `q` is normalised, tokenised, and matched with typo tolerance and synonyms (SRC-004). */
export const searchVariants = operation({
  id: 'searchVariants',
  method: 'GET',
  path: '/product-colours',
  stage: 'A',
  module: 'search',
  auth: { kind: 'public' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    q: z.string().optional(),
    categoryId: id.optional(),
    brand: z.string().optional(),
    size: z.string().optional(),
    colour: z.string().optional(),
    priceMin: z.coerce.number().int().optional(),
    priceMax: z.coerce.number().int().optional(),
    audience: z.enum(['WOMEN', 'MEN', 'UNISEX', 'GIRLS', 'BOYS']).optional(),
    creatorId: id.optional(),
    sort: z.enum(['RELEVANCE', 'NEWEST', 'PRICE_ASC', 'PRICE_DESC']).optional(),
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        variantId: id,
        productId: id,
        slug: z.string(),
        title: z.string(),
        brand: z.string(),
        colour: z.string(),
        price: money,
        compareAt: money.nullable(),
        thumbnail: z.string().nullable(),
        available: z.boolean(),
      }),
    ),
    facets: record,
    nextCursor: z.string().nullable(),
    totalEstimate: z.int(),
  }),
  errors: ['VALIDATION_FAILED'],
});

/** Prefix suggestions from products, brands and categories within `SEARCH_P95_BUDGET_MS`. */
export const listSearchSuggestions = operation({
  id: 'listSearchSuggestions',
  method: 'GET',
  path: '/search-suggestions',
  stage: 'A',
  module: 'search',
  auth: { kind: 'public' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    q: z.string(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(z.looseObject({ text: z.string(), kind: z.string(), targetId: id })),
  }),
  errors: ['VALIDATION_FAILED'],
});

/** Public list of ACTIVE creators. */
export const listCreators = operation({
  id: 'listCreators',
  method: 'GET',
  path: '/creators',
  stage: 'A',
  module: 'creators',
  auth: { kind: 'public' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        creatorId: id,
        handle: z.string(),
        displayName: z.string(),
        avatarUrl: z.string().nullable(),
        followerCount: z.int(),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** Public creator page data. The handle is a public URL convenience; looks and follows reference `creatorId`. */
export const getCreator = operation({
  id: 'getCreator',
  method: 'GET',
  path: '/creators/{handle}',
  stage: 'A',
  module: 'creators',
  auth: { kind: 'public' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    creatorId: id,
    handle: z.string(),
    displayName: z.string(),
    bio: z.string().nullable(),
    links: z.array(z.looseObject({ label: z.string(), url: z.string() })),
    avatarUrl: z.string().nullable(),
    followerCount: z.int(),
    favouriteCount: z.int(),
  }),
  errors: ['CREATOR_NOT_FOUND'],
});

/** Published looks of a creator. A look with no available item is omitted (CRT-007). */
export const listCreatorLooks = operation({
  id: 'listCreatorLooks',
  method: 'GET',
  path: '/creators/{handle}/looks',
  stage: 'A',
  module: 'creators',
  auth: { kind: 'public' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        lookId: id,
        title: z.string(),
        coverImageUrl: z.string().nullable(),
        disclosureLabel: z.string(),
        publishedAt: timestamp,
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: ['CREATOR_NOT_FOUND'],
});

/** The creator's closet picks. Picks of inactive variants are omitted (CRT-008). */
export const listCreatorCloset = operation({
  id: 'listCreatorCloset',
  method: 'GET',
  path: '/creators/{handle}/closet',
  stage: 'A',
  module: 'creators',
  auth: { kind: 'public' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        variantId: id,
        productId: id,
        title: z.string(),
        note: z.string().nullable(),
        price: money,
        thumbnail: z.string().nullable(),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: ['CREATOR_NOT_FOUND'],
});

/** One published look with its photos, the disclosure label and the exact items (variant and offer) with live price and availability. Carries the attribution link used by `POST /attribution-touches`. */
export const getLook = operation({
  id: 'getLook',
  method: 'GET',
  path: '/looks/{lookId}',
  stage: 'A',
  module: 'creators',
  auth: { kind: 'public' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    lookId: id,
    creatorId: id,
    title: z.string(),
    description: z.string().nullable(),
    disclosureLabel: z.string(),
    assets: z.array(z.looseObject({ url: z.string(), position: z.int() })),
    items: z.array(
      z.looseObject({
        variantId: id,
        offerId: id.nullable(),
        title: z.string(),
        note: z.string().nullable(),
        price: money,
        available: z.boolean(),
      }),
    ),
    publishedAt: timestamp,
  }),
  errors: ['RESOURCE_NOT_FOUND'],
});

/** A published page. A preview token (`previewToken` query) shows a draft without caching until it expires after `CONTENT_PREVIEW_TTL_MINUTES`. */
export const getPage = operation({
  id: 'getPage',
  method: 'GET',
  path: '/pages/{slug}',
  stage: 'A',
  module: 'content',
  auth: { kind: 'public' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    previewToken: z.string().optional(),
  }),
  response: z.looseObject({
    pageId: id,
    slug: z.string(),
    kind: z.enum(['HOME', 'LANDING', 'POLICY', 'HELP', 'SIZE_GUIDE']),
    title: z.string(),
    versionNo: z.int(),
    effectiveFrom: timestamp.nullable(),
    blocks: z.array(z.looseObject({ blockType: z.string(), data: record })),
  }),
  errors: ['CONTENT_NOT_PUBLISHED'],
});

/** Non-secret configuration for the storefront and apps: feature flags in effect, limits shown in the interface, minimum app version. Secrets are never returned. */
export const getPublicConfig = operation({
  id: 'getPublicConfig',
  method: 'GET',
  path: '/config/public',
  stage: 'A',
  module: 'config',
  auth: { kind: 'public' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    flags: record,
    values: record,
    minimumAppVersion: z.string(),
    maintenance: z.boolean(),
  }),
  errors: [],
});

/** The current cart, re-priced and revalidated. An anonymous cart is identified by a random cookie id and merges into the customer's cart on sign-in, summing quantities up to the line maximum (CHK-001). */
export const getCart = operation({
  id: 'getCart',
  method: 'GET',
  path: '/carts/current',
  stage: '0',
  module: 'checkout',
  auth: { kind: 'cart' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    cartId: id,
    lines: shapes.cartLines,
    totals: shapes.cartTotals,
    promo: shapes.cartPromo.nullable(),
    giftCard: z.looseObject({ giftCardId: id, maskedCode: z.string(), applied: money }).nullable(),
    giftCardLines: z.array(
      z.looseObject({ lineId: id, amount: money, recipientPhoneMasked: z.string(), message: z.string().nullable() }),
    ),
    itemCount: z.int(),
    freeDeliveryFrom: money.nullable(),
  }),
  errors: [],
});

/** Set the quantity of an offer in the cart; 0 removes the line. The maximum per line is `CART_MAX_QTY_PER_LINE`. The cart is re-priced; a total that changed since the client last saw it returns `CART_PRICE_CHANGED` with the new totals instead of applying silently (CHK-003). */
export const setCartLine = operation({
  id: 'setCartLine',
  method: 'PUT',
  path: '/carts/current/lines/{offerId}',
  stage: '0',
  module: 'checkout',
  auth: { kind: 'cart' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    quantity: z.int(),
    lookId: id.optional(),
  }),
  response: z.looseObject({
    cartId: id,
    lines: shapes.cartLines,
    totals: shapes.cartTotals,
    promo: shapes.cartPromo.nullable(),
    giftCard: z.looseObject({ giftCardId: id, maskedCode: z.string(), applied: money }).nullable(),
    giftCardLines: z.array(
      z.looseObject({ lineId: id, amount: money, recipientPhoneMasked: z.string(), message: z.string().nullable() }),
    ),
    itemCount: z.int(),
    freeDeliveryFrom: money.nullable(),
  }),
  errors: [
    'CATALOGUE_OFFER_NOT_FOUND',
    'CATALOGUE_OFFER_UNAVAILABLE',
    'STOCK_INSUFFICIENT',
    'CART_PRICE_CHANGED',
    'VALIDATION_FAILED',
  ],
});

/** Snapshot the cart into a checkout session: lines, prices, VAT decomposition, delivery fee for the chosen address and totals, plus the seller identity, delivery time and return policy that must be shown (CHK-009). The session reserves stock for `CHECKOUT_RESERVATION_TTL_MINUTES`. Editing the cart supersedes the session. */
export const createCheckoutSession = operation({
  id: 'createCheckoutSession',
  method: 'POST',
  path: '/checkout-sessions',
  stage: '0',
  module: 'checkout',
  auth: { kind: 'customer' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    addressId: id,
    deliveryWindow: record.optional(),
  }),
  response: z.looseObject({
    checkoutSessionId: id,
    expiresAt: timestamp,
    lines: shapes.cartLines,
    totals: z.looseObject({
      itemsGross: money,
      discount: money,
      delivery: money,
      giftCard: money,
      total: money,
      vatTotal: money,
    }),
    delivery: z.looseObject({
      zoneKey: z.string(),
      fee: money,
      earliestWindow: z.looseObject({ startsAt: timestamp, endsAt: timestamp }),
      windows: z.array(z.looseObject({ startsAt: timestamp, endsAt: timestamp })),
    }),
    seller: z.looseObject({ name: z.string(), tinMasked: z.string(), address: z.string() }),
    returnPolicyPage: z.string(),
    paymentMethods: z.array(
      z.looseObject({ method: z.string(), name: z.string(), available: z.boolean(), walletLimit: money.nullable() }),
    ),
    policyVersionIds: z.array(id),
  }),
  errors: [
    'CART_EMPTY',
    'STOCK_INSUFFICIENT',
    'CART_PRICE_CHANGED',
    'CART_PROMO_EXPIRED',
    'CHECKOUT_DELIVERY_UNAVAILABLE',
    'DELIVERY_PIN_OUT_OF_ZONE',
    'RISK_STEP_UP_REQUIRED',
    'PAYMENT_WALLET_LIMIT_EXCEEDED',
    'AUTH_DEVICE_VERIFICATION_REQUIRED',
  ],
});

/** Place an order from a checkout session in one transaction (CONSISTENCY_AND_SAGAS section 1): order and lines with snapshots, stock reservation converted, payment intent created. The same `Idempotency-Key` returns the first response. A review step (`CHECKOUT_REVIEW_REQUIRED`) must have been acknowledged on the session. */
export const placeOrder = operation({
  id: 'placeOrder',
  method: 'POST',
  path: '/orders',
  stage: '0',
  module: 'orders',
  auth: { kind: 'customer' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    checkoutSessionId: id,
    paymentMethod: text,
    reviewAcknowledged: z.boolean(),
    policyVersionIds: z.array(id),
  }),
  response: z.looseObject({
    orderId: id,
    orderNo: z.string(),
    status: z.enum(['PENDING_PAYMENT']),
    payment: z.looseObject({
      intentId: id,
      action: z.enum(['REDIRECT', 'POLL', 'NONE']),
      redirectUrl: z.string().nullable(),
      expiresAt: timestamp,
    }),
    totals: shapes.orderTotals,
  }),
  errors: [
    'CHECKOUT_REVIEW_REQUIRED',
    'CART_PRICE_CHANGED',
    'STOCK_INSUFFICIENT',
    'RISK_STEP_UP_REQUIRED',
    'RISK_REVIEW_REQUIRED',
    'PAYMENT_PROVIDER_UNAVAILABLE',
    'PAYMENT_WALLET_LIMIT_EXCEEDED',
    'VALIDATION_FAILED',
    'RESOURCE_NOT_FOUND',
  ],
});

/** The customer's orders, newest first. */
export const listMyOrders = operation({
  id: 'listMyOrders',
  method: 'GET',
  path: '/orders',
  stage: '0',
  module: 'orders',
  auth: { kind: 'customer' },
  idempotencyKey: false,
  success: 200,
  query: z.strictObject({
    cursor: z.string().optional(),
    limit: limit.optional(),
  }),
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        orderId: id,
        orderNo: z.string(),
        status: z.string(),
        placedAt: timestamp,
        total: money,
        lineCount: z.int(),
        images: z.array(z.string()),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  errors: [],
});

/** One order with line snapshots, totals and the timeline of events. Order status is derived from line status (ORD-001). */
export const getMyOrder = operation({
  id: 'getMyOrder',
  method: 'GET',
  path: '/orders/{orderId}',
  stage: '0',
  module: 'orders',
  auth: { kind: 'customer' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    orderId: id,
    orderNo: z.string(),
    status: z.enum([
      'PENDING_PAYMENT',
      'APPROVED',
      'IN_FULFILMENT',
      'SHIPPED',
      'DELIVERED',
      'CLOSED',
      'CANCELLED',
      'EXPIRED',
    ]),
    placedAt: timestamp,
    lines: shapes.orderLines,
    totals: shapes.orderTotals,
    timeline: z.array(z.looseObject({ eventType: z.string(), occurredAt: timestamp, lineId: id.nullable() })),
    address: shapes.address,
    window: z.looseObject({ startsAt: timestamp, endsAt: timestamp }),
    giftCards: z.array(z.looseObject({ lineId: id, amount: money, recipientPhoneMasked: z.string() })),
    payment: z.looseObject({
      intentId: id.nullable(),
      method: z.string(),
      status: z.string(),
      expiresAt: timestamp.nullable(),
    }),
    delivery: shapes.orderDelivery.nullable(),
    returnWindowEndsAt: timestamp.nullable(),
    canCancel: z.boolean(),
    canReturn: z.boolean(),
    returns: z.array(z.looseObject({ returnId: id, returnNo: z.string(), status: z.string() })),
  }),
  errors: ['ORDER_NOT_FOUND'],
});

/** Cancel until the lines are PICKED: stock is released and a refund starts if paid. After PICKED the request becomes an intercept request for staff (`ORDER_CANNOT_CANCEL` with `interceptOffered`). */
export const cancelMyOrder = operation({
  id: 'cancelMyOrder',
  method: 'POST',
  path: '/orders/{orderId}/cancellations',
  stage: '0',
  module: 'orders',
  auth: { kind: 'customer' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    reasonCode: text,
    note: text.optional(),
  }),
  response: z.looseObject({
    orderId: id,
    status: z.enum(['CANCELLED']),
    refundId: id.nullable(),
  }),
  errors: ['ORDER_CANNOT_CANCEL', 'ORDER_NOT_FOUND', 'ORDER_INVALID_TRANSITION'],
});

/** Poll after a redirect or wallet prompt. `PENDING_CONFIRMATION` and `UNKNOWN` are normal states, not errors (PAY-005). */
export const getPaymentStatus = operation({
  id: 'getPaymentStatus',
  method: 'GET',
  path: '/orders/{orderId}/payment-status',
  stage: '0',
  module: 'payments',
  auth: { kind: 'customer' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    orderId: id,
    intentStatus: z.enum([
      'CREATED',
      'REQUIRES_ACTION',
      'PROCESSING',
      'SUCCEEDED',
      'FAILED',
      'EXPIRED',
      'CANCELLED',
      'UNKNOWN',
    ]),
    action: z.enum(['REDIRECT', 'POLL']).nullable(),
    nextPollAfterSeconds: z.int(),
    failureCode: z.string().nullable(),
  }),
  errors: ['ORDER_NOT_FOUND'],
});

/** Retry or change the method of an open intent that failed or expired while the order still holds its reservation. At most one open intent exists per order (PAY-002). */
export const retryPayment = operation({
  id: 'retryPayment',
  method: 'POST',
  path: '/payment-intents/{intentId}/actions',
  stage: 'A',
  module: 'payments',
  auth: { kind: 'customer' },
  idempotencyKey: true,
  success: 200,
  body: z.strictObject({
    method: text,
  }),
  response: z.looseObject({
    intentId: id,
    action: z.enum(['REDIRECT', 'POLL', 'NONE']),
    redirectUrl: z.string().nullable(),
    expiresAt: timestamp,
  }),
  errors: [
    'PAYMENT_PROVIDER_UNAVAILABLE',
    'PAYMENT_WALLET_LIMIT_EXCEEDED',
    'PAYMENT_REFERENCE_REUSED',
    'STATE_INVALID_TRANSITION',
    'RESOURCE_NOT_FOUND',
  ],
});

/** Registered invoices and credit notes of the order with secure links that open without signing in. */
export const listMyInvoices = operation({
  id: 'listMyInvoices',
  method: 'GET',
  path: '/orders/{orderId}/invoices',
  stage: 'A',
  module: 'invoicing',
  auth: { kind: 'customer' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    items: z.array(
      z.looseObject({
        documentId: id,
        docType: z.string(),
        number: z.string(),
        status: z.string(),
        total: money,
        linkUrl: z.string().nullable(),
        issuedAt: timestamp,
      }),
    ),
  }),
  errors: ['ORDER_NOT_FOUND', 'FISCAL_REGISTRATION_PENDING'],
});

/** Delivery status, window and tracking. The one-time delivery code is sent by SMS only and is never in this response. */
export const getMyDelivery = operation({
  id: 'getMyDelivery',
  method: 'GET',
  path: '/orders/{orderId}/delivery',
  stage: 'A',
  module: 'delivery',
  auth: { kind: 'customer' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    deliveryId: id.nullable(),
    status: z.string().nullable(),
    window: z.looseObject({ startsAt: timestamp, endsAt: timestamp }).nullable(),
    trackingNo: z.string().nullable(),
    attempts: z.int(),
    events: z.array(z.looseObject({ status: z.string(), occurredAt: timestamp })),
    rescheduleToken: z.string().nullable(),
  }),
  errors: ['ORDER_NOT_FOUND'],
});

/** Request a return of delivered lines. Eligibility (window, category exclusions, condition, statutory floor) is evaluated first; a defect needs a photo. Size problems offer an exchange before a refund (RET-005). */
export const createReturn = operation({
  id: 'createReturn',
  method: 'POST',
  path: '/orders/{orderId}/returns',
  stage: 'A',
  module: 'returns',
  auth: { kind: 'customer' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    lines: z.array(
      z.strictObject({ orderLineId: id, quantity: z.int(), reasonCode: text, photoAssetIds: z.array(id).optional() }),
    ),
    customerNote: text.optional(),
    preferredPickup: record.optional(),
  }),
  response: z.looseObject({
    returnId: id,
    status: z.enum(['REQUESTED']),
    windowEndsAt: timestamp,
    exchangeOffered: z.boolean(),
    returnNo: z.string(),
  }),
  errors: ['RETURN_WINDOW_CLOSED', 'RETURN_NOT_ELIGIBLE', 'VALIDATION_FAILED', 'ORDER_NOT_FOUND'],
});

/** The customer's view of one return. Staff read the same case through `GET /returns/{returnId}`. */
export const getMyReturn = operation({
  id: 'getMyReturn',
  method: 'GET',
  path: '/me/returns/{returnId}',
  stage: 'A',
  module: 'returns',
  auth: { kind: 'customer' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    returnId: id,
    orderId: id,
    status: z.string(),
    lines: z.array(
      z.looseObject({
        orderLineId: id,
        title: z.string(),
        sizeLabel: z.string(),
        image: z.string().nullable(),
        quantity: z.int(),
        reasonCode: z.string(),
      }),
    ),
    refund: z.looseObject({ amount: money, status: z.string() }).nullable(),
    timeline: z.array(z.looseObject({ status: z.string(), occurredAt: timestamp })),
    returnNo: z.string(),
  }),
  errors: ['RESOURCE_NOT_FOUND'],
});

/** Record a click from a look, creator page or creator code. The body carries only ids and the rotating anonymous visit token; no personal data (ATT-001). */
export const recordAttributionTouch = operation({
  id: 'recordAttributionTouch',
  method: 'POST',
  path: '/attribution-touches',
  stage: 'A',
  module: 'attribution',
  auth: { kind: 'public' },
  idempotencyKey: true,
  success: 202,
  body: z.strictObject({
    creatorId: id,
    lookId: id.optional(),
    source: z.enum(['LOOK', 'CREATOR_PAGE', 'CODE', 'LINK']),
    visitToken: text,
    campaignId: id.optional(),
  }),
  response: z.looseObject({
    touchId: id,
  }),
  errors: ['VALIDATION_FAILED', 'CREATOR_NOT_FOUND'],
});

/** Analytics intake, only with the customer's ANALYTICS consent. Fire and forget: the endpoint never blocks the user flow, is size limited (`ANALYTICS_EVENT_MAX_BYTES`) and rate limited. Unknown events or properties are rejected as a whole. */
export const ingestAnalyticsEvents = operation({
  id: 'ingestAnalyticsEvents',
  method: 'POST',
  path: '/events',
  stage: 'A',
  module: 'analytics-events',
  auth: { kind: 'public' },
  idempotencyKey: false,
  success: 202,
  body: z.strictObject({
    events: z.array(record),
  }),
  response: z.looseObject({
    accepted: z.int(),
  }),
  errors: ['ANALYTICS_EVENT_REJECTED'],
});

/** The customer opens a case, optionally about an order or a return. */
export const createSupportCase = operation({
  id: 'createSupportCase',
  method: 'POST',
  path: '/support-cases',
  stage: 'A',
  module: 'support',
  auth: { kind: 'customer' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    category: text,
    subject: text,
    message: text,
    orderId: id.optional(),
    returnId: id.optional(),
  }),
  response: z.looseObject({
    caseId: id,
    caseNo: z.string(),
    status: z.enum(['OPEN']),
  }),
  errors: ['VALIDATION_FAILED', 'ORDER_NOT_FOUND'],
});

/** The customer's view of a case: status and customer-visible notes only. */
export const getMySupportCase = operation({
  id: 'getMySupportCase',
  method: 'GET',
  path: '/support-cases/{caseId}',
  stage: 'A',
  module: 'support',
  auth: { kind: 'customer' },
  idempotencyKey: false,
  success: 200,
  response: z.looseObject({
    caseId: id,
    caseNo: z.string(),
    status: z.enum(['OPEN', 'PENDING_CUSTOMER', 'PENDING_INTERNAL', 'RESOLVED', 'CLOSED']),
    subject: z.string(),
    notes: z.array(z.looseObject({ noteId: id, authorKind: z.string(), body: z.string(), createdAt: timestamp })),
    category: z.string(),
  }),
  errors: ['RESOURCE_NOT_FOUND'],
});

/** The customer adds a message to their case. */
export const addSupportCaseMessage = operation({
  id: 'addSupportCaseMessage',
  method: 'POST',
  path: '/support-cases/{caseId}/messages',
  stage: 'A',
  module: 'support',
  auth: { kind: 'customer' },
  idempotencyKey: true,
  success: 201,
  body: z.strictObject({
    body: text,
  }),
  response: z.looseObject({
    noteId: id,
  }),
  errors: ['RESOURCE_NOT_FOUND', 'VALIDATION_FAILED'],
});
