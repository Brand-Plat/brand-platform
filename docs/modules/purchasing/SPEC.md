# Purchasing — specification

## Purpose
Record manual stock purchases, inbound parcels and their costs so that every unit has a traceable landed cost. There are no supplier APIs or portals: a person buys by hand and records it here.

## Source of knowledge and reference study
No reference project covers hand-bought imports; Medusa and Saleor purchase-order concepts are weaker than needed. Specified from IMPORT_LANDED_COST.md and the Volume 5 revised research.

## Ethiopia notes
Imports are mainly from China, bought by hand. Foreign-currency amounts exist only here (exchange rate stored as integer micro-units). Customs duty, surtax, withholding and VAT on import follow docs/ethiopia/IMPORT_LANDED_COST.md; rates are TO CONFIRM with a customs broker. Unplanned receipts are normal (BR-PUR-001).

## Data, events, permissions
Tables: purchasing.purchases, purchase_lines, inbound_parcels, parcel_purchases, inbound_costs, cost_allocations, purchase_attachments, purchase_claims; [E] demand_forecasts, demand_forecast_runs, purchase_suggestions.
Publishes: purchase.received, landed_cost.finalised. Consumes: batch.accepted, batch.rejected.
Permissions: purchasing.manage, purchasing.cost.finalise, purchasing.claim. Configuration: LEDGER_COST_METHOD, FORECAST_MIN_HISTORY_DAYS. Errors: STATE_INVALID_TRANSITION, VALIDATION_FAILED, RESOURCE_NOT_FOUND.
Business rules: BR-PUR-001, BR-LC-001 (../../product/BUSINESS_RULES.md).
Contracts: [stage-d-and-e.md](../../api/contracts/stage-d-and-e.md). Routes tagged with module `purchasing` in those files.

## Requirements
Requirement IDs are `PUR-NNN`. Stage tag shows when to implement. Acceptance criteria are Given/When/Then and become tests first. First drafts: refine at the start of the stage that implements them.

| ID | Stage | Requirement | Acceptance |
|---|---|---|---|
| PUR-001 | [A] | A purchase records seller (free text), order reference, date, lines (colour or free description, size or size run, quantity, unit price in foreign currency), payment method note and exchange rate in micro-units. | Given a line of 10 units at 12.50 USD and rate 1,150,000,000 micro, when converted to ETB santim, then cost in santim equals round_half_up(10×1250×rate/1,000,000). |
| PUR-002 | [A] | Purchase status follows the machine in STATE_MACHINES.md section 10; illegal transitions are rejected. | Given a CLOSED purchase, when moved to ORDERED, then STATE_INVALID_TRANSITION. |
| PUR-003 | [A] | Attachments (invoice photo, chat screenshot, payment proof, packing list) are stored as media-private objects linked to the purchase. | Given an uploaded purchase screenshot, when retrieval is attempted, then it is retrievable only with purchasing.manage. |
| PUR-004 | [A] | Inbound parcels record carrier or forwarder, tracking reference, weight, volume, declared value and expected arrival; one purchase can have many parcels and a parcel can hold several purchases. | Given two purchases in one parcel, when parcel costs are allocated, then costs allocate across both by the configured basis. |
| PUR-005 | [A] | Inbound costs (freight, insurance, duty, surtax, clearing, handling, bank charges) are typed and allocated by value, weight, volume or quantity per type, with exact conservation. | Given inbound costs summing to 100,000 over lines 3,3,3, when allocated, then allocations sum to exactly 100,000. |
| PUR-006 | [A] | Landed cost is finalised only after the parcel is cleared and the last cost line is entered; finalising publishes landed_cost.finalised and sets unitCost on the batch. | Given a cleared parcel with all costs, when finalised, then each batch line has a unit cost and the event carries totals. |
| PUR-007 | [A] | Receipts without a purchase (unplanned) are allowed; unknown items stay in QC until identified (BR-PUR-001). | Given a parcel containing an unidentified bag, when received without a purchase, then it is placed in IN_QC with a placeholder and cannot be sold. |
| PUR-008 | [A] | Claims (wrong item, short shipment, damage) can be opened against a purchase line with evidence and an expected remedy; claim outcomes feed inventory write-offs or credits. | Given a short shipment of 2 units, when a claim is opened, then the expected quantity is reduced in the receiving view. |
| PUR-009 | [A] | Weighted average cost is recalculated on batch acceptance, with rounding differences posted to the configured account. | Given 10 units at 100, when 10 units are received and accepted at 110, then weighted average cost is 105. |
| PUR-010 | [A] | Anything that sets a price below landed cost needs approval (BR-PRC-004); purchasing exposes the current unit cost to pricing through the facade. | Given a unit cost exposed by purchasing, when pricing sets a price below cost, then pricing receives the cost and requires approval. |
| PUR-011 | [B] | Reorder suggestions from sell-through and open purchases. | Given a size with 5 units left and fast sell-through, then it appears on the suggestions list. |
| PUR-012 | [E] | A daily job writes a demand forecast per variant and horizon from sales history corrected for stock-out days, with the model version and run id; a variant with fewer than FORECAST_MIN_HISTORY_DAYS of history gets no forecast. | Given a variant with 30 days of history and a minimum of 90, when the job runs, then no forecast row is written for it. |
| PUR-013 | [E] | Purchase suggestions combine forecasts, open purchases, stock and landed-cost lead time; a suggestion never creates a purchase and is dismissable with a reason (extends PUR-011). | Given forecast demand above stock plus open purchases, when suggestions are listed, then the variant appears with a suggested quantity and a reason; no purchase exists until staff create one. |
| PUR-014 | [E] | A new forecast model version is activated only when its weighted absolute percentage error on a held-out period is no worse than the active version; every run stores its backtest result. | Given a candidate whose error is higher than the active model, when activation is requested, then it is refused and the active model stays. |

## State machines
See ../../architecture/STATE_MACHINES.md for this module's machines. Transitions not listed are illegal.

## Out of scope for the current stage
Everything tagged with a later stage. Keep the interfaces compatible; do not build it.
