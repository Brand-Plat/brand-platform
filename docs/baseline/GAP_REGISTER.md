# Storefront gap register

Every problem the T0-001 audit found in `apps/storefront`, first taken at commit `2339906` (27 December 2026). This file stays live: a task that fixes a gap changes its status here, and a new gap in the storefront gets the next free number. An id is never used again.

## How to read it

- **Severity.** *High*: it would mislead a customer about money, an order or stock, expose someone's data, or stop somebody from using a Stage 0 screen. *Medium*: a Stage 0 or A screen fails without saying so, breaks a requirement, or is hard to use for some people. *Low*: everything else.
- **How confirmed.** *Chrome*: seen in the running shop, at desktop and phone size unless it says one of them, with the demo content and the demo API. *Code*: read in the source and not reproduced.
- **Fix in.** The task that owns it. "No task" means none does yet; see [Gaps without a task](#gaps-without-a-task).
- **Status.** *Open*, *Fixed* (with the pull request) or *Accepted* (with the decision).
- Screens (SF ids) are in [UI_INVENTORY.md](UI_INVENTORY.md). Paths are in `apps/storefront/`.

None of these reach customers today: the shop is not deployed and has no real API behind it.

## Orders, payment and bag

| ID | Gap | Where | Severity | How confirmed | Fix in | Status |
|---|---|---|---|---|---|---|
| GAP-001 | A payment that waits for the customer (`REQUIRES_ACTION`) shows "Your payment didn't go through" and offers to pay again, which can lead to paying twice | SF-26, `viewOf` in `checkout-done.tsx` | High | Chrome | T0-049 | Open |
| GAP-002 | A payment that is `EXPIRED` or `CANCELLED` shows "Checking your payment" for ever, and the page asks the API every 2 seconds without end | SF-26 | High | Chrome | T0-049 | Open |
| GAP-003 | Pay pressed again after a lost reply sends a new `Idempotency-Key`, so the key can't stop a second order | SF-24 | High | Chrome | T0-049 | Open |
| GAP-004 | A payment method the shop doesn't know is treated as Telebirr; Chapa is not known | SF-23, SF-24, SF-26 | High | Code | T0-049 | Open |
| GAP-005 | A lost connection or a server error on the order page shows "Order not found" | SF-26 | High | Chrome | T0-049 | Open |
| GAP-006 | When stock and price can't be read, a product page shows the saved ones with no sign of it, and the size can be chosen | SF-05, `getProduct` in `lib/data/products.ts` | High | Code | T0-049 | Open |
| GAP-007 | The delivery promise is fixed in the code: free from Br 8,000, Br 150 to Br 250, one city, 14 days to return. The product page decides "Free" by reading the digits of the price text | SF-05, `dialogs/delivery.tsx`, `product-panel.tsx`, `top-strip.tsx`, `content/site.json` | High | Code | T0-049 for the amounts; TA-019 for the texts | Open |
| GAP-009 | The payment page and the review go back to the bag when the API can't be reached, without a word about why | SF-22 to SF-24 | Medium | Chrome | T0-049 | Open |
| GAP-010 | "We can't reach your bag" is not announced to a screen reader | SF-19 | Medium | Chrome | T0-049 | Open |
| GAP-011 | The times offered for another delivery day are made up in the browser: 09:00, 12:00 and 15:00 on the next 6 days | SF-28, `HOURS` and `DAYS_AHEAD` in `order-detail.tsx` | Medium | Code | TA-014 | Open |
| GAP-012 | When delivery or invoices can't be read, the order page leaves them out without saying so | SF-28 | Medium | Code | T0-049 | Open |
| GAP-013 | "Only 3 left" shows a stock count. CAT-015 allows an availability status and no counts | SF-05, SF-19 | Medium | Code | T0-049, after T0-002 settles the contract field | Open |
| GAP-014 | "Add to bag" on a board shows no sign of work while sizes are looked up, so a slow answer looks like a dead button. Product cards do show it | SF-17, `board/use-item-to-bag.tsx` | Low | Chrome | TC-002 | Open |
| GAP-015 | The price refresh drops the whole answer when one product fails, logs nothing, and adds at most 200 products | `lib/data/live.ts` | Medium | Code | T0-049 | Open |
| GAP-061 | The order is always sent with `reviewAcknowledged: true`, also when the total changed and the customer has not seen the new one | SF-24, `checkout-confirm.tsx` | High | Code | T0-049 | Open |
| GAP-062 | Address, payment and review stay blank without a time limit when the bag answers and the checkout doesn't (seen for 14 seconds) | SF-22 to SF-24 | High | Chrome | T0-049 | Open |
| GAP-063 | "Set a reminder" on a sold-out size says it is on, but only this browser knows. Nobody will ever be reminded, and no requirement asks for it | SF-05, `product-buy-box.tsx` | Medium | Code | T0-002 decides, T0-049 | Open |
| GAP-064 | The order page without an order id shows "Site can't be reached right now" | SF-26 | Medium | Chrome | T0-049 | Open |
| GAP-065 | A remembered wallet is kept and sent when the checkout marks it unavailable | SF-23, SF-24 | Medium | Code | T0-049 | Open |
| GAP-066 | A bag change that timed out can still overwrite a newer one on the server | SF-19 | Medium | Code | T0-049 | Open |
| GAP-067 | When the API accepts the checkout but no longer offers the chosen delivery day, the shop keeps the old day: it never compares it with `delivery.windows`. A refusal (`CHECKOUT_DELIVERY_UNAVAILABLE`) is handled | SF-22, SF-24, `lib/hooks/use-checkout.ts` | Medium | Code | T0-049 | Open |
| GAP-068 | The shop works out what is left until free delivery, whether delivery is priced yet, the percentage of a discount and the first delivery day. The API should | SF-05, SF-19, `lib/client/bag.ts`, `lib/data/live.ts`, `lib/utils/dates.ts` | Medium | Code | T0-049 | Open |
| GAP-069 | Two order numbers can get the same barcode on the ticket | SF-26 | Low | Code | T0-049 | Open |
| GAP-070 | The campaign link does not encode its slug | SF-19, SF-50 | Low | Code | T0-049 | Open |
| GAP-016 | Fields the contract names for this are ignored: the page polls the whole order, not `getPaymentStatus`, and the bag never checks with `resolveOffers` | SF-26, SF-19 | Low | Code | T0-002 decides, T0-049 | Open |

## Identity and privacy

| ID | Gap | Where | Severity | How confirmed | Fix in | Status |
|---|---|---|---|---|---|---|
| GAP-008 | Signing out clears only the session. Favourites, boards, follows, sizes, kids interests and the last delivery time, wallet and address chosen (its id) stay in the browser, so the next person on a shared phone sees them | SF-21, `lib/client/` | High | Code | T0-049 for the checkout choice; the rest: no task | Open |
| GAP-017 | A new device gets a `LIMITED` session (IDN-004), and no screen handles `AUTH_DEVICE_VERIFICATION_REQUIRED`: the customer would only see the API's message | SF-20, SF-31 | High | Code | T0-049 | Open |
| GAP-071 | "Change it" pressed while a code is sent or checked can bring the customer back to the code step, or show the code's error under the phone number | SF-20, `phone-code.tsx` | Medium | Code | T0-049 | Open |
| GAP-075 | When a session has ended, the order list, the form for a new return and every change in the account show the API's message with "Try again" and never ask for sign-in | SF-28 to SF-37 | Medium | Chrome, on the order list | T0-049 | Open |
| GAP-018 | The cookie answer is kept in the browser and never sent, so there is no proof of consent | SF-52 | Medium | Code | TC-006 (IDN-011) | Open |
| GAP-019 | Kids pages are open to everyone; nothing reads `catalogue.kids_enabled` (CAT-004) | SF-03, SF-04 | Medium | Chrome | TA-009 | Open |

## Loading, failing and empty

| ID | Gap | Where | Severity | How confirmed | Fix in | Status |
|---|---|---|---|---|---|---|
| GAP-020 | While the API doesn't answer, account pages and the order page stay blank: no words and no time limit (seen for 14 seconds), and only the order page tells a screen reader it is busy. Only the bag gives up, after 10 | SF-26 to SF-37, `use-mine.ts` | High | Chrome | T0-049; TA-009 for Stage A pages | Open |
| GAP-021 | "Owned items" stays blank for good when orders can't be read | SF-37 | Medium | Chrome | TA-009 | Open |
| GAP-022 | The account overview says "you're all caught up" when orders can't be read | SF-27 | Medium | Chrome | T0-049 | Open |
| GAP-023 | Support leaves out earlier questions when they can't be read, without saying so | SF-34 | Medium | Chrome | TA-009 | Open |
| GAP-073 | The form for a return says there is nothing to return when an order can't be read | SF-29, `returns.tsx` | Medium | Code | TA-009 | Open |
| GAP-024 | When products can't be read, Favourites stay on their placeholder if the connection fails, and say "Save your favourites", as if there were none, if the answer is an error. Failed search suggestions show nothing | SF-41, SF-50 | Medium | Code | TA-009 | Open |
| GAP-025 | There is no `loading.tsx`: a slow page shows no sign that a link was pressed | whole shop | Medium | Code | T0-049 | Open |
| GAP-026 | The error page never says whether the report was sent, and a refused report looks unsent for no reason | SF-49 | Low | Code | T0-049 | Open |
| GAP-027 | Without JavaScript the sign-in form shows but can't send a code, and the bag stays blank. Neither says that JavaScript is needed | SF-19, SF-20 | Low | Chrome | T0-049 | Open |

## Wrong or missing content

| ID | Gap | Where | Severity | How confirmed | Fix in | Status |
|---|---|---|---|---|---|---|
| GAP-028 | A search with no match shows every product in the shop with a count, as if they matched. `narrow` returns the whole list when nothing fits | SF-04, `lib/data/listings.ts` | Medium | Chrome | TA-008 | Open |
| GAP-029 | The same rule makes an unknown brand or category show unrelated products | SF-04, SF-09 | Medium | Code | TA-009 | Open |
| GAP-030 | A link inside the shop to a product, outfit or story that is not there can open another one in its place (`lookOrStandIn`, `standInProduct`, `stand-ins.ts`) | SF-05, SF-13 | Medium | Code | TA-009 | Open |
| GAP-031 | "Save this outfit" does nothing | SF-12, `get-the-look/outfit-card.tsx` | Medium | Chrome | TC-002; until then the button should go: TA-009 | Open |
| GAP-032 | The assistant takes a message and only says it can't reply. No document asks for it | SF-42 | Medium | Chrome | T0-002 | Open |
| GAP-033 | Notifications are always empty, in the header and on their page | SF-36, SF-50 | Low | Code | TA-009 | Open |
| GAP-034 | A saved link to the shop's own site with `//` in its path can lose its first part or lead to another site | `siteHref` in `lib/data/links.ts` | Medium | Code, with the same call in Node | TA-009 | Open |
| GAP-074 | Prices in a creator's closet are never refreshed | SF-15, `lib/data/closets.ts` | Medium | Code | TA-009 | Open |
| GAP-035 | The rewrites of size and colour addresses look unreachable | `listingRoute` in `lib/data/links.ts` | Low | Code | TA-009 | Open |
| GAP-036 | Three caches are not cleared when the demo content changes in development | `lib/data/` | Low | Code | TA-009 | Open |
| GAP-037 | A story article's text is HTML put on the page as it is | SF-10 | Medium | Code | TA-019 | Open |

## Keyboard, screen readers and sight

| ID | Gap | Where | Severity | How confirmed | Fix in | Status |
|---|---|---|---|---|---|---|
| GAP-038 | A category menu opened with Enter leaves focus on its button, and Tab goes through the other categories first. Only the Down arrow goes in, and nothing says so | SF-50, desktop | Medium | Chrome | No task | Open |
| GAP-039 | A board's filters on wide screens open at the end of the page and leave focus on their button | SF-17, `board-filters.tsx` | Low | Chrome | TC-002 | Open |
| GAP-040 | The tip to follow a board appears without being announced | SF-17, `board-follow-tip.tsx` | Low | Chrome | TC-002 | Open |
| GAP-041 | The tick rows of a board's filters are list items without a list | SF-17, `listing-filters/rows.tsx` | Low | Code | TC-002 | Open |
| GAP-042 | The quantity choice in the bag is read out as "quantity-selection", the same for every item | SF-19 | Medium | Code | T0-049 | Open |
| GAP-043 | Sign-in and checkout have no link to skip to the content | SF-20, SF-22 to SF-26 | Low | Chrome | T0-049 | Open |
| GAP-044 | A tip takes the first Tab stop on some listings, before the skip link | SF-04, `size-tip.tsx` | Low | Chrome | No task | Open |
| GAP-045 | The welcome page has no main heading; stories, closets and collections skip a heading level | SF-01, SF-09, SF-11, SF-15 | Low | Chrome | No task | Open |
| GAP-046 | Pictures of an outfit that aren't loaded yet are buttons without a name | SF-13, `look-gallery.tsx` | Low | Chrome | No task | Open |
| GAP-047 | A release page uses the same id twice when a product is on it twice | SF-10, `product-card.tsx` | Low | Chrome | No task | Open |
| GAP-048 | Text too faint for WCAG AA (4.5 to 1): the quiet word on a home banner (1.7), a policy's side list (3.6), help topic numbers (4.3), board folder counts (4.4) | SF-02, SF-44, SF-45 | Medium | Chrome | No task | Open |
| GAP-049 | Targets smaller than 24 pixels: the footer's phone link, the search field and its button, the logo, the "Sponsored" label | SF-50, SF-51 | Low | Chrome | No task | Open |
| GAP-050 | Sign-in is 8 pixels too wide at 320 pixels, so the page moves sideways | SF-20 | Low | Chrome | T0-049 | Open |

## Search engines and sharing

| ID | Gap | Where | Severity | How confirmed | Fix in | Status |
|---|---|---|---|---|---|---|
| GAP-051 | No page has a canonical address, though the same listing answers at many (filters, order, page) | whole shop | Medium | Chrome | No task | Open |
| GAP-052 | No `robots.txt` and no sitemap | whole shop | Medium | Chrome | No task | Open |
| GAP-053 | No picture or title for a shared link (Open Graph), and no product data for search engines | whole shop | Medium | Chrome | No task | Open |
| GAP-054 | Sign-in, the account and the order page have no description | SF-20, SF-26, SF-27 | Low | Chrome | No task | Open |

## Speed, structure and safety

| ID | Gap | Where | Severity | How confirmed | Fix in | Status |
|---|---|---|---|---|---|---|
| GAP-055 | Pictures are plain `<img>` in about 70 files, one size for every screen. ADR-0044 says `next/image` | whole shop | Medium | Code | T0-088, T0-058 | Open |
| GAP-056 | A home page is about 6,200 elements, 287 pictures and 1.4 MB of HTML (277 KB sent); a creator's page sends about 370 KB of JavaScript, others 206 to 253 | SF-02, SF-14 | Medium | Chrome | T0-056, T0-059 | Open |
| GAP-057 | The security policy says nothing about scripts, styles or connections | `lib/utils/production-rules.ts` | Medium | Chrome | T0-025, T0-038 | Open |
| GAP-072 | The API address for calls from the browser is fixed when the shop is built, so a build without it breaks sign-in for everyone | `next.config.ts` | High | Code | T0-049 | Open |
| GAP-058 | The limit on error reports is for the whole server and is lost on restart: one visitor can use it up. A refusal has no `Retry-After`, and an address with encoded letters is refused | `app/api/error-report/route.ts` | Medium | Code | T0-060 | Open |
| GAP-059 | Listing, filters, sorting and search run in the shop's own server over files, not in the API | SF-04 | Medium | Code | TA-008, TA-009 | Open |
| GAP-060 | 241 of 271 component files have no test of their own | `components/` | Medium | Code | T0-049 and TA-009, before each change | Open |

## Gaps without a task

Two subjects have no task, so nothing would fix their gaps. A human decides whether to add one, and in which stage.

- **Accessibility**: GAP-038 and GAP-044 to GAP-049. [docs/ux/README.md](../ux/README.md) proposes WCAG 2.2 AA and says the owning task is not planned yet.
- **Search engines and sharing**: GAP-051 to GAP-054. No requirement mentions them.

Clearing a customer's saved things at sign-out (the rest of GAP-008) is a privacy decision, and also has none.

## Facts later tasks wait for

| For | Fact |
|---|---|
| T0-038 (script nonce) | The policy is one fixed value in `SECURITY_HEADERS`, sent for every path by `headers()` in `next.config.ts`. It is not built for each response. `proxy.ts` could do that, but runs for four addresses only. Two inline scripts are ours: `preloader-skip` in `app/layout.tsx`, and `HOLD_EARLY_SUBMIT` in `app/(auth)/login/page.tsx`, which is written as HTML text; the rest are the framework's. Every page is rendered on request, so a nonce breaks no static page |
| T0-058, T0-088 (images) | Product pictures come from the API as finished addresses. Demo pictures go through `/images/` (a file, or a placeholder) and `/media/` (a redirect to `SEED_MEDIA_ORIGINS`, or a placeholder). `next/image` is used nowhere |
| T0-060 (reports) | One report address: `POST /api/error-report`. JSON only, at most 1,024 bytes, 30 a minute for each server process, one log line each, sent on to nothing. There is no address for policy reports |
| T0-056, T0-059 (speed) | See GAP-056. These are sizes, not times: no speed was measured here |
| T0-049 (wiring) | Operations for each screen are in [SCREEN_API_MATRIX.md](SCREEN_API_MATRIX.md). Address, payment retry and step-up operations are Stage A, though Stage 0 screens call them |

## What was not checked

Safari, Firefox and real phones (the phone size is Chrome's), a real screen reader, every single product page, speed, and the back office and warehouse apps, which are not in this repository.
