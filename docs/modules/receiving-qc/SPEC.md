# Receiving and quality control — specification

## Purpose
Receive parcels, count and inspect goods against a sampling plan, measure garments, record defects, decide batch outcomes, and release only accepted stock to sale.

## Source of knowledge and reference study
No project covers apparel QC. Specified from the Volume 5 revised research and standard acceptance-sampling practice (sampling plans by lot size and defect class).

## Ethiopia notes
Items arrive without supplier data feeds; counts and measurements are done by hand in the warehouse app. Photos of defects are taken on a phone. Concessions (selling with a disclosed imperfection) are shown to customers as B-grade and must respect the consumer-protection disclosure rules in docs/ethiopia/CONSUMER_PROTECTION_ET.md.

## Data, events, permissions
Tables: receiving_qc.receipts, receipt_lines, stock_batches, inspections, inspection_measurements, inspection_defects, nonconformances, sampling_plans.
Publishes: receipt.created, batch.accepted, batch.rejected, nonconformance.opened. Consumes: purchase.received, scan.recorded.
Permissions: qc.receive, qc.inspect, qc.concession.approve. Configuration: QC_DEFAULT_SAMPLING_PLAN, CONCESSION_APPROVAL_THRESHOLD_MINOR. Errors: QC_BATCH_NOT_ACCEPTED, STATE_INVALID_TRANSITION, APPROVAL_REQUIRED.
Business rules: BR-QC-001, BR-QC-002, BR-PUR-001 (../../product/BUSINESS_RULES.md).

## Requirements
Requirement IDs are `QC-NNN`. Stage tag shows when to implement. Acceptance criteria are Given/When/Then and become tests first. First drafts: refine at the start of the stage that implements them.

| ID | Stage | Requirement | Acceptance |
|---|---|---|---|
| QC-001 | [A] | A receipt records the parcel, who counted, counted quantity per item and discrepancies against the expected quantity. | Given expected quantity 10, when 8 units are counted on receipt, then a discrepancy of 2 is recorded and offered as a purchase claim. |
| QC-002 | [A] | Received units create a stock batch in IN_QC and an inventory RECEIVE movement into the inQc bucket. | Given a receipt of 8 units, when recorded, then inQc increases by 8 and available is unchanged. |
| QC-003 | [A] | Sampling plans define sample size and accept/reject numbers by lot-size band and defect class (critical, major, minor); the inspector sees the sample size, not the plan numbers, until the result is entered. | Given lot size 150 and sampling plan X, when inspection starts, then the required sample size is shown without plan accept/reject numbers. |
| QC-004 | [A] | Inspection records per-sample measurements (garment measurements in cm for each size, per the size chart basis), defects with class and photo, and a pass/fail per sample. | Given a size chart, when a sample has chest 3 cm under the chart, then a measurement defect is recorded. |
| QC-005 | [A] | The batch decision is derived from the plan: ACCEPTED, REWORK, REJECTED or HOLD; ACCEPTED_WITH_CONCESSION requires a disclosed defect text and, above the threshold value, a second approver. | Given a sampling plan, when major defects exceed the accept number, then the system proposes REJECTED. |
| QC-006 | [A] | Accepting a batch moves stock to available (QC_ACCEPT), writes verified garmentMeasurements to the size, and publishes batch.accepted; rejection moves to quarantine with a nonconformance. | Given an IN_QC batch, when the batch is accepted, then available increases and the colour's activation gate sees an accepted batch. |
| QC-007 | [A] | A concession batch is sold only as B-grade with the disclosure text shown on the product page and in the order. | Given a concession batch, when accepted, then products from it carry the disclosure and sit in the bGrade bucket. |
| QC-008 | [A] | Nonconformances track cause, owner, corrective action and link to a purchase claim; they close only with a note. | Given an open nonconformance, when closed without a note, then VALIDATION_FAILED. |
| QC-009 | [A] | Offline tolerance: inspection entries sync later using client-generated ids; replays are idempotent. | Given an offline inspection entry, when the same inspection entry is synced twice, then one record exists. |
| QC-010 | [A] | Activation gate: catalogue may activate a colour only if it has an accepted batch, approved real photos, verified measurements and a reviewed record (STATE_MACHINES.md section 11). | Given a colour with no accepted batch, when catalogue activation is requested, then it returns QC_BATCH_NOT_ACCEPTED. |
| QC-011 | [B] | Supplier scorecards from defect rates by purchase seller. | Given 3 batches from one seller, then defect rate and rework rate are reported. |

## State machines
See ../../architecture/STATE_MACHINES.md for this module's machines. Transitions not listed are illegal.

## Out of scope for the current stage
Everything tagged with a later stage. Keep the interfaces compatible; do not build it.
