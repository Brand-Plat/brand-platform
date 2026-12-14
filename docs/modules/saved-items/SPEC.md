# Saved items — specification

## Purpose
Saved items and boards. A saved item points at a variant with an optional preferred offer (CAT-017); sharing a board is Stage E.

## Source of knowledge and reference study
Common retail wishlist and board behaviour for the user-facing model; implemented independently.

## Ethiopia notes
Saved lists are personal data and live onshore (ARCHITECTURE.md data residency). Shared board tokens (Stage E) must not reveal the owner.

## Data, events, permissions
Tables: [C] saved_items.saved_items, boards; [E] board_shares.
Publishes: (none). Consumes: catalogue.changed, stock.changed, privacy.request_completed.
Permissions: (none: customer routes only). Configuration: SAVED_ITEMS_MAX_PER_CUSTOMER, BOARDS_MAX_PER_CUSTOMER. Errors: VALIDATION_FAILED, RESOURCE_NOT_FOUND, STATE_INVALID_TRANSITION.
Contracts: [stage-c.md](../../api/contracts/stage-c.md). Routes tagged with module `saved-items` in that file.

## Requirements
Requirement IDs are `SAV-NNN`. Stage tag shows when to implement. Acceptance criteria are Given/When/Then and become tests first.

| ID | Stage | Requirement | Acceptance |
|---|---|---|---|
| SAV-001 | [C] | A customer can save a variant with an optional preferred offer; the pair (customer, variant) is unique; reads resolve live price and availability through CAT-016. | Given the same variant saved twice, then one row exists; given a preferred offer that is OUT, then the item still lists with other available offers. |
| SAV-002 | [C] | Items saved on a device before sign-in merge into the account on sign-in; duplicates are skipped and the total never exceeds SAVED_ITEMS_MAX_PER_CUSTOMER. | Given 3 device items of which 1 already exists in the account, then merged is 2 and skipped is 1. |
| SAV-003 | [C] | Customers can create, rename and delete boards (at most BOARDS_MAX_PER_CUSTOMER); an item can be on one board or on none; deleting a board moves its items to no board. | Given a board with 4 items, when it is deleted, then the 4 saved items remain with no board. |
| SAV-004 | [E] | A board can be shared by an unguessable token of at least 128 bits; the shared view shows items and live availability but not the owner; revoking the share invalidates the token at once. | Given a revoked share token, when the shared board is requested, then RESOURCE_NOT_FOUND. |
| SAV-005 | [C] | When a saved variant becomes HIDDEN or RETIRED the item stays listed as unavailable and can be removed; nothing is deleted automatically. | Given a RETIRED variant on a list, then the item is returned as unavailable with no price. |

## State machines
None beyond simple existence. Transitions not listed in a requirement are illegal.

## Out of scope for the current stage
Everything tagged with a later stage. Keep the interfaces compatible; do not build it. This module's first stage is C.
