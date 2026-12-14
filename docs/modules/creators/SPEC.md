# Creators and looks — specification

## Purpose
Run the admin-curated creator programme: creator profiles and contracts, looks assembled by staff from products, creator approval, content licences, disclosure labels, and the closet of creator picks. Creators never upload or tag.

## Source of knowledge and reference study
Creator features as publicly observed at large fashion retailers; their payment terms are unknown. No open-source reference; Payload's content collections inform the editorial model only.

## Ethiopia notes
Micro and mid fashion creators and models, commission plus a small fixed fee. Advertising disclosure rules for creator content and creator tax treatment are open items for counsel (docs/ethiopia/COMPLIANCE_REGISTER.md). All pictured people must be adults (BR-CRE-003). Creator photos are personal data and stay onshore.

## Data, events, permissions
Tables: creators.creators, looks, look_assets, look_items, closet_picks, content_licences, creator_contracts; [B] creator_verifications; [D] creator_tiers, creator_tier_assignments, look_ranking_rules, look_imports.
Publishes: look.published, look.unpublished. Consumes: stock.changed, media.ready, catalogue.changed.
Permissions: creators.manage, creators.look.edit, creators.look.publish. Configuration: LOOK_MIN_ITEMS, ATTRIBUTION_WINDOW_DAYS. Errors: LOOK_NO_PURCHASABLE_ITEM, LOOK_LICENCE_INVALID, CREATOR_NOT_FOUND, STATE_INVALID_TRANSITION, APPROVAL_REQUIRED, APPROVAL_SELF_NOT_ALLOWED, RESOURCE_NOT_FOUND.
Business rules: BR-CRE-001, BR-CRE-002, BR-CRE-003, BR-CRE-004 (../../product/BUSINESS_RULES.md).
Contracts: [attribution-and-creator-payouts.md](../../api/contracts/attribution-and-creator-payouts.md), [stage-d-and-e.md](../../api/contracts/stage-d-and-e.md). Routes tagged with module `creators` in those files.

## Requirements
Requirement IDs are `CRT-NNN`. Stage tag shows when to implement. Acceptance criteria are Given/When/Then and become tests first. First drafts: refine at the start of the stage that implements them.

| ID | Stage | Requirement | Acceptance |
|---|---|---|---|
| CRT-001 | [A] | Creator record: display name, handle, bio, links, status per machine 13, adult confirmation recorded by staff, contact details stored in the vault (not in the creators schema). | Given a created creator, when creator and vault tables are inspected, then phone and legal name exist only in identity_vault. |
| CRT-002 | [A] | Contract record: commission basis points, small fixed fee, scope (look items only by default), start and end dates, signed document reference. Terms are data; no other retailer's terms are assumed. | Given a creator contract, when commission terms are read at accrual time (stage B), then commission is read from the contract. |
| CRT-003 | [A] | Staff assemble a look from approved photos and exact items (`variantId` and `offerId`) with an optional note per item; looks follow machine 12. | Given a look with no items, when submitted for review, then LOOK_NO_PURCHASABLE_ITEM. |
| CRT-004 | [A] | A content licence (what, where, how long, territory, exclusivity) must be valid on the publication date and cover the assets used. | Given an expired licence, when publishing, then LOOK_LICENCE_INVALID. |
| CRT-005 | [A] | The creator approves the final look (a link or staff-recorded approval with date); looks cannot reach APPROVED without it. | Given a look AWAITING_CREATOR, when staff try to publish, then STATE_INVALID_TRANSITION. |
| CRT-006 | [A] | Every look shows a disclosure label chosen from a fixed list (for example 'Styled by creator', 'Paid partnership'); a look cannot publish without one (BR-CRE-004). | Given a look without a disclosure label, when publishing is attempted, then publishing is rejected. |
| CRT-007 | [A] | A look auto-hides when none of its exact items is available and auto-shows when one returns (BR-CRE-002) without staff action. | Given a published look with one in-stock item, when the last item sells out, then the look becomes hidden within one stock.changed processing cycle. |
| CRT-008 | [A] | The closet: curated picks of a creator (items they recommend), staff-managed, shown on the creator page. | Given a closet pick referencing an inactive colour, when the public closet is read, then it is omitted. |
| CRT-009 | [A] | Public creator and look pages are served from the content cache and carry attribution links (look id, creator code) for the attribution module. | Given a published look page, when a customer clicks an attribution link from the look, then a touch with look id and creator id is recorded. |
| CRT-010 | [A] | Creator-supplied images are accepted only through staff upload, with the creator's licence; the creators module never exposes an upload endpoint to creators. | Given a creator session, when calling an upload endpoint, then AUTH_FORBIDDEN. |
| CRT-011 | [B] | Creator login with Fayda verification for payouts and dashboards (staff and creators only). | Given a creator without verification, then payouts are blocked, not looks. |
| CRT-012 | [D] | Tiers, campaigns, dashboards and bulk tooling. | Parent of CRT-013 to CRT-016 and CNT-011 to CNT-012; complete when those requirements are accepted. |
| CRT-013 | [D] | Creator tiers are data: each tier has a threshold of trailing attributed net revenue, a commission rate and perks; a creator's tier is recomputed daily; a rate change applies to future accruals only and needs approval. | Given a creator whose trailing attributed net revenue passes a threshold, when the daily job runs, then the creator moves to the higher tier and commission already accrued is unchanged. |
| CRT-014 | [D] | The creator dashboard shows only the signed-in creator's aggregated clicks, attributed orders, net sales and accrued and paid commission; it needs a creator verified under CRT-011 and exposes no customer data. | Given a creator who is not VERIFIED, when the dashboard is requested, then AUTH_FORBIDDEN; given a verified creator, then totals equal the attribution report for that creator. |
| CRT-015 | [D] | Bulk look import from CSV runs as a job with a dry run first, row-level errors and idempotency by external reference; every imported look still passes the publish rules CRT-004 to CRT-006 before it can be published. | Given a CSV with one invalid row, when applied after a dry run, then valid rows are imported, the invalid row is reported, and re-running the same file changes nothing. |
| CRT-016 | [D] | Look-ranking rules lower the ranking of looks whose items show a high return rate or repeated fit complaints (RET-008, FIT-002); a penalty is a factor between 0 and 1, rules are versioned and approved, and a penalty never hides a look. | Given a look whose items exceed the return-rate threshold, when ranking is computed, then its score is multiplied by the rule's factor and the look stays visible. |

## State machines
See ../../architecture/STATE_MACHINES.md for this module's machines. Transitions not listed are illegal.

## Out of scope for the current stage
Everything tagged with a later stage. Keep the interfaces compatible; do not build it.
