# Policy page drafts

First-draft text for the three customer policy pages. They are seeded as `POLICY` pages (CNT-001, CNT-007) with an `effectiveFrom` date and version history, and they are linked from the footer, from checkout (Electronic Transactions Proclamation Art. 28(1) requires the return, refund, privacy and security policy before the order) and from the order confirmation.

**These are drafts for a lawyer to review, not legal advice.** Nothing here may go live until Ethiopian counsel has approved the text (COMPLIANCE_REGISTER). Every statement below is built from decisions already recorded in this repository (BUSINESS_RULES.md, CONFIG_CATALOGUE.md, docs/ethiopia/*, docs/security/PRIVACY_AND_RETENTION.md). Where the repository has no decision, the text carries a `[TO CONFIRM: ...]` marker and a release build must not contain any marker (the placeholder check in docs/PLACEHOLDERS.md is extended to the marker text when this page is seeded).

## Contents

- [How these pages are used](#how-these-pages-are-used)
- [1. Privacy policy (`privacy`)](#1-privacy-policy-privacy)
- [2. Terms of sale (`terms`)](#2-terms-of-sale-terms)
- [3. Returns and refunds policy (`returns`)](#3-returns-and-refunds-policy-returns)
- [Checks before these go live](#checks-before-these-go-live)

## How these pages are used
| Page | Slug | Page type | Needed by | Source of the rules |
|---|---|---|---|---|
| Privacy policy | `privacy` | POLICY | Before any customer account is created (Stage 0 sign-up) | DATA_PROTECTION_ET.md, PRIVACY_AND_RETENTION.md, BR-PRV-001, BR-PRV-002 |
| Terms of sale | `terms` | POLICY | Before the first order (checkout shows it) | CONSUMER_PROTECTION_ET.md, BR-ORD-001 to BR-ORD-006, BR-DEL-001 to BR-DEL-005 |
| Returns and refunds policy | `returns` | POLICY | Before the first order | BR-RET-001 to BR-RET-008, Art. 29 and 31 |

Values that come from configuration are written `{{KEY}}` and rendered from the live value when the page is published, so the page can never disagree with the system: `{{RETURN_WINDOW_DAYS}}`, `{{ORDER_MAX_FULFILMENT_DAYS}}`, `{{UNAVAILABLE_REFUND_DAYS}}`, `{{DELIVERY_MAX_ATTEMPTS}}`, `{{DELIVERY_CODE_TTL_HOURS}}`. The legal entity name, address, tax identification number and contact details are the placeholders `<LEGAL_ENTITY>`, `<ADDRESS>`, `<TIN>`, `<SUPPORT_PHONE>` and `<SUPPORT_EMAIL>` (docs/PLACEHOLDERS.md).

The order shown to the customer at checkout is the version in force at that moment and is stored with the order (CNT-007).

---

## 1. Privacy policy (`privacy`)

**Effective from:** `<DATE>` · **Version:** 1

### Who we are
<BRAND> is operated by <LEGAL_ENTITY>, <ADDRESS> (tax identification number <TIN>). We are the controller of the personal data described here. Contact us about your data at <SUPPORT_EMAIL> or <SUPPORT_PHONE>. [TO CONFIRM: data protection officer and registration number with the Communications Authority, if required.]

### What we collect and why
| What | Why | Basis |
|---|---|---|
| Your phone number, and your name if you give it | To create your account, sign you in with a one-time code and contact you about your orders | To provide the service you ask for |
| Delivery address, landmark, a map pin and delivery notes | To deliver your order | To provide the service |
| Your orders, payments and returns | To fulfil them, issue invoices, handle refunds and meet accounting and tax duties | To provide the service and legal duty |
| Device information and sign-in records | To protect your account (for example to recognise a new device) | Security and legal duty |
| Messages to support | To answer you | To provide the service |
| How you use the app and website, without your name | To understand what works and fix problems. This uses our own system; we do not send it to advertising companies | Your consent where required |
| Your marketing choices | To send offers and news only if you agree | Your consent |

We collect only what we need. You must be 18 or older to use <BRAND>; we do not knowingly collect data from anyone younger.

### How we protect it
Your name, phone number and addresses are stored encrypted, in a separate store, with a key that belongs to your account. Our orders, payments and analytics refer to you only by a reference number. We keep personal data in Ethiopia. [TO CONFIRM with counsel: wording on offshore processing, which depends on the transfer rules.]

### Who receives it
We share only what each party needs, under written terms:
- the payment service you choose (to take and refund your payment),
- the delivery partner (your name, phone number and address to deliver, and to confirm delivery with your one-time code),
- our SMS provider (your phone number and the message text),
- our fiscal invoice provider (what the law requires on an invoice),
- our hosting provider (encrypted data only).
We do not sell your data. We disclose data to public authorities only when the law requires it.

### Cookies, maps and analytics
We use the browser storage needed to keep you signed in and keep your bag. Analytics and the map in checkout load only if you allow them, and you can change your choice at any time in the app under Account.

### Marketing
We send offers by SMS or email only if you have agreed, with the wording shown when you agreed. Every marketing message has an unsubscribe link, and you can change your choices in the app. Messages about your orders and your account security are not marketing and continue.

### How long we keep it
| Data | How long |
|---|---|
| Account details | While your account is active, then 12 months after you close it unless we are legally required to keep it longer |
| Invoices, orders and payment records (without your identity once you ask us to erase it) | [TO CONFIRM: tax and accounting retention period; at least 10 years is the proposal] |
| Support conversations | 24 months, then without your identity |
| Sign-in and one-time-code records | 90 days |
| Marketing consent records | While the consent lasts and 3 years after |

### Your rights
You can ask us to show you your data, correct it, delete it, or stop using it for a purpose. Ask in the app under Account, or write to <SUPPORT_EMAIL>. We confirm it is you first (one-time code to your phone). We answer within [TO CONFIRM: legal response period]. When you ask us to delete your data we destroy the key that unlocks it. We must keep invoices and accounting records the law requires; these stay without your identity. If a dispute or investigation is open we may have to wait until it closes, and we tell you when that applies.

### If something goes wrong
If a security incident affects your data we notify the Communications Authority within 72 hours and tell you when your data is affected and what to do.

### Changes and complaints
When this policy changes we publish the new version with its start date and tell you in the app if the change matters to you. You can complain to us first; you can also complain to the Communications Authority. [TO CONFIRM: complaint route.]

---

## 2. Terms of sale (`terms`)

**Effective from:** `<DATE>` · **Version:** 1

### 1. About these terms
These terms apply to purchases from <BRAND>, operated by <LEGAL_ENTITY>, <ADDRESS> (tax identification number <TIN>). We sell our own stock; we are not a marketplace. By placing an order you accept these terms and the Privacy policy and Returns and refunds policy in force at that moment. Nothing in these terms limits rights you have under Ethiopian consumer law.

### 2. Who can buy
You must be 18 or older and sign in with a phone number you control. One person may not use another person's account.

### 3. Where we deliver
We deliver within Addis Ababa. The delivery fee for your area is shown before you pay. We do not deliver outside Addis Ababa at this time.

### 4. Prices and payment
Prices are in Ethiopian birr (ETB) and include value added tax. The total, including the delivery fee, is shown before you pay and cannot change after you pay. We accept prepaid payment only, through the payment methods shown at checkout. We do not offer cash on delivery. We never see or store your full card or wallet details; the payment service handles them.

### 5. When your order is accepted
You review your order, can change it or leave before you pay, and place it when you pay. Your order is accepted when we have confirmed your payment with the payment service; we then message you. If your payment is still being confirmed we hold your items for a short time and tell you the result. If the payment arrives after the hold ends we either re-reserve the items or refund you in full automatically.

### 6. Product information
We show colours, sizes and, where available, garment measurements. Colours on screens vary. Looks and styling by creators are curated by us; where a look is sponsored, gifted or styled by a creator, we say so on the look.

### 7. Delivery
Orders approved before our daily cut-off are dispatched the same working day, otherwise the next working day; the time shown at checkout is our estimate. We deliver in the time window shown when we have one. We confirm delivery with a one-time code we send you by SMS; give it to the rider only when you receive your parcel. If we cannot deliver we try again up to {{DELIVERY_MAX_ATTEMPTS}} times; you can choose a new time by the link we send. After the last attempt the parcel returns to us and you can choose redelivery or a refund.

### 8. If we cannot supply your order
We aim to complete every order within {{ORDER_MAX_FULFILMENT_DAYS}} days. If we cannot, we cancel the order and refund you. If an item you paid for turns out to be unavailable we refund it within {{UNAVAILABLE_REFUND_DAYS}} days. If your order is late you can cancel it by telling us.

### 9. Cancelling before dispatch
You can cancel in the app until we start picking your order. After that we try to stop it, and if we cannot, you can return it under the Returns and refunds policy.

### 10. Returns and refunds
See the Returns and refunds policy. Your statutory rights to cancel and return apply whatever that policy says.

### 11. Gift cards
[Applies when gift cards launch.] A gift card is paid for in full before it is issued, is valid for [TO CONFIRM: validity period], and can be used for purchases but not to buy another gift card. Gift-card purchases are not discounted and are not refundable except as the law requires. [TO CONFIRM with counsel.]

### 12. Promotions
A promotion has the conditions shown with it. Gift cards are excluded from promotions. We may end a promotion at its stated end time; items already paid for keep the price paid.

### 13. Your account and our service
Keep your phone and one-time codes private. Tell us if you lose your phone. We may suspend an account that is used to commit fraud or abuse; we tell you why unless the law stops us.

### 14. Our responsibility
We are responsible for goods that are faulty, not as described or not delivered, as the law provides. We are not responsible for loss we could not reasonably foresee or for delays caused by events outside our control. [TO CONFIRM with counsel: wording of the limitation, which must not waive consumer rights.]

### 15. Complaints
Write to <SUPPORT_EMAIL> or call <SUPPORT_PHONE>. We reply within [TO CONFIRM: response time, aligned with SUPPORT_FIRST_RESPONSE_HOURS]. You may also complain to the Ministry responsible for trade and consumer protection. [TO CONFIRM: named authority and contact.]

### 16. Law
These terms are governed by the laws of Ethiopia and the courts of Addis Ababa. [TO CONFIRM with counsel.]

### 17. Changes
We may change these terms for future orders. The version shown when you place an order applies to that order.

---

## 3. Returns and refunds policy (`returns`)

**Effective from:** `<DATE>` · **Version:** 1

### Your right to return
You can return an item within {{RETURN_WINDOW_DAYS}} days of delivery, without giving a reason, if it meets the conditions below. This is never shorter than the period the law gives you for goods that are suitable for return. If an item is faulty, not as described or the wrong item, you can return it at any time within the legal period and we pay for the return.

### What can be returned
The item must be unworn, unwashed, with its tags attached and in its original packaging. For hygiene reasons we cannot accept opened underwear and swimwear. [TO CONFIRM: final list of excluded categories (RETURN_EXCLUDED_CATEGORIES).] Gift cards cannot be returned.

### How to return
1. Open the order in the app and choose Return. Select the items and the reason.
2. We confirm the return and tell you how to hand the parcel over.
3. We receive and inspect the items, and message you with the result.

### Size problems: exchange first
If an item does not fit we offer an exchange for another size first, when we have it in stock. If we do not, we refund you.

### Who pays for the return
We pay for the return if the item is faulty, wrong or not as described. For a change of mind or a size problem, [TO CONFIRM: current RETURN_SHIPPING_POLICY: customer pays the return delivery, and exchanges are free].

### Inspection
When we receive a return we check every item. If it meets the conditions we refund it in full. If an item arrives worn, damaged by use or missing its tags, we may refuse the return, or refund less to reflect the loss in value, and we tell you why in the message and in the app. You can ask support to review a decision.

### Refunds
We refund to the way you paid. A refund is issued as soon as the inspection is finished and in any event within 30 days of your cancellation or return, less the direct cost of returning the goods where the law allows it. Banks and wallets may need a few more days to show it. If we cannot refund to the original method automatically, our team contacts you to arrange it. If an item you paid for is unavailable we refund it within {{UNAVAILABLE_REFUND_DAYS}} days.

### Cancelling before delivery
You can cancel an order in the app until we start picking it. After that we try to stop it; if it reaches you, return it as above.

### Contact
<SUPPORT_EMAIL> · <SUPPORT_PHONE> · in the app under Help.

---

## Checks before these go live
- Counsel reviews all three texts, removes every `[TO CONFIRM: ...]` marker and signs off in COMPLIANCE_REGISTER.
- The statements that quote a number or period match configuration at publish time (the `{{KEY}}` values); a test publishes each page in a fixture environment and fails if a `{{KEY}}` or `<...>` placeholder remains.
- Checkout links to all three pages and shows the seller identity, total price, delivery time, payment methods and policies before the order (Art. 28(1)); the order stores the version of each page shown.
- The same facts appear once only: if a statutory number changes, change the configuration or the single rule and regenerate the pages.
