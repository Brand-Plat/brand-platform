# Storefront UI inventory

> Snapshot of `apps/storefront` at commit `2339906` (27 December 2026), taken for T0-001. It is not updated when the shop changes. It records what the imported shop does, not what we agreed to build: a screen listed here is not a requirement. Requirements win where they differ. Problems are in [GAP_REGISTER.md](GAP_REGISTER.md).

## How to read it

- **Stage** is where our documents place the feature, not whether the code exists. Everything here exists. "None" means no document asks for it.
- **Requirements** give the module prefix where a whole module applies (`CNT-*` is every CNT requirement).
- **Demo** means the private demo content, which is not in this repository; without it the shop shows the empty stand-ins in `content/empty/`. **Own text** is `apps/storefront/content/`. **This browser** means `localStorage` or `sessionStorage`.
- Shapes are in [MOCK_DATA_SHAPES.md](MOCK_DATA_SHAPES.md); operations and events for each screen in [SCREEN_API_MATRIX.md](SCREEN_API_MATRIX.md).

## Routes

The 39 routes `pnpm --filter storefront build` lists. All are rendered on each request except `/icon.svg` and `/manifest.webmanifest`. `proxy.ts` also runs before `/`, `/women-home`, `/men-home` and `/kids-home`, and sets the visit, visitor and shop cookies.

| Route | File in `app/` | Screen |
|---|---|---|
| `/` | `(shop)/page.tsx` | SF-01 |
| `/_not-found` | `not-found.tsx` | SF-48 |
| `/[...path]` | `(shop)/[...path]/page.tsx` | Most of the shop: see the next section |
| `/api/card-sizes` | `api/card-sizes/route.ts` | A product's sizes for a card's bag button |
| `/api/error-report` | `api/error-report/route.ts` | Takes a report from the error page (SF-49) |
| `/api/product-cards` | `api/product-cards/route.ts` | Product cards for favourites kept in the browser |
| `/api/search-suggestions` | `api/search-suggestions/route.ts` | Search suggestions (SF-50) |
| `/api/stories` | `api/stories/route.ts` | A story's slides (SF-11) |
| `/boards/[id]` | `(shop)/boards/[id]/page.tsx` | SF-17 |
| `/boards/favorites` | `(shop)/boards/favorites/page.tsx` | SF-18 |
| `/cart` | `(shop)/cart/page.tsx` | SF-19 |
| `/checkout` | `(checkout)/checkout/page.tsx` | Goes on to SF-22 |
| `/checkout/address` | `(checkout)/checkout/address/page.tsx` | SF-22 |
| `/checkout/confirm` | `(checkout)/checkout/confirm/page.tsx` | SF-24 |
| `/checkout/done` | `(checkout)/checkout/done/page.tsx` | SF-26 |
| `/checkout/pay/[intentId]` | `(checkout)/checkout/pay/[intentId]/page.tsx` | SF-25 |
| `/checkout/payment` | `(checkout)/checkout/payment/page.tsx` | SF-23 |
| `/collections/[id]` | `(shop)/collections/[id]/page.tsx` | SF-09 |
| `/creator/[id]` | `(shop)/creator/[id]/page.tsx` | SF-14 |
| `/creator/[id]/items` | `(shop)/creator/[id]/items/page.tsx` | SF-15 |
| `/creator/[id]/video/[vid]` | `(shop)/creator/[id]/video/[vid]/page.tsx` | SF-13 |
| `/explore/[brand]` | `(shop)/explore/[brand]/page.tsx` | SF-08 |
| `/get-the-look-men` | `(shop)/get-the-look-men/page.tsx` | SF-12 |
| `/get-the-look-women` | `(shop)/get-the-look-women/page.tsx` | SF-12 |
| `/icon.svg` | `icon.svg` | The tab icon |
| `/images/[...path]` | `images/[...path]/route.ts` | A demo picture, or a placeholder |
| `/kids-home` | `(shop)/kids-home/page.tsx` | SF-03 |
| `/login` | `(auth)/login/page.tsx` | SF-20 |
| `/logout` | `(auth)/logout/page.tsx` | SF-21 |
| `/manifest.webmanifest` | `manifest.ts` | What an installed shop is called and looks like |
| `/media/[...path]` | `media/[...path]/route.ts` | Redirects to a demo media host, or a placeholder |
| `/men-home` | `(shop)/men-home/page.tsx` | SF-02 |
| `/myaccount` | `(account)/myaccount/page.tsx` | SF-27 |
| `/myaccount/returns` | `(account)/myaccount/returns/page.tsx` | SF-29 |
| `/outfits/[id]` | `(shop)/outfits/[id]/page.tsx` | SF-13 |
| `/p/[slug]` | `(shop)/p/[slug]/page.tsx` | SF-06 |
| `/reco-catalog/[...sku]` | `(shop)/reco-catalog/[...sku]/page.tsx` | SF-16 |
| `/releases/[id]` | `(shop)/releases/[id]/page.tsx` | SF-10 |
| `/women-home` | `(shop)/women-home/page.tsx` | SF-02 |

39 routes. The other files Next.js finds by name: `(account)/error.tsx`, `(account)/layout.tsx`, `(auth)/error.tsx`, `(checkout)/error.tsx`, `(shop)/[...path]/not-found.tsx`, `(shop)/boards/[id]/not-found.tsx`, `(shop)/boards/favorites/not-found.tsx`, `(shop)/collections/[id]/not-found.tsx`, `(shop)/creator/[id]/items/not-found.tsx`, `(shop)/creator/[id]/not-found.tsx`, `(shop)/error.tsx`, `(shop)/explore/[brand]/not-found.tsx`, `(shop)/layout.tsx`, `(shop)/outfits/[id]/not-found.tsx`, `(shop)/reco-catalog/[...sku]/not-found.tsx`, `(shop)/releases/[id]/not-found.tsx`, `global-error.tsx`, `layout.tsx`. There is no `loading.tsx`.

## Behind `/[...path]`

One route answers every other address. It tries these in order: a product (`/<slug>.html`), a page written in the API (help, policies), a landing page, a saved page (newsletter, gift card, brands and the signed-in account pages), a listing, then "not found". `/wishlist/` typed in the address bar is a "not found"; links inside the shop are rewritten to `/myprofile/`.

## Screens

| ID | Screen | Address | Stage | Requirements | Data |
|---|---|---|---|---|---|
| SF-01 | Welcome | `/` | A | CNT-* | API, demo |
| SF-02 | Home: women, men | `/women-home`, `/men-home` | A | CNT-*, CAT-* | API, demo |
| SF-03 | Home: kids | `/kids-home` | A, hidden | CAT-004 | API, demo |
| SF-04 | Listing and search results | any category, brand or `?q=` address | A | SRC-*, CAT-* | API, demo |
| SF-05 | Product | `/<slug>.html` | 0 | CAT-001..003, CAT-012..016 | API, demo, own text |
| SF-06 | Page from the content editor, with preview | `/p/[slug]` | A | CNT-* | API |
| SF-07 | Landing pages | many, one per file | A | CNT-* | API, demo |
| SF-08 | Brand page | `/explore/[brand]` | A | CNT-*, CAT-* | API, demo |
| SF-09 | Collection | `/collections/[id]` | A | CNT-* | API, demo |
| SF-10 | Story article | `/releases/[id]` | A | CNT-* | API, demo |
| SF-11 | Stories | /stories/ and the player over any page | A | CNT-*, MED-* | API, demo |
| SF-12 | "Steal the look": women, men | `/get-the-look-women`, `/get-the-look-men` | A | CRT-* | demo |
| SF-13 | Outfit or video | `/outfits/[id]`, `/creator/[id]/video/[vid]` | A | CRT-* | API, demo |
| SF-14 | Creator | `/creator/[id]` | A | CRT-* | API, demo |
| SF-15 | Creator's closet | `/creator/[id]/items` | A | CRT-* | API, demo |
| SF-16 | Recommended products | `/reco-catalog/[...sku]` | C | RCM-* | API, demo |
| SF-17 | Board | `/boards/[id]` | C | SAV-* | API, demo |
| SF-18 | Favourites board | `/boards/favorites` | C | SAV-* | API, demo, this browser |
| SF-19 | Bag | `/cart` | 0 | CHK-001..005 | API, demo |
| SF-20 | Sign-in and registration | `/login` | 0 | IDN-001..005 | API |
| SF-21 | Sign-out | `/logout` | 0 | IDN-* | API |
| SF-22 | Checkout: address | `/checkout`, `/checkout/address` | 0 | CHK-* | API, this browser |
| SF-23 | Checkout: payment method | `/checkout/payment` | 0 | PAY-* | API, this browser |
| SF-24 | Checkout: review and pay | `/checkout/confirm` | 0 | CHK-*, PAY-* | API, this browser |
| SF-25 | Pretend wallet | `/checkout/pay/[intentId]` | demo only | none | API |
| SF-26 | Order after paying | `/checkout/done` | 0 | ORD-*, PAY-* | API, this browser |
| SF-27 | Account overview | `/myaccount` | 0 | ORD-* | API, own text |
| SF-28 | Orders, order | `/myaccount/orders/` | 0 | ORD-*, DEL-* | API |
| SF-29 | Returns | `/returns/`, `/returns/your-returns/`, `/myaccount/returns` | A | RET-* | API, own text |
| SF-30 | Details | `/myaccount/details/` | A | IDN-* | API, own text |
| SF-31 | Addresses | `/myaccount/addresses/` | A | IDN-* | API |
| SF-32 | Gift cards | `/myaccount/giftvouchers/` | B | SVL-* | API |
| SF-33 | Messages | `/messages/` | A | NTF-* | API |
| SF-34 | Support | `/myaccount/support/` | A | SUP-* | API |
| SF-35 | Privacy requests | `/myaccount/privacy/` | A | IDN-* | API |
| SF-36 | Notifications | `/your-notifications/` | A | NTF-* | none |
| SF-37 | Owned items | `/wardrobe/lists/owned/` | C | SAV-* | API, this browser |
| SF-38 | Sizes | `/your-sizes/` | C | FIT-* | demo, this browser |
| SF-39 | Brands followed, creators followed | `/myaccount/preferences/`, `/myaccount/creators/` | C | SOC-* | demo, this browser |
| SF-40 | Recommendations switch | `/myaccount/recommendation-preferences/` | C | RCM-* | own text, this browser |
| SF-41 | Favourites and boards | `/myprofile/` | C | SAV-* | API, demo, this browser |
| SF-42 | Assistant | `/assistant/` | none | none | none |
| SF-43 | Gift card shop | `/giftvouchers/classic.html/` | B | SVL-* | API, demo, own text |
| SF-44 | Help | /faq/ and below | A | CNT-* | API, own text |
| SF-45 | Policies | four fixed addresses | A | CNT-* | API |
| SF-46 | Brands A–Z | /brands/ and below | A | CAT-* | API, demo |
| SF-47 | Newsletter | `/brand-newsletter/` | A | NTF-* | API |
| SF-48 | Not found | any other address | 0 | none | API, demo |
| SF-49 | Error page | over any page | 0 | none | API |
| SF-50 | Header, menus and search box | over most pages | 0, A | SRC-* | API, demo, own text |
| SF-51 | Footer | over most pages | 0 | CNT-* | API, own text |
| SF-52 | Cookie notice | over any page | C | IDN-011 | own text, this browser |

## Components

299 files: every file in `components/` and in the `_components/` folders of `app/`, without its extension. Tests, test helpers and sample data are left out. "Reads" follows the functions each one uses in `lib/`, not the components inside it. Demo products are kept current by the snapshot (see the matrix). "The bag" stands for the bag operations in `lib/client/bag.ts`; links that are only rewritten and checks of who is signed in are left out; "what it is given" means it has no data source of its own.

### `components/account/`

| Component | What it does | Stage | Reads |
|---|---|---|---|
| `account-frame` | An account page's frame: heading, side menu, content | 0 | what it is given |
| `account-nav` | The account's side menu | 0 | own text: account/pages |
| `account-page` | The account overview, in the shop's frame | 0 | API: `getMe` |
| `add-brands` | The button that opens every brand's name with a Follow button beside it | C | this browser |
| `address-dialog` | Adds an address, or changes one (address) | A | API: `createAddress`, `updateAddress` |
| `addresses` | The account's addresses, and a card to add one | A | API: `deleteAddress`, `listAddresses` |
| `ask` | A dialog that asks one question, with its choices and button | 0 | what it is given |
| `assistant` | A chat screen for a "fashion assistant". Nothing answers it | none | what it is given |
| `boards` | The customer's boards: a fixed one, then those made in this browser | C | this browser |
| `create-board` | The form that names a new board | C | this browser |
| `details` | Name, email and mobile number | A | API: `createPhoneChange`, `getMe`, `updateMe` |
| `favourites` | The wish list's top: the products hearted in this browser, newest first, or how to start | C | own route: `/api/product-cards`; this browser |
| `following` | Brands or creators followed in this browser, then suggestions | C | this browser |
| `from-closet` | A dialog to add an item the customer owns, for size advice; kept in this browser | C | this browser |
| `gift-card-form` | Adds a gift card by its code, and lists the account's gift cards with what is left on each | B | API: `listMyGiftCards`, `redeemGiftCard` |
| `message-choices` | What to hear about, and how | A | API: `getNotificationPreferences`, `setNotificationPreferences` |
| `order-detail` | One order: status, delivery, items, invoices, cancel, choose another time | 0 | API: `cancelMyOrder`, `createDeliveryReschedule`, `getMyDelivery`, `getMyOrder`, `listMyInvoices` |
| `orders` | The orders list, the overview's welcome panel and the owned items | 0 | API: `listMyOrders` |
| `pages` | Chooses the account page for an address | 0 | demo: account/closet, account/follows, products |
| `picture` | The customer's own picture, and changing it | A | API: `createMyPicture`, `updateMe` |
| `pieces` | Small shared parts: pill link, rows, empty state, error with "Try again" | 0 | what it is given |
| `privacy` | Request or delete data: one or the other | A | API: `createPrivacyRequest`, `listMyPrivacyRequests` |
| `radar-boards` | A row of other people's boards | C | demo: account/radar-boards |
| `returns` | The returns list, one return, and the form for a new return | A | API: `createReturn`, `getMyOrder`, `getMyReturn`, `listMyOrders`, `listMyReturns` |
| `saved-board` | The fixed board every account starts with | C | demo: account/boards |
| `small` | The notifications page (always empty) and the recommendations switch | A, C | this browser |
| `support` | The customer's questions, one conversation, and the form for a new question | A | API: `addSupportCaseMessage`, `createSupportCase`, `getMyOrder`, `getMySupportCase`, `listMySupportCases` |

### Inside `app/`

| Component | What it does | Stage | Reads |
|---|---|---|---|
| `(auth)/login/_components/sign-in-form` | Sign-in or registration by phone code, then the name of a new customer | 0 | API: `createSession`, `updateMe` |
| `(auth)/logout/_components/sign-out-button` | Ends the session, or says it could not | 0 | API: `revokeCurrentSession` |
| `(checkout)/checkout/_components/checkout-address` | Choosing or adding the delivery address | 0 | API: `createCheckoutSession`, `getMyOrder`, `listAddresses`, the bag; this browser |
| `(checkout)/checkout/_components/checkout-confirm` | The order review: address, delivery time, items, wallet, Pay | 0 | API: `createCheckoutSession`, `getMyOrder`, `listAddresses`, `placeOrder`, the bag, `verifyStepUp`; this browser |
| `(checkout)/checkout/_components/checkout-done` | The order after paying: waiting, paid, refused, unknown or over | 0 | API: `getMyOrder`, `retryPayment`; this browser |
| `(checkout)/checkout/_components/checkout-pay` | A pretend wallet page. Demo only | demo only | own route: `/api/demo` |
| `(checkout)/checkout/_components/checkout-payment` | Choosing a wallet, and gift cards | 0 | API: `createCheckoutSession`, `getMyOrder`, `listAddresses`, the bag; this browser |
| `(checkout)/checkout/_components/wallets` | The list of wallets; one that can't hold the amount says so | 0 | what it is given |
| `(shop)/boards/board-route` | A board in the shop's frame | C | API: `getVariantBySlug`; demo: designer-pages, products |
| `(shop)/cart/_components/bag` | The bag: lines, quantities, sums, codes, and the empty bag | 0 | API: the bag; this browser |

### `components/auth/`

| Component | What it does | Stage | Reads |
|---|---|---|---|
| `auth-frame` | The sign-in page's frame: photo, logo, legal links | 0 | what it is given |
| `code-field` | Six boxes drawn under one clear input, so typing, pasting and the phone's own code suggestion all work | 0 | what it is given |
| `field` | A labelled outline to type in | 0 | what it is given |
| `go-button` | A sign-in form's main button | 0 | what it is given |
| `phone-code` | The two sign-in steps: phone number, then SMS code, with resend | 0 | API: `createOtpChallenge` |

### `components/board/`

| Component | What it does | Stage | Reads |
|---|---|---|---|
| `board-actions` | A board item's action buttons: view, bag, more | C | what it is given |
| `board-filters-phone` | The board's filters on a phone, as a sheet | C | what it is given |
| `board-filters` | The board's filters on wide screens, as pop-ups | C | what it is given |
| `board-follow-tip` | A tip that suggests following the board | C | this browser |
| `board-items` | The board as a gallery of product cards | C | what it is given |
| `board-menu` | The menu of a board or of one of its items: favourite, share, report, similar | C | what it is given |
| `board-page` | A board: heading, owner, filters, and its items as a list or a gallery | C | what it is given |
| `board-size-dialog` | Asks for a size before a board's item goes in the bag | C | what it is given |
| `board-view-switch` | Switches a board between list and gallery | C | what it is given |
| `favourites-board-sync` | Keeps the favourites board's address in step with this browser's favourites | C | this browser |
| `menu-row` | One row of a board menu | C | what it is given |
| `opener` | Marks which of the board's buttons has something open | C | what it is given |
| `use-item-to-bag` | The bag button of a board's items | C | API: the bag; own route: `/api/card-sizes`; this browser |
| `use-last-question` | Keeps only the last of several size questions | C | what it is given |

### `components/checkout/`

| Component | What it does | Stage | Reads |
|---|---|---|---|
| `campaign-note` | One line above the total, while the team has a campaign scheduled for it | A | API: `getCampaignSlot` |
| `checkout-bar` | The total and the way on, held at the bottom of a phone's screen | 0 | what it is given |
| `checkout-frame` | The checkout's frame and step count | 0 | what it is given |
| `checkout-steps` | The checkout's steps, each a way back | 0 | what it is given |
| `delivery-blocks` | The way to free delivery as a row of blocks, filled as far as the bag has come (0 to 1) | 0 | what it is given |
| `order-item` | One item of an order: its picture, name, colour, size and quantity | 0 | what it is given |
| `order-ticket` | The thank-you ticket: name, order number, place and time | 0 | what it is given |
| `payment-logos` | The three wallets' names, and each as a small card | 0 | what it is given |
| `picture-wall` | A wall of product pictures beside the empty bag | 0 | what it is given |
| `price` | What one of a bag's items costs, with the price it was before a sale; "each" when there are several | 0 | what it is given |
| `refused` | Why the checkout can't go on, and what to do about it | 0 | what it is given |
| `step-aside` | A step's sums and the button to the next step | 0 | what it is given |
| `totals` | The sums of a bag or an order | 0 | what it is given |
| `voucher` | Promo code and gift card fields, and what is applied | A, B | API: `listMyGiftCards`, the bag |

### `components/closet/`

| Component | What it does | Stage | Reads |
|---|---|---|---|
| `closet-filter-bar` | Applies a closet's filters to the page's address | A | what it is given |
| `closet-filter-row` | A closet's filter buttons | A | what it is given |
| `closet-page` | Everything in a creator's closet, in pages | A | what it is given |
| `types` | Data shape of a closet | A | nothing |

### `components/collection/`

| Component | What it does | Stage | Reads |
|---|---|---|---|
| `collection-page` | A collection: banner, filters, product grid | A | what it is given |
| `hover-card` | A product card that shows its next picture and sizes under the mouse | A | what it is given |

### `components/creator/`

| Component | What it does | Stage | Reads |
|---|---|---|---|
| `closet-filter` | Filters the closet on a creator's page | A | what it is given |
| `creator-closet` | A few pieces from a creator's closet | A | what it is given |
| `creator-header` | Who a creator is, under their page's top: their picture over its lower edge, then name, numbers and their own words | A | what it is given |
| `creator-page` | A creator: photo, words, posts, closet, suggestions | A | what it is given |
| `creator-posts` | A creator's outfits and videos in a grid | A | what it is given |
| `creator-stats` | Under a creator's name: how much they've posted, how many follow them and how often their looks were saved | A | what it is given |
| `creator-video` | One of a creator's videos, playing in the grid | A | what it is given |
| `suggested-creators` | Other creators | A | what it is given |
| `types` | Data shape of a creator | A | nothing |

### `components/explore/`

| Component | What it does | Stage | Reads |
|---|---|---|---|
| `brand-row` | One row of a brand page: banner and products | A | what it is given |
| `explore-page` | A brand's editorial page: banner, rows, links | A | what it is given |

### `components/get-the-look/`

| Component | What it does | Stage | Reads |
|---|---|---|---|
| `get-the-look-page` | The "Steal the look" page in the shop's frame | A | what it is given |
| `get-the-look` | Outfits by style, with one creator highlighted | A | what it is given |
| `outfit-card` | One outfit's card, with a heart and a Follow button | A | what it is given |
| `outfit-grid` | The outfits in a grid | A | what it is given |
| `spotlight` | One creator and their most saved outfits | A | what it is given |
| `style-filter` | Choosing a style | A | what it is given |
| `types` | Data shape of the "Steal the look" pages | A | nothing |

### `components/home/`

| Component | What it does | Stage | Reads |
|---|---|---|---|
| `app-card` | A card for the phone app, with a QR code | B | own text: company |
| `bite-link` | The link cut into a photo's corner | A | what it is given |
| `board-folder-card` | A board drawn as a folder, with a count | C | what it is given |
| `boards-brand-track` | A row of boards, each a numbered folder | C | what it is given |
| `brand-banner` | A campaign picture with its title and link | A | what it is given |
| `campaign-banner` | The banner under a home page's first photo, while the team has a campaign scheduled for it | A | API: `getCampaignSlot` |
| `category-carousel` | A row of category cards | A | what it is given |
| `category-index` | A list of categories that changes the picture beside it | A | what it is given |
| `club-hero` | A home page's first photo, with the header in it | A | what it is given |
| `collection-carousel` | A row of collections, as trends, folders or photo cards | A | what it is given |
| `communication-slot` | Shows one of several messages in turn, counted in this browser | A | this browser |
| `communication` | A message panel with a picture and a link | A | what it is given |
| `creator-photo` | A creator's photo, cropped to the face | A | what it is given |
| `creator-row` | A row of creators | A | API: `getCreator`; demo: creators |
| `creator-spotlight` | One creator in front of their closet | A | API: `getCreator`; demo: closets, creators |
| `cutout-banner` | A campaign banner with a cut-out photo | A | what it is given |
| `drifting-closet` | Slowly moving columns of closet pictures, with a pause button | A | what it is given |
| `get-the-look-carousel` | The outfits the Steal the look page opens with, each with its creator | A | demo: get-the-look/men, get-the-look/women |
| `home-page` | A home page: its feed of tiles for one shop | A | API: `getMe`; demo: home/kids, home/men, home/women, products, releases |
| `home-tiles` | Chooses the component for each feed tile | A | what it is given |
| `kids-interests-sign-in` | Keeps the kids interests chosen, and asks for sign-in to save them | A | this browser |
| `kids-interests` | A picker of children's interests | A | demo: home/kids-interests |
| `outfit-inspiration` | Outfit styles to look through, one card each | A | what it is given |
| `product-carousel` | A row of products picked for the visitor, under its heading | A | what it is given |
| `rotate` | The feed's order for one visit | A | what it is given |
| `showstopper` | A brand or campaign banner with its products and a Follow button | A | what it is given |
| `statement-entry-point` | A large picture that leads to one page | A | what it is given |
| `story-carousel` | A row of stories | A | demo: stories/sponsors |
| `tile-frame` | The frame of one feed section or landing block | A | what it is given |
| `trend-cards` | Collections as cards that open under the mouse | A | what it is given |
| `types` | Data shape of the home feed, products and collections | A | nothing |
| `welcome-slider` | The welcome page's pictures, one after the other | A | what it is given |
| `welcome` | The welcome page: slide show, and which shop to start in | A | what it is given |

### `components/icons/`

| Component | What it does | Stage | Reads |
|---|---|---|---|
| `arrow-right-icon` | A button's or link's arrow, pointing up to the right | 0 | what it is given |
| `bag-icon` | The shopping bag, filled in once it holds something | 0 | what it is given |
| `brand-logo` | The placeholder wordmark | 0 | what it is given |
| `chevron-down-icon` | A drop-down's chevron: down while closed, up while open | 0 | what it is given |
| `chevron-left-icon` | A chevron pointing left | 0 | what it is given |
| `chevron-right-icon` | A chevron pointing right | 0 | what it is given |
| `close-icon` | The close icon | 0 | what it is given |
| `filter-icon` | The filter icon | 0 | what it is given |
| `heart-icon` | A heart button's two hearts, one over the other: the outline, and the full one while saved or pointed at (.heart-icon, pieces.css) | 0 | what it is given |
| `icon` | Any icon by its name | 0 | what it is given |
| `info-icon` | The info icon | 0 | what it is given |
| `menu-icon` | The menu icon | 0 | what it is given |
| `search-icon` | The magnifier | 0 | what it is given |
| `shapes` | The lines of every icon | 0 | what it is given |
| `tick-icon` | A button's tick: under the pointer it flies off to the upper right and the next one flies in, like the arrows (.fly, design-system.css) | 0 | what it is given |

### `components/info/`

| Component | What it does | Stage | Reads |
|---|---|---|---|
| `blocks` | A written page's blocks: headings, text, lists, tables | A | API: `getLook`; demo: products |
| `brand-index` | Every brand by its first letter, with a search | A | this browser |
| `brands-page` | The Brands A–Z page | A | demo: explore/title-pictures |
| `content-page` | A help article or policy as plain text | A | what it is given |
| `contents-list` | A policy's list of chapters | A | what it is given |
| `gift-card-page` | A digital gift card: choose its design, the amount, who it's for and what it says | B | API: `getPublicConfig`, the bag; demo: gift-cards |
| `help-pages` | Help: its home, a topic's list and an article | A | own text: help |
| `info-page` | Chooses the page for help, policies, gift card, brands or newsletter | A | what it is given |
| `newsletter-page` | The newsletter's own page | A | what it is given |
| `rich-text` | A written paragraph with its links | A | what it is given |
| `sign-in-pill` | Help's Sign in: comes back to the page it was on | A | what it is given |
| `text-page` | A policy with its contents list and links to the others | A | what it is given |

### `components/landing/`

| Component | What it does | Stage | Reads |
|---|---|---|---|
| `brand-links` | Links to designers | A | what it is given |
| `collection-gallery` | Collections in a gallery | A | what it is given |
| `fact-cards` | Pictures with a name and a sentence about each ("Spotlight on": recycled material, organic material…) | A | what it is given |
| `hero-block` | A landing page's opening picture or pictures | A | what it is given |
| `hero-slider` | Several opening pictures with arrows | A | what it is given |
| `highlight` | A picture or video beside its words and products | A | what it is given |
| `immersive-story` | A full-width picture or video with a title | A | what it is given |
| `landing-blocks` | Chooses the component for each landing block | A | what it is given |
| `landing-page` | A landing page (New in, Seasonal edit, Boards, Gift ideas…): its heading, its blocks, then the lists of links | A | what it is given |
| `link-chips` | A row of links | A | what it is given |
| `load-more-stories` | The button that loads more stories | A | what it is given |
| `opening-banner` | A campaign banner with its products | A | what it is given |
| `panel-cards` | Collections as tall panels | A | what it is given |
| `pictures` | Picks a page's own pictures for beside its title | A | what it is given |
| `product-grid` | Products in a grid | A | what it is given |
| `season-carousel` | A season's collections in a row | A | what it is given |
| `story-grid` | Every story, in pages | A | demo: products, releases, stories, stories/index |
| `story-mosaic` | A few stories in a mosaic | A | what it is given |
| `subscribe-button` | The stories newsletter's "Subscribe me": a signed-out visitor signs in first | A | what it is given |
| `subscribe-panel` | The stories newsletter: a title in two tones (split after its comma), a line and "Subscribe me", which signs in first | A | what it is given |
| `text-block` | A title, a paragraph and a link | A | what it is given |
| `types` | Data shape of landing pages | A | nothing |

### `components/layout/`

| Component | What it does | Stage | Reads |
|---|---|---|---|
| `app-install-banner` | Phones only, above the header: the way to our app | B | what it is given |
| `error-frame` | The shop's frame around the error page | 0 | what it is given |
| `error-page` | The error page, with refresh and "Send error report" | 0 | own route: `/api/error-report` |
| `footer/cookie-settings` | Opens the cookie preferences again (components/site/cookie-banner.tsx) | 0 | what it is given |
| `footer/footer-section` | One titled list of the footer | 0 | what it is given |
| `footer/footer` | The footer: newsletter, contact, links, legal line | 0 | own text: company, footer |
| `gone-out-of-style` | What a missing page shows | 0 | what it is given |
| `header/account-menu` | The account icon and its menu: signing in or registering first and, once signed in (`visitor`), a hello, a few more links and the way out | 0 | API: `revokeCurrentSession` |
| `header/category-navigation` | The shop's categories in a row, each with a menu that slides down over the whole header while a mouse is on it (hero-nav.css) | 0 | what it is given |
| `header/favourites-menu` | The header's heart: the way to the favourites, with the newest of them in a panel under it and, once signed in, how many there are | C | own route: `/api/product-cards`; this browser |
| `header/header-bar` | The header: logo, shops, search, account, favourites, bag, categories | 0 | API: `getMe`; demo: navigation/categories, navigation/mobile-menu |
| `header/header-pop` | One of the header's icons: a link to its page, with a panel that opens under it while a mouse is over either | 0 | what it is given |
| `header/header` | The header of every page but the homes: the strip, then the home hero's header on a slim bar of the same sky | 0 | what it is given |
| `header/hero-search` | The header's search: a glass pill that lists suggested searches while you type (app/api/search-suggestions) | A | own route: `/api/search-suggestions` |
| `header/icon-count` | How many things are behind one of the header's icons, on its corner | 0 | what it is given |
| `header/menu-types` | Data shape of the menus | 0 | nothing |
| `header/mini-cart` | The header's bag: the way to the bag page, with what is in the bag in a panel under it | 0 | API: the bag; this browser |
| `header/mobile-navigation` | The phone's menu: a sheet from the left with a tab for each shop over its categories, and a category's links one level down | 0 | what it is given |
| `header/notifications-menu` | The bell and its panel (always empty) | A | what it is given |
| `header/pop-empty` | A header panel with nothing to list yet: its icon in a white circle, two large lines, what goes here, and the way on | 0 | what it is given |
| `logo-notch` | The logo in its notch: a white dip in the top edge of the blue bar or photo it lies on, in the middle (.club-hero__notch, hero.css) | 0 | what it is given |
| `more-links` | Lists of links under a page | A | what it is given |
| `page-unavailable` | What a missing creator or outfit shows | A | what it is given |
| `phone-category-row` | Phones: the shop's areas (Fashion, Sports, Designer…) in a row under the header | A | what it is given |
| `phone-only` | The app banner and the areas row, sent to phones only | A, B | demo: navigation/phone-categories |
| `shop-not-found` | "This page has gone out of style", in the women's shop | 0 | what it is given |
| `shop-shell` | The frame of the shop's inner pages: skip links, header, the page, footer and what floats over them | 0 | what it is given |
| `sorry-icons` | The line of icons over a page that says sorry: a page that isn't there, or that couldn't be shown | 0 | what it is given |
| `top-strip` | The strip above the header: delivery and returns promises, campaign | A | API: `getCampaignSlot` |

### `components/listing/`

| Component | What it does | Stage | Reads |
|---|---|---|---|
| `card-of` | A listing's product as the feed's product cards (and their bag button) take it | A | what it is given |
| `category-link` | A link to a category, opened without a reload | A | what it is given |
| `filter-button` | The parts of a filter's button | A | what it is given |
| `item-count` | How many items a listing has, and "Clear all filters" | A | what it is given |
| `link-row` | A sideways row of links with arrows | A | what it is given |
| `listing-body` | A listing's layout: categories, filters, grid | A | what it is given |
| `listing-page` | A listing: heading, filters, products, pages, text | A | what it is given |
| `listing-route` | A product listing as a whole page: in the shop's frame, with its lists of links after it | A | what it is given |
| `listing-sidebar` | The categories around a listing, one list inside the other; the ones with nothing in them are grey | A | what it is given |
| `listing-top` | A listing's breadcrumbs, title and category chips | A | what it is given |
| `no-results` | In place of a listing's grid when nothing matches its filters: the way back to all of it, and products from there | A | what it is given |
| `product-tile` | A product in a listing's grid: a card whose picture is a strip to swipe through | A | what it is given |
| `size-tip` | A tip under a listing's Size filter: tell us what fits you, and we'll suggest sizes | A | this browser |

### `components/look/`

| Component | What it does | Stage | Reads |
|---|---|---|---|
| `look-back-button` | The way back from an outfit | A | what it is given |
| `look-gallery` | An outfit's pictures and video, with a full-screen viewer | A | what it is given |
| `look-page` | An outfit or video: pictures and the products in it | A | what it is given |
| `look-product-card` | One product of an outfit | A | what it is given |
| `look-route` | An outfit in the shop's frame | A | demo: looks/more-links |
| `types` | Data shape of outfits and videos | A | nothing |

### `components/product/`

| Component | What it does | Stage | Reads |
|---|---|---|---|
| `colour-carousel` | A product's colours, its own first | 0 | what it is given |
| `colour-preview` | Shares the colour under the mouse with the gallery | 0 | what it is given |
| `dialogs/delivery` | What delivery costs, as fixed text | 0 | what it is given |
| `dialogs/manufacturing` | Who made it, and what to do when something is wrong with it | A | what it is given |
| `dialogs/ratings-info` | Where ratings and reviews come from, and how they are checked | C | what it is given |
| `dialogs/report` | Something wrong with a product, board or review: how to tell us | A | what it is given |
| `dialogs/reviews` | All reviews | C | what it is given |
| `dialogs/seller` | Who sells and sends everything in the shop | 0 | own text: company |
| `dialogs/size-guide` | The size guide: which product it is for, then its tables | A | what it is given |
| `dialogs/size-recommendation` | A size finder: brand and size owned, then a suggested size | C | API: the bag |
| `dialogs/types` | What the product dialogs are told | 0 | nothing |
| `matching-items` | "Matching items": the products that go with this one | C | what it is given |
| `notice` | A note in a box of its own, with an icon before it and, for some, something to do after it | 0 | what it is given |
| `product-accordion` | One of the page's detail sections ("Material & care", "Details"): its heading opens and closes it | 0 | what it is given |
| `product-buy-box` | Choosing a size and "Add to bag", or a reminder when sold out | 0 | API: the bag; this browser |
| `product-dialogs` | The product page's dialogs | 0 | what it is given |
| `product-facts` | A detail section's groups: lines of text, tags under their heading, and "Label: value" rows | 0 | what it is given |
| `product-gallery` | A product's pictures | 0 | what it is given |
| `product-glance` | "At a glance": what sets the product apart, one row each | 0 | what it is given |
| `product-page` | A product: its pictures and the panel to buy it from, then outfits with it and rows of other products | 0 | what it is given |
| `product-panel` | Name, price, colours, sizes, delivery and details | 0 | what it is given |
| `standard-gem-link` | Opens the page's product standard section and brings it into view | 0 | what it is given |
| `types` | Data shape of a product page | 0 | nothing |

### `components/reco/`

| Component | What it does | Stage | Reads |
|---|---|---|---|
| `similar-items-page` | Products under one heading: what's similar to a board's item ("/reco-catalog/<SKU>/"), or all of a home page's carousel under its own title ("/reco-catalog/self/…") | C | what it is given |

### `components/releases/`

| Component | What it does | Stage | Reads |
|---|---|---|---|
| `release-media` | One picture or video of a story article | A | what it is given |
| `release-page` | A story article with its products | A | what it is given |

### `components/scenes/`

| Component | What it does | Stage | Reads |
|---|---|---|---|
| `confetti/confetti` | One pop of confetti over the box it is in, when it appears | 0 | what it is given |
| `ticket/ticket` | The thank-you ticket, drawn to scale | 0 | what it is given |

### `components/session/`

| Component | What it does | Stage | Reads |
|---|---|---|---|
| `signed-in` | Shows its content only to signed-in customers | 0 | API: `getMe` |

### `components/site/`

| Component | What it does | Stage | Reads |
|---|---|---|---|
| `cookie-banner` | The cookie notice and its preferences | C | this browser |
| `favourite-sign-in` | Listens to every heart; asks for sign-in, then saves in this browser | C | this browser |
| `select-board` | Chooses a board for a favourite | C | this browser |
| `select-menu` | Turns a native select into a styled list | 0 | what it is given |
| `select-menus` | Starts the styled select lists on every page | 0 | what it is given |
| `site-copy` | The words used all over the shop | 0 | what it is given |
| `site-preloader` | The opening animation | 0 | what it is given |
| `story-opener` | Opens the story player from any story card | A | what it is given |

### `components/stories/`

| Component | What it does | Stage | Reads |
|---|---|---|---|
| `story-player` | The full-screen story player | A | own route: `/api/stories` |
| `story-slide-view` | One slide of a story | A | what it is given |

### `components/ui/`

| Component | What it does | Stage | Reads |
|---|---|---|---|
| `back-to-top` | Goes to the top of the page | 0 | what it is given |
| `banner-video` | A banner's silent video with a play button | A | what it is given |
| `bubble-tail` | The pointer of a small pop-up, like a speech bubble's: it flares out of the pop-up's edge and rounds off at the button it belongs to (.bubble-tail, styles/design-system.css) | 0 | what it is given |
| `card-bag` | A card's bag button: looks up sizes and asks for one | 0 | API: the bag; own route: `/api/card-sizes`; this browser |
| `card-heart` | A card's favourite heart | C | what it is given |
| `carousel-heading` | A row's heading, link and information button | 0 | what it is given |
| `carousel` | Puts previous and next buttons over the row of cards (a <ul>) inside it, half way down the cards' pictures | 0 | what it is given |
| `collection-card` | A collection as a photo card | A | what it is given |
| `fashion-assistant` | The round button that leads to the assistant | none | this browser |
| `flags` | The small labels on a product's picture: "-20%", "New", "Designer" | 0 | what it is given |
| `follow-button` | A Follow button with a plus or a tick | C | this browser |
| `follow-pill` | The Follow button as a pill: black, with a plus (a tick once followed) in a white circle | C | what it is given |
| `landing-video` | A story's large video, with the browser's own controls | A | what it is given |
| `listing-filters` | A listing's row of filters | A | what it is given |
| `listing-filters/body` | What's in a filter, for its pop-up and its phone sheet: a list to tick, the price range with its switches, or (null) the order | A | what it is given |
| `listing-filters/phone-sheets` | The filters as sheets on phones | A | what it is given |
| `listing-filters/popover` | One filter in a pop-up, on wide screens | A | what it is given |
| `listing-filters/rows` | Rows to tick, colours and the price range | A | what it is given |
| `listing-filters/state` | Changes to a filter selection | A | what it is given |
| `newsletter-signup` | Signs up for news by email | A | API: `setNotificationPreferences`, `updateMe` |
| `page-hero` | A page's opening: title, words, picture | 0 | what it is given |
| `pill-text` | A pill button's words, which roll under the mouse | 0 | what it is given |
| `price` | A price as its parts: "From", what it costs now, and what it cost before | 0 | what it is given |
| `product-card` | A product card: picture, heart, bag, brand, name, price | 0 | what it is given |
| `recommendations-info` | The "How recommendations work" dialog | C | what it is given |
| `round-button` | A 40px round button with only an icon in it; `label` says what it does | 0 | what it is given |
| `scroll-carousel` | A row of cards that scrolls sideways | 0 | what it is given |
| `side-drawer` | A panel from the right over the dimmed page; on phones a sheet from the bottom (.drawer, pieces.css) | 0 | what it is given |
| `site-dialog` | A dialog over the dimmed page (.dialog, pieces.css) | 0 | what it is given |
| `skip-links` | For keyboards: the first thing Tab reaches, and seen only while it has focus (.skip-links, pieces.css) | 0 | what it is given |
| `skip-over` | Lets keyboard users jump past a long row, from either side of it | 0 | what it is given |
| `soft-link` | A link that opens without a reload | 0 | what it is given |
| `sponsored-info` | The "Sponsored" label and its dialog | A | what it is given |
| `title-card` | A page's title beside a few pictures | 0 | what it is given |
| `visibility-info-dialog` | Why something is shown ("How recommendations work", "Sponsored content"), with a way to the preferences | C | what it is given |
| `was` | The hidden word "was" before an old price | 0 | what it is given |
