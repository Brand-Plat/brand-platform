# Content and pages — specification

## Purpose
Editorial and policy content: homepage blocks, campaign slots, static pages (policies, size guides, help), versioning and scheduled publishing, served from a cache.

## Source of knowledge and reference study
Payload (blocks, versions, drafts, live preview) as design inspiration only; implemented in the repository without copying code.

## Ethiopia notes
English-only; text inputs accept Ethiopic script. Policy pages (returns, privacy, terms, prepaid-only payment) must match docs/ethiopia/CONSUMER_PROTECTION_ET.md and DATA_PROTECTION_ET.md. Ethiopian calendar dates, when shown, follow CALENDAR_CLOCK_ET.md (24-hour or AM/PM only).

## Data, events, permissions
Tables: content.pages, blocks, page_versions, campaign_slots; [D] campaigns, campaign_items.
Publishes: content.published. Consumes: catalogue.changed, look.published, look.unpublished.
Permissions: content.edit, content.publish. Configuration: PAGE_WEIGHT_BUDGET_KB, CONTENT_PREVIEW_TTL_MINUTES. Errors: CONTENT_NOT_PUBLISHED, RESOURCE_NOT_FOUND, STATE_INVALID_TRANSITION.
Business rules: BR-CRE-004 (disclosure on content) (../../product/BUSINESS_RULES.md).
Contracts: [stage-d-and-e.md](../../api/contracts/stage-d-and-e.md). Routes tagged with module `content` in those files.

## Requirements
Requirement IDs are `CNT-NNN`. Stage tag shows when to implement. Acceptance criteria are Given/When/Then and become tests first. First drafts: refine at the start of the stage that implements them.

| ID | Stage | Requirement | Acceptance |
|---|---|---|---|
| CNT-001 | [A] | Pages have a type (HOME, LANDING, POLICY, HELP, SIZE_GUIDE), a slug, versions and a status DRAFT, IN_REVIEW, PUBLISHED, ARCHIVED. | Given a published page, when edited, then a new draft version is created and the published one is unchanged. |
| CNT-002 | [A] | Blocks are typed with Zod-validated payloads (hero, product rail, look rail, text, image, FAQ, banner); unknown block types are rejected. | Given a page payload, when an unknown block type is submitted, then VALIDATION_FAILED. |
| CNT-003 | [A] | Product and look rails store references and render live price and availability; a rail never shows an inactive colour. | Given a rail referencing a hidden colour, when the page is rendered, then the hidden colour is omitted without error. |
| CNT-004 | [A] | Publish and unpublish can be scheduled in Africa/Addis_Ababa time and stored UTC; a job publishes at the time, based on database state. | Given a page scheduled for 09:00 Africa/Addis_Ababa, when the publish job runs at 06:00 UTC, then the page goes live. |
| CNT-005 | [A] | Preview links with a signed token expire after CONTENT_PREVIEW_TTL_MINUTES and show drafts without caching. | Given an expired preview token, when the preview route is requested, then CONTENT_NOT_PUBLISHED. |
| CNT-006 | [A] | Publishing publishes content.published and invalidates the edge and server caches for the slug. | Given a cached published page, when a new version is published, then the next request sees the new version. |
| CNT-007 | [A] | Policy pages carry an effective-from date and keep history; the version shown at order time is referenced from the order. | Given an existing order referencing policy v1, when policy v2 is published, then older orders still reference the earlier version. |
| CNT-008 | [A] | Pages stay within PAGE_WEIGHT_BUDGET_KB; the editor warns when image weight exceeds the budget. | Given a hero image exceeding PAGE_WEIGHT_BUDGET_KB, when checked in the editor, then a warning is shown, not a block. |
| CNT-009 | [A] | Campaign slots (homepage hero, category banner) have start and end times and priority; overlapping slots resolve by priority then by start time. | Given two overlapping campaign slots, when resolved, then the higher priority slot is shown. |
| CNT-010 | [C] | Personalised rails by segment (consent required). | Given a customer without PERSONALISATION consent, when a rail is read, then the non-personalised rail is returned; given consent, then the rail uses the RCM-002 list. |
| CNT-011 | [D] | A campaign is a named, dated bundle of content slots (CNT-009), promotions and looks; it can go LIVE only when every referenced promotion is active for the whole campaign window and every look is published. | Given a campaign that references a promotion ending before the campaign ends, when it is scheduled, then it is rejected with VALIDATION_FAILED. |
| CNT-012 | [D] | Campaign performance reports visits, attributed orders and net sales per campaign from analytics events and attribution (ATT-012); it contains no per-customer data. | Given three orders attributed to a campaign, when the report is read, then orders is 3 and net sales equals the sum of their net amounts. |

## State machines
See ../../architecture/STATE_MACHINES.md for this module's machines. Transitions not listed are illegal.

## Out of scope for the current stage
Everything tagged with a later stage. Keep the interfaces compatible; do not build it.
