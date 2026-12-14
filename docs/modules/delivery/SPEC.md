# Delivery — specification

## Purpose
Delivery adapter seam, zones and fees, delivery code proof, partner events or manual scans, failed attempts.

## Source of knowledge and reference study
Original design; partner documentation when chosen.

## Ethiopia notes
Sub-city, woreda, landmark, pin and phone; zone fees; delivery code instead of cash handling; explicit time windows; partner API availability unknown; courier app deferred.

## Data, events, permissions
Tables: delivery.delivery_zones, deliveries, delivery_events.
Publishes: delivery.status_changed, delivery.failed, delivery.code_confirmed. Consumes: line.packed, line.shipped.
Permissions: delivery.manage. Configuration: DELIVERY_MAX_ATTEMPTS, DELIVERY_CODE_TTL_HOURS, DELIVERY_FREE_THRESHOLD_MINOR. Errors: DELIVERY_PIN_OUT_OF_ZONE, DELIVERY_PIN_OUTSIDE_ETHIOPIA, DELIVERY_CODE_INVALID.
Business rules: BR-DEL-001..005 (../../product/BUSINESS_RULES.md).

## Requirements
Requirement IDs are `DEL-NNN`. Stage tag shows when to implement. Acceptance criteria are Given/When/Then and become tests first.

| ID | Stage | Requirement | Acceptance |
|---|---|---|---|
| DEL-001 | [0] | DeliveryAdapter interface with a stub; a delivery record is created when a line ships. | Given a shipped order line, when handover is recorded via DeliveryAdapter, then a delivery record with status HANDED_OVER exists. |
| DEL-002 | [0] | A one-time delivery code is generated, stored hashed and sent by SMS only; confirmation validates it and may be overridden only by staff with reason and approval. | Given a delivery awaiting confirmation, when a wrong code is entered three times, then confirmation is locked for the configured period. |
| DEL-003 | [A] | Zones with fees and polygons; zone assigned at checkout by point-in-polygon in application code. | Given configured delivery zone polygons, when a pin outside all zones is checked, then DELIVERY_PIN_OUT_OF_ZONE. |
| DEL-004 | [A] | Partner events normalised when an API or webhook exists; otherwise manual scans by warehouse or partner portal staff. | Given a delivery partner without an API, when staff record handover and delivery events, then delivery state updates and is audited. |
| DEL-005 | [A] | Failed attempts record a reason; reschedule by SMS link; after the maximum attempts the parcel returns to the warehouse and the customer chooses redelivery or refund. | Given a parcel out for delivery, when three failed delivery attempts are recorded, then the order shows return to warehouse. |
| DEL-006 | [A] | Delivery windows are explicit start and end times; cut-offs and promises skip holidays. | Given an Ethiopian public holiday, when earliest delivery windows are computed, then the earliest window moves to the next working day. |
| DEL-007 | [A] | Partner scorecard metrics (on-time, first-attempt success, failed rate, damage). | Given a month of delivery events, when the partner scorecard runs, then all four metrics are computed. |
| DEL-008 | [B] | Claims tracking for lost or damaged parcels. | Given a lost parcel, then a claim record is opened with a deadline. |

## State machines
See ../../architecture/STATE_MACHINES.md for this module's machines. Transitions not listed are illegal.

## Out of scope for the current stage
Everything tagged with a later stage. Keep the interfaces compatible; do not build it.
