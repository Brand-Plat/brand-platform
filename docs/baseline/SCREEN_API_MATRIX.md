# Screen, API and event matrix

> Snapshot of `apps/storefront` at commit `2339906` (27 December 2026), taken for T0-001. It is not updated when the shop changes. It records what the imported shop does, not what we agreed to build: a screen listed here is not a requirement. Requirements win where they differ. Problems are in [GAP_REGISTER.md](GAP_REGISTER.md).

## How to read it

- Operations are in [docs/api/contracts/](../api/contracts/README.md). The letter is the operation's stage. "Proposed" means `packages/contracts` declares it and the API documents don't.
- **Snapshot** stands for `lib/data/live.ts`: `getCatalogueSnapshot` (A, proposed), `listCategories`, `getVariantBySlug` and `getProduct` (0). It keeps prices and stock of the demo products current and adds products the demo data lacks.
- **Events** ([EVENTS.md](../architecture/EVENTS.md)) are those that change what the screen shows. The shop receives none itself: it reads again. It also sends none, not even analytics (`ingestAnalyticsEvents`, A).
- Screens and their addresses are in [UI_INVENTORY.md](UI_INVENTORY.md).

## Screens

| ID | Screen | Stage | API operations | Demo content and own text | Events | Missing, proposed or not used |
|---|---|---|---|---|---|---|
| SF-01 | Welcome | A | snapshot | home/welcome | `content.published` | The slides and shop links have no operation |
| SF-02 | Home: women, men | A | snapshot, `getCampaignSlot` (A, proposed), `getCreator` (A) | home/women, home/men, get-the-look, stories/index | `catalogue.changed`, `price.changed`, `stock.changed`, `content.published` | The feed of 13 kinds of tile; `getCampaignSlot` is proposed |
| SF-03 | Home: kids | A, hidden | snapshot, `getCampaignSlot` (A, proposed), `getCreator` (A) | home/kids, home/kids-interests | `catalogue.changed`, `price.changed`, `stock.changed` | The feed; saving interests; the `catalogue.kids_enabled` switch |
| SF-04 | Listing and search results | A | snapshot, `listCategories` (0) | listings, navigation/categories, navigation/listing-pages, products | `catalogue.changed`, `price.changed`, `stock.changed`, `index.updated` | `searchVariants` and `listSearchSuggestions` exist and aren't used: the shop filters, sorts and searches in its own server |
| SF-05 | Product | 0 | `getVariantBySlug` (0), `getProduct` (0), snapshot | products, reviews, looks, stories; own text: size-guides | `catalogue.changed`, `price.changed`, `stock.changed` | Reviews (C), size advice (C), matching items (C), report a product, size guides |
| SF-06 | Page from the content editor, with preview | A | `getPage` (A), `getLook` (A), snapshot | none | `content.published` | Shows a draft when the address carries a preview token. The campaign strip links here. A product that moved is redirected in `next.config.ts` instead, from the `gone` file |
| SF-07 | Landing pages | A | snapshot | landing, stories/index, designer-pages | `content.published` | Every block; `getPage` holds text pages only |
| SF-08 | Brand page | A | snapshot | explore, explore/title-pictures | `content.published` | Banners and rows of products by brand |
| SF-09 | Collection | A | snapshot | collections | `content.published`, `stock.changed` | A list of chosen products with a banner |
| SF-10 | Story article | A | snapshot | releases | `content.published` | Articles with pictures, video and products |
| SF-11 | Stories | A | snapshot | stories, stories/index, stories/sponsors | `content.published`, `media.ready` | Stories and their slides |
| SF-12 | "Steal the look": women, men | A | none | get-the-look, navigation/phone-categories | `look.published` | All of it: styles, outfits and creators come from one demo file |
| SF-13 | Outfit or video | A | `getLook` (A), `listCreators` (A), `listCreatorLooks` (A), snapshot | looks, looks/more-links | `look.published`, `stock.changed` | Suggested outfits; video. The look operations serve only looks the demo data lacks |
| SF-14 | Creator | A | `getCreator` (A), `getLook` (A), `listCreatorLooks` (A), `listCreatorCloset` (A), snapshot | creators | `look.published` | Page colours, hero picture, feed order, suggested creators |
| SF-15 | Creator's closet | A | `getCreator` (A), `listCreatorLooks` (A), `getLook` (A) | closets, creators | `look.published` | The closet comes from its demo file only: `listCreatorCloset` never fills it and its prices are never refreshed |
| SF-16 | Recommended products | C | snapshot | products, home | `stock.changed` | Any recommendation |
| SF-17 | Board | C | snapshot, `getVariantBySlug` (0) | boards, products | `stock.changed` | Boards. Stage C, no operation in use |
| SF-18 | Favourites board | C | snapshot, `getVariantBySlug` (0) | products | `stock.changed` | Same. Kept in this browser |
| SF-19 | Bag | 0 | `getCart` (0), `setCartLine` (0), `getVariantBySlug` (0), `getCampaignSlot` (A, proposed), `applyPromoCode` (A), `removePromoCode` (A), `listMyGiftCards` (B), `redeemGiftCard` (B), `applyGiftCardPayment` (B), `removeGiftCardLine` (B) | bag-wall, products | `stock.changed`, `price.changed`, `promotion.applied` | `resolveOffers` isn't used |
| SF-20 | Sign-in and registration | 0 | `createOtpChallenge` (0), `createSession` (0), `updateMe` (A), `getMe` (0) | none | `user.registered` | A customer's name needs `updateMe`, which is Stage A. `AUTH_DEVICE_VERIFICATION_REQUIRED` has no screen |
| SF-21 | Sign-out | 0 | `revokeCurrentSession` (0) | none | none |  |
| SF-22 | Checkout: address | 0 | `getCart` (0), `getCampaignSlot` (A, proposed), `createCheckoutSession` (0), `getMyOrder` (0), `listAddresses` (A), `createAddress` (A), `updateAddress` (A) | none | `stock.changed` | All address operations are Stage A. `getMyOrder` is for looking back at an order already placed (`?order=`), here and on the next two screens |
| SF-23 | Checkout: payment method | 0 | `getCart` (0), `getCampaignSlot` (A, proposed), `createCheckoutSession` (0), `getMyOrder` (0), `listAddresses` (A), `applyPromoCode` (A), `removePromoCode` (A), `listMyGiftCards` (B), `redeemGiftCard` (B), `applyGiftCardPayment` (B) | none | `stock.changed` | Promo codes are Stage A and gift cards Stage B |
| SF-24 | Checkout: review and pay | 0 | `getCart` (0), `setCartLine` (0), `removeGiftCardLine` (B), `getCampaignSlot` (A, proposed), `createCheckoutSession` (0), `getMyOrder` (0), `listAddresses` (A), `placeOrder` (0), `createOtpChallenge` (0), `verifyStepUp` (A), `applyPromoCode` (A), `removePromoCode` (A), `listMyGiftCards` (B), `redeemGiftCard` (B), `applyGiftCardPayment` (B) | none | `order.placed`, `payment.intent_created` | `verifyStepUp` is Stage A |
| SF-25 | Pretend wallet | demo only | own demo address | none | none | Off in production unless `DEMO_CONTENT=1`. Must never exist on the real server (T0-043) |
| SF-26 | Order after paying | 0 | `getMyOrder` (0), `retryPayment` (A) | none | `payment.requires_action`, `payment.succeeded`, `payment.failed`, `payment.expired`, `payment.unknown`, `order.approved`, `order.expired` | `getPaymentStatus` isn't used: the page reads the whole order every 2 seconds. `retryPayment` is Stage A |
| SF-27 | Account overview | 0 | `getMe` (0), `listMyOrders` (0) | own text: account/pages | none |  |
| SF-28 | Orders, order | 0 | `listMyOrders` (0), `getMyOrder` (0), `cancelMyOrder` (0), `getMyDelivery` (A), `createDeliveryReschedule` (A), `listMyInvoices` (A) | none | `order.cancelled`, `line.*`, `refund.*`, `invoice.issued`, `delivery.status_changed`, `delivery.failed` | Delivery, reschedule and invoices are Stage A; times to choose from come from no operation |
| SF-29 | Returns | A | `listMyOrders` (0), `getMyOrder` (0), `createReturn` (A), `getMyReturn` (A), `listMyReturns` (A, proposed) | own text: account/notes | `return.*`, `refund.*` | `listMyReturns` is proposed |
| SF-30 | Details | A | `getMe` (0), `updateMe` (A), `createPhoneChange` (A), `createOtpChallenge` (0), `createMyPicture` (A, proposed) | own text: account/notes | none | `createMyPicture` is proposed |
| SF-31 | Addresses | A | `listAddresses` (A), `createAddress` (A), `updateAddress` (A), `deleteAddress` (A) | none | none |  |
| SF-32 | Gift cards | B | `listMyGiftCards` (B), `redeemGiftCard` (B) | none | none |  |
| SF-33 | Messages | A | `getNotificationPreferences` (A), `setNotificationPreferences` (A) | none | `notification.sent` |  |
| SF-34 | Support | A | `createSupportCase` (A), `getMySupportCase` (A), `addSupportCaseMessage` (A), `listMySupportCases` (A, proposed), `getMyOrder` (0) | none | none |  |
| SF-35 | Privacy requests | A | `listMyPrivacyRequests` (A), `createPrivacyRequest` (A) | none | `privacy.request_completed` | Consent operations exist and aren't used: the cookie answer stays in the browser |
| SF-36 | Notifications | A | none | none | `notification.sent` | A list of notifications. The page is always empty |
| SF-37 | Owned items | C | `listMyOrders` (0) | none | none |  |
| SF-38 | Sizes | C | none | account/closet | `fit.summary_changed` | All of it. Kept in this browser |
| SF-39 | Brands followed, creators followed | C | none | account/follows | none | All of it. Kept in this browser |
| SF-40 | Recommendations switch | C | none | own text: account/notes | `consent.changed` | All of it. Kept in this browser |
| SF-41 | Favourites and boards | C | snapshot | account/boards, account/radar-boards | none | All of it. Kept in this browser |
| SF-42 | Assistant | none | none | none | none | No document asks for it, and nothing answers it |
| SF-43 | Gift card shop | B | `getPublicConfig` (A), `getCart` (0), `setGiftCardLine` (B) | gift-cards; own text: pages/gift-card | none |  |
| SF-44 | Help | A | `getPage` (A), `listPages` (A, proposed) | own text: help | `content.published` | `listPages` is proposed |
| SF-45 | Policies | A | `getPage` (A) | none | `content.published` |  |
| SF-46 | Brands A–Z | A | snapshot | pages, products, explore/title-pictures | `catalogue.changed` | A list of brands: the shop makes it from the products |
| SF-47 | Newsletter | A | `setNotificationPreferences` (A), `updateMe` (A) | none | none |  |
| SF-48 | Not found | 0 | snapshot | gone | none |  |
| SF-49 | Error page | 0 | own /api/error-report | none | none |  |
| SF-50 | Header, menus and search box | 0, A | `listCategories` (0), `getCart` (0), `setCartLine` (0), `removeGiftCardLine` (B), `getMe` (0), `getCampaignSlot` (A, proposed), `revokeCurrentSession` (0) | navigation/categories, navigation/mobile-menu, navigation/phone-categories; own text: site | `catalogue.changed` | Suggestions come from the shop's own `/api/search-suggestions` |
| SF-51 | Footer | 0 | `updateMe` (A), `setNotificationPreferences` (A) | own text: footer, company | `content.published` |  |
| SF-52 | Cookie notice | C | none | own text: site | none | `listPrivacyConsents` and `setPrivacyConsent` (Stage C) are where the answer belongs |

## Every operation the shop calls

54 operations. The files are in `apps/storefront/`.

| Operation | Route | Stage | Called in |
|---|---|---|---|
| `addSupportCaseMessage` | `POST /support-cases/{caseId}/messages` | A | `components/account/support.tsx` |
| `applyGiftCardPayment` | `PUT /carts/current/gift-card-payment` | B | `lib/client/bag.ts` |
| `applyPromoCode` | `PUT /carts/current/promo-code` | A | `lib/client/bag.ts` |
| `cancelMyOrder` | `POST /orders/{orderId}/cancellations` | 0 | `components/account/order-detail.tsx` |
| `createAddress` | `POST /me/addresses` | A | `components/account/address-dialog.tsx` |
| `createCheckoutSession` | `POST /checkout-sessions` | 0 | `lib/client/checkout.ts`, `lib/hooks/use-checkout.ts` |
| `createDeliveryReschedule` | `POST /delivery-reschedules` | A | `components/account/order-detail.tsx` |
| `createMyPicture` | `POST /me/pictures` | A, proposed | `components/account/picture.tsx` |
| `createOtpChallenge` | `POST /otp-challenges` | 0 | `components/auth/phone-code.tsx` |
| `createPhoneChange` | `POST /me/phone-changes` | A | `components/account/details.tsx` |
| `createPrivacyRequest` | `POST /me/privacy-requests` | A | `components/account/privacy.tsx` |
| `createReturn` | `POST /orders/{orderId}/returns` | A | `components/account/returns.tsx` |
| `createSession` | `POST /sessions` | 0 | `app/(auth)/login/_components/sign-in-form.tsx` |
| `createSupportCase` | `POST /support-cases` | A | `components/account/support.tsx` |
| `deleteAddress` | `DELETE /me/addresses/{addressId}` | A | `components/account/addresses.tsx` |
| `getCampaignSlot` | `GET /campaign-slots/{slotKey}` | A, proposed | `components/checkout/campaign-note.tsx`, `lib/data/content-pages.ts` |
| `getCart` | `GET /carts/current` | 0 | `lib/client/bag.ts` |
| `getCatalogueSnapshot` | `GET /catalogue-snapshots/current` | A, proposed | `lib/data/live.ts` |
| `getCreator` | `GET /creators/{handle}` | A | `lib/data/creators.ts`, `lib/data/new-looks.ts` |
| `getLook` | `GET /looks/{lookId}` | A | `lib/data/new-looks.ts` |
| `getMe` | `GET /me` | 0 | `components/account/details.tsx`, `lib/auth/session.ts` |
| `getMyDelivery` | `GET /orders/{orderId}/delivery` | A | `components/account/order-detail.tsx` |
| `getMyOrder` | `GET /orders/{orderId}` | 0 | `app/(checkout)/checkout/_components/checkout-done.tsx`, `components/account/order-detail.tsx`, `components/account/returns.tsx`, `components/account/support.tsx`, `lib/client/orders.ts`, `lib/hooks/use-checkout.ts` |
| `getMyReturn` | `GET /me/returns/{returnId}` | A | `components/account/returns.tsx` |
| `getMySupportCase` | `GET /support-cases/{caseId}` | A | `components/account/support.tsx` |
| `getNotificationPreferences` | `GET /me/notification-preferences` | A | `components/account/message-choices.tsx` |
| `getPage` | `GET /pages/{slug}` | A | `lib/data/content-pages.ts`, `lib/data/info-types.ts` |
| `getProduct` | `GET /products/{productId}` | 0 | `lib/data/live.ts` |
| `getPublicConfig` | `GET /config/public` | A | `components/info/gift-card-page.tsx` |
| `getVariantBySlug` | `GET /product-colours/by-slug/{slug}` | 0 | `lib/client/bag.ts`, `lib/data/live.ts`, `lib/data/products.ts` |
| `listAddresses` | `GET /me/addresses` | A | `app/(checkout)/checkout/_components/checkout-confirm.tsx`, `components/account/address-dialog.tsx`, `components/account/addresses.tsx`, `lib/hooks/use-checkout.ts` |
| `listCategories` | `GET /categories` | 0 | `lib/data/live.ts` |
| `listCreatorCloset` | `GET /creators/{handle}/closet` | A | `lib/data/new-looks.ts` |
| `listCreatorLooks` | `GET /creators/{handle}/looks` | A | `lib/data/new-looks.ts` |
| `listCreators` | `GET /creators` | A | `lib/data/new-looks.ts` |
| `listMyGiftCards` | `GET /me/gift-cards` | B | `components/account/gift-card-form.tsx`, `components/checkout/voucher.tsx` |
| `listMyInvoices` | `GET /orders/{orderId}/invoices` | A | `components/account/order-detail.tsx` |
| `listMyOrders` | `GET /orders` | 0 | `components/account/orders.tsx`, `components/account/returns.tsx` |
| `listMyPrivacyRequests` | `GET /me/privacy-requests` | A | `components/account/privacy.tsx` |
| `listMyReturns` | `GET /me/returns` | A, proposed | `components/account/returns.tsx` |
| `listMySupportCases` | `GET /me/support-cases` | A, proposed | `components/account/support.tsx` |
| `listPages` | `GET /pages` | A, proposed | `lib/data/content-pages.ts` |
| `placeOrder` | `POST /orders` | 0 | `app/(checkout)/checkout/_components/checkout-confirm.tsx` |
| `redeemGiftCard` | `POST /gift-card-redemptions` | B | `components/account/gift-card-form.tsx`, `lib/client/bag.ts` |
| `removeGiftCardLine` | `DELETE /carts/current/gift-card-lines/{lineId}` | B | `lib/client/bag.ts` |
| `removePromoCode` | `DELETE /carts/current/promo-code` | A | `lib/client/bag.ts` |
| `retryPayment` | `POST /payment-intents/{intentId}/actions` | A | `app/(checkout)/checkout/_components/checkout-done.tsx` |
| `revokeCurrentSession` | `DELETE /sessions/current` | 0 | `lib/client/session.ts` |
| `setCartLine` | `PUT /carts/current/lines/{offerId}` | 0 | `lib/client/bag.ts` |
| `setGiftCardLine` | `PUT /carts/current/gift-card-lines/{lineId}` | B | `lib/client/bag.ts` |
| `setNotificationPreferences` | `PUT /me/notification-preferences` | A | `components/account/message-choices.tsx`, `components/ui/newsletter-signup.tsx` |
| `updateAddress` | `PATCH /me/addresses/{addressId}` | A | `components/account/address-dialog.tsx` |
| `updateMe` | `PATCH /me` | A | `app/(auth)/login/_components/sign-in-form.tsx`, `components/account/details.tsx`, `components/account/picture.tsx`, `components/ui/newsletter-signup.tsx` |
| `verifyStepUp` | `POST /step-up-verifications` | A | `app/(checkout)/checkout/_components/checkout-confirm.tsx` |

## Shopper operations the shop does not call

Only those `packages/contracts` declares, which stop at Stage B. Stage C operations are in the API documents.

| Operation | Route | Stage |
|---|---|---|
| `getPaymentStatus` | `GET /orders/{orderId}/payment-status` | 0 |
| `getVariant` | `GET /product-colours/{variantId}` | 0 |
| `resolveOffers` | `POST /offers:resolve` | 0 |
| `resolveVariants` | `POST /variants:resolve` | 0 |
| `grantConsent` | `POST /me/consents` | A |
| `ingestAnalyticsEvents` | `POST /events` | A |
| `listMyConsents` | `GET /me/consents` | A |
| `listSearchSuggestions` | `GET /search-suggestions` | A |
| `recordAttributionTouch` | `POST /attribution-touches` | A |
| `searchVariants` | `GET /product-colours` | A |
| `unsubscribeByToken` | `POST /unsubscriptions` | A |
| `withdrawConsent` | `DELETE /me/consents/{consentId}` | A |
| `listMyCommissionStatements` | `GET /me/commission-statements` | B |

## Error codes with their own handling

Every other code shows the API's message.

| Code | Where | What happens |
|---|---|---|
| `CART_PRICE_CHANGED` | review and pay | The API's message is shown and the checkout is read again, so the new total shows |
| `CHECKOUT_REVIEW_REQUIRED` | review and pay | The same |
| `STOCK_INSUFFICIENT` | review and pay | The same |
| `RISK_STEP_UP_REQUIRED` | review and pay | Asks for a code by SMS, then places the order |
| `CHECKOUT_DELIVERY_UNAVAILABLE` | checkout | Drops the chosen delivery time and asks for the earliest |
| any 401 | checkout; account pages that read one thing (`useMine`) | Asks for sign-in and comes back |
| any 401 | the order list, the form for a new return, and every change in the account (`useList`, `useAction`) | Shows the API's message (GAP-075). Owned items stays blank (GAP-021) |
