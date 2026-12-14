# Social — specification

## Purpose
Following creators and the feed of their new looks. Creator and look data stay in creators; this module owns only the follow relation and the feed read.

## Source of knowledge and reference study
Common creator-follow behaviour; implemented independently.

## Ethiopia notes
Follows are personal data and stay onshore; no follower list is ever returned to a creator or to the public.

## Data, events, permissions
Tables: [C] social.follows.
Publishes: (none). Consumes: look.published, look.unpublished, privacy.request_completed.
Permissions: (none: customer routes only). Configuration: (none). Errors: RESOURCE_NOT_FOUND, CREATOR_NOT_FOUND.
Contracts: [stage-c.md](../../api/contracts/stage-c.md). Routes tagged with module `social` in that file.

## Requirements
Requirement IDs are `SOC-NNN`. Stage tag shows when to implement. Acceptance criteria are Given/When/Then and become tests first.

| ID | Stage | Requirement | Acceptance |
|---|---|---|---|
| SOC-001 | [C] | A customer can follow and unfollow an ACTIVE creator; the pair is unique and repeating a call changes nothing. | Given a follow made twice, then one row exists; given a PAUSED creator, then CREATOR_NOT_FOUND. |
| SOC-002 | [C] | The feed lists published looks of followed creators newest first with cursor pagination; looks hidden under CRT-007 are omitted; an empty feed returns no items rather than an error. | Given a followed creator with one look hidden because no item is available, then that look is not in the feed. |
| SOC-003 | [C] | Creators and the public see only an aggregate follower count; follows are deleted on account erasure (IDN-013). | Given an erasure, then the customer's follow rows are gone and the creator's count drops by that number. |

## State machines
None beyond simple existence. Transitions not listed in a requirement are illegal.

## Out of scope for the current stage
Everything tagged with a later stage. Keep the interfaces compatible; do not build it. This module's first stage is C.
