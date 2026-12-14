# Notification template catalogue

The message text for every template the platform sends. This file is the source for the rows seeded into `notifications.templates` (version 1) by the task that implements NTF-001; the notifications module owns the template engine, the delivery log and the consent records, this file owns the wording. Wording is a first draft for the founder to approve before any real customer receives it; changing a text after launch creates a new template version (NTF-001), it never edits version 1.

## Contents

- [Rules every template follows](#rules-every-template-follows)
- [SMS templates](#sms-templates)
- [Email templates (channel enabled at Stage B, NTF-011)](#email-templates-channel-enabled-at-stage-b-ntf-011)
- [Consent wordings (version 1)](#consent-wordings-version-1)
- [Open points](#open-points)

## Rules every template follows
1. **Language and tone.** English only (fixed decision). Plain words, no exclamation marks, no emoji, no all-capital words except the code and order number.
2. **Brand.** Each SMS starts with `<BRAND>:` so the recipient knows the sender. `<BRAND>` and `<DOMAIN>` are placeholders (docs/PLACEHOLDERS.md); the final brand name must keep every message inside the segment budget below.
3. **Encoding and length.** Texts use the GSM-7 character set only, so one SMS segment holds 160 characters (153 per segment when a message needs several). The lengths in the table are computed with the sample values shown and a 7-character brand; each template must stay at one segment with a brand up to 14 characters. A template with a character outside GSM-7 (any Ethiopic letter, a curly quote, an emoji) turns the whole message to Unicode, where one segment holds 70 characters (NTF-009).
4. **Placeholders.** Written `{name}`. Events carry ids only; the notifications module resolves each placeholder at send time from the owning module's read facade using the ids in the event, never from stored personal data (NTF-003, docs/architecture/EVENT_SCHEMAS.md rules). A placeholder that cannot be resolved fails the send as FAILED with an error class; the message is never sent with a blank.
5. **No payment identifiers.** No message contains a card, wallet, account or transaction number, a payment method name, or a full address. Money is shown as `ETB 12,450.00`.
6. **Security and urgent messages.** SECURITY messages ignore quiet hours. Messages marked urgent are not deferred (the rider code and a failed-delivery notice are time-bound). All other TRANSACTIONAL messages wait until quiet hours end (NTF-006). MARKETING messages need a valid consent, carry the unsubscribe link and wait for quiet hours.
7. **Links.** Only two link placeholders exist: `{rescheduleLink}` (single use, DEL-005) and `{unsubscribeLink}` (calls `POST /unsubscriptions`). Both are short links on `<DOMAIN>`. No other message contains a link; the customer opens the app.

## SMS templates

| Key | Type | Urgent | Stage | Trigger | Text | Placeholders | Chars | Segments |
|---|---|---|---|---|---|---|---|---|
| `auth.otp` | SECURITY | yes | [0] | `identity: OTP challenge` | <BRAND>: {code} is your sign-in code. It expires in {minutes} minutes. Never share this code with anyone. | `code`, `minutes` | 98 | 1 |
| `account.welcome` | TRANSACTIONAL | no | [A] | `user.registered` | Welcome to <BRAND>. Your account is ready. Browse looks and new arrivals in the app. |  | 84 | 1 |
| `order.confirmed` | TRANSACTIONAL | no | [A] | `order.approved` | <BRAND>: order {orderNo} is confirmed. Total {total}. We will message you when it ships. | `orderNo`, `total` | 99 | 1 |
| `order.expired` | TRANSACTIONAL | no | [A] | `order.expired` | <BRAND>: order {orderNo} was not paid in time and has expired. Your items are released. You can order again in the app. | `orderNo` | 124 | 1 |
| `order.cancelled.customer` | TRANSACTIONAL | no | [A] | `order.cancelled (actor = customer)` | <BRAND>: order {orderNo} is cancelled as you asked. Any payment will be refunded to the original method. | `orderNo` | 109 | 1 |
| `order.cancelled.unavailable` | TRANSACTIONAL | no | [A] | `order.cancelled (reason = UNAVAILABLE)` | <BRAND>: sorry, order {orderNo} is cancelled because {reason}. We will refund {refundAmount} within 7 days. | `orderNo`, `reason`, `refundAmount` | 126 | 1 |
| `order.packed` | TRANSACTIONAL | no | [A] | `line.packed (all lines of the order)` | <BRAND>: order {orderNo} is packed and waiting for our delivery partner. | `orderNo` | 77 | 1 |
| `order.shipped` | TRANSACTIONAL | no | [A] | `line.shipped` | <BRAND>: order {orderNo} is on its way with {partner}. Tracking: {trackingRef}. | `orderNo`, `partner`, `trackingRef` | 86 | 1 |
| `order.shipped.no_tracking` | TRANSACTIONAL | no | [A] | `line.shipped` (no tracking reference) | <BRAND>: order {orderNo} is on its way with {partner}. We will message you before it arrives. | `orderNo`, `partner` | 87 | 1 |
| `delivery.out_for_delivery` | TRANSACTIONAL | yes | [A] | `delivery.status_changed (status = OUT_FOR_DELIVERY)` | <BRAND>: order {orderNo} arrives today, {window}. Give the rider code {deliveryCode} only when you receive it. | `deliveryCode`, `orderNo`, `window` | 115 | 1 |
| `delivery.failed` | TRANSACTIONAL | yes | [A] | `delivery.failed` | <BRAND>: we could not deliver order {orderNo} (attempt {attempt} of {maxAttempts}). Pick a new time: {rescheduleLink} | `attempt`, `maxAttempts`, `orderNo`, `rescheduleLink` | 106 | 1 |
| `delivery.returning` | TRANSACTIONAL | no | [A] | `delivery.failed (attempt = maximum)` | <BRAND>: order {orderNo} could not be delivered after {maxAttempts} attempts and is returning to us. Contact support at {supportPhone}. | `maxAttempts`, `orderNo`, `supportPhone` | 130 | 1 |
| `order.delivered` | TRANSACTIONAL | no | [A] | `line.delivered (all lines)` | <BRAND>: order {orderNo} was delivered. You can return items within {days} days if they do not fit. | `days`, `orderNo` | 100 | 1 |
| `refund.succeeded` | TRANSACTIONAL | no | [A] | `refund.succeeded` | <BRAND>: we refunded {refundAmount} for order {orderNo}. It may take a few days to show in your account. | `orderNo`, `refundAmount` | 108 | 1 |
| `refund.manual` | TRANSACTIONAL | no | [A] | `refund.manual_required` | <BRAND>: your refund of {refundAmount} for order {orderNo} needs a manual step. Our team will contact you shortly. | `orderNo`, `refundAmount` | 118 | 1 |
| `return.received` | TRANSACTIONAL | no | [A] | `return.received` | <BRAND>: we received your return {returnNo}. We will inspect it and message you with the result. | `returnNo` | 100 | 1 |
| `return.inspected` | TRANSACTIONAL | no | [A] | `return.inspected` | <BRAND>: return {returnNo} is checked. Refund approved: {refundAmount}. | `refundAmount`, `returnNo` | 74 | 1 |
| `return.rejected` | TRANSACTIONAL | no | [A] | `return.inspected (refundTotal = 0)` | <BRAND>: return {returnNo} could not be accepted. Contact support at {supportPhone} for details. | `returnNo`, `supportPhone` | 102 | 1 |
| `case.resolved` | TRANSACTIONAL | no | [A] | `case.resolved` | <BRAND>: your support request {caseNo} is resolved. If you need more help, reply in the app. | `caseNo` | 98 | 1 |
| `privacy.completed` | TRANSACTIONAL | no | [A] | `privacy.request_completed` | <BRAND>: your privacy request is complete. Details are in the app under Account. |  | 80 | 1 |
| `marketing.generic` | MARKETING | no | [B] | `campaign send (consent required)` | <BRAND>: {message} Unsubscribe: {unsubscribeLink} | `message`, `unsubscribeLink` | 89 | 1 |

### Notes per template
- `auth.otp`: The code is rendered at send time and is never written to the delivery log (NTF-003).
- `account.welcome`: Sent once per customer. Skipped when the account was created by staff.
- `order.confirmed`: ORD-010 confirmed. Sent only after payment is verified (PAY-004).
- `order.expired`: Never sent for orders that later receive a late success (PAY-006).
- `order.cancelled.customer`: Refund text follows with refund.succeeded.
- `order.cancelled.unavailable`: Text states the statutory 7-day refund window for unavailable goods (CONSUMER_PROTECTION_ET.md). `reason` is a fixed phrase chosen from the list under Reason phrases.
- `order.shipped.no_tracking`: Chosen by the template selector when the delivery record has no tracking reference.
- `order.packed`: ORD-010 packed. One message per order, not per line.
- `order.shipped`: ORD-010 shipped with tracking. When the partner gives no tracking reference the `order.shipped.no_tracking` template is used instead.
- `delivery.out_for_delivery`: ORD-010 out for delivery with code (DEL-002). The code is sent by SMS only, rendered at send time and never logged. Urgent: not deferred by quiet hours.
- `delivery.failed`: DEL-005. The link is single use. After the last attempt `delivery.returning` text applies.
- `delivery.returning`: DEL-005 maximum attempts.
- `order.delivered`: ORD-010 delivered. `days` is RETURN_WINDOW_DAYS.
- `refund.succeeded`: ORD-010 refund issued. Never names the payment method or account.
- `refund.manual`: Opens a support case (SUP-002).
- `return.received`: RET-003.
- `return.inspected`: Sent when `refundTotal` is above zero; otherwise `return.rejected`.
- `return.rejected`: Always paired with a support case.
- `case.resolved`: SUP-001.
- `privacy.completed`: Contains no data about the request content.
- `marketing.generic`: Needs a valid MARKETING_SMS consent (NTF-007) and an unsubscribe link. Deferred by quiet hours.

### Reason phrases (`order.cancelled.unavailable`)
A fixed list so the sentence always reads correctly and never exposes internal detail:

| `reasonCode` | Phrase inserted for `{reason}` |
|---|---|
| OUT_OF_STOCK | an item is out of stock |
| QC_FAILED | an item did not pass our quality check |
| PACKING_DAMAGE | an item was damaged while we prepared it |
| DELIVERY_UNAVAILABLE | we cannot deliver to your area right now |

## Email templates (channel enabled at Stage B, NTF-011)
Email bodies are plain text with a simple HTML equivalent; the same placeholder, no-payment-identifier and no-link rules apply except that email may carry the signed invoice download link.

### `invoice.registered` (TRANSACTIONAL, trigger `invoice.registered`, stage [B])
Subject: `<BRAND> invoice for order {orderNo}`

```text
Hello,

Your invoice for order {orderNo} is attached. Invoice number: {invoiceNo}. Total: {total}.

Keep this invoice for your records. If anything looks wrong, reply to this message or contact support at {supportPhone}.

<BRAND>
```

### `order.confirmed.email` (TRANSACTIONAL, trigger `order.approved`, stage [B])
Subject: `Your <BRAND> order {orderNo} is confirmed`

```text
Hello,

Thank you for your order. Order {orderNo} is confirmed and we are preparing it. Total: {total}.

We will message you when it ships. You can follow it in the app under Orders.

<BRAND>
```

## Consent wordings (version 1)
Shown at the moment of asking; the stored consent records the wording version, the channel and the time (NTF-007). Marketing consent is never pre-ticked and is not a condition of buying (docs/ethiopia/DATA_PROTECTION_ET.md).

| Key | Wording |
|---|---|
| `MARKETING_SMS.v1` | Send me offers and news from <BRAND> by SMS. I can unsubscribe at any time in the app or with the link in each message. |
| `MARKETING_EMAIL.v1` | Send me offers and news from <BRAND> by email. I can unsubscribe at any time in the app or with the link in each message. |

## Open points
- **Sender ID and gateway rules** (Q-003 family, X-items): some Ethiopian gateways restrict message content or require pre-registered templates. If the chosen gateway pre-registers texts, this catalogue is what is submitted, and any wording change repeats the registration.
- **Brand length**: confirm the final brand name fits the segment budget in rule 3.
- **Marketing text**: `marketing.generic` takes a free `{message}` only for sends by staff with `notifications.template.edit`; the staged preview shows the segment count before sending (NTF-009).
- **Amharic**: out of scope (English-only decision). If added later, every template needs a Unicode variant and the segment budget changes to 70 characters.
