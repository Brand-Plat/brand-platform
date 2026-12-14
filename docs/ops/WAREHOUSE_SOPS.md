# Warehouse and product-data standard operating procedures

First drafts for the Addis Ababa warehouse (one site). They describe what people do; the warehouse app screens in docs/ux/WAREHOUSE_SCREENS.md are the tools. Each SOP is trial-run with real goods before launch and revised; thresholds in brackets are configuration, not law. Every step that changes stock is a scan or an entry in the app, never a paper note that is typed later.

## SOP-01 Receive a parcel
Who: receiver. Before: purchase and parcel record exist (or choose "unplanned").
1. Check the outer package for damage; photograph damage before opening.
2. Scan the parcel code (or create an unplanned receipt). Open in a clear area.
3. Count units per line without seeing the expected number (blind count). Enter counts.
4. Set aside unidentified items in a labelled QC bin; they stay in QC until identified (BR-PUR-001).
5. Submit. Short or over counts create a discrepancy; a supervisor decides on a purchase claim.
6. Goods go to the QC area. Nothing goes to selling bins from here.
Records: receipt, photos, discrepancy list. Exceptions: no matching purchase, wrong item, damaged outer box.

## SOP-02 Inspect a batch
Who: inspector (trained). The app shows the sample size for the lot; do not look up the accept numbers beforehand.
1. Draw the sample at random across cartons and sizes.
2. For each sample: check against the product record (colour, label, material), measure against the size chart (flat or garment measure as the chart says), check stitching, zips, prints, smell, stains, functionality.
3. Record defects by class (critical, major, minor) with a photo.
4. Submit. The app proposes a decision; accepted goes to putaway; rework goes to a rework bin; rejected goes to quarantine with a nonconformance.
5. Concession (sell with a disclosed imperfection) needs a written disclosure and, above the threshold [CONCESSION_APPROVAL_THRESHOLD_MINOR], a second approver.
Records: inspection, measurements, defects, decision. Exceptions: wrong sizing across the lot, safety concerns (for example sharp parts), suspected counterfeit.

## SOP-03 Photograph a product
Who: photographer (phone camera). The platform records provenance; AI clean-up is done outside it and the original is kept.
1. Prepare: steam or press, remove tags, plain background and consistent light.
2. Shoot the required shots [IMAGE_REQUIRED_SHOTS]: front, back, detail, and on-model or flat as configured; minimum short side [IMAGE_MIN_SHORT_SIDE_PX].
3. Upload originals with capture source; upload edited versions marked edited and linked to the original.
4. A different person approves edited images. Approved shots trigger media.ready.
Never: stock or supplier photos presented as ours, images showing minors, images with identifiable bystanders.

## SOP-04 Put away
1. Scan the bin label, then each item (or the carton label) to move accepted stock to selling bins.
2. Unknown bin or item: stop and tell the supervisor; do not guess.
3. Keep sizes of a colour together; leave labels visible.

## SOP-05 Pick
1. Take the next task from the list (the app locks it to you).
2. Walk to the bin; scan the item for each line; the app counts. Wrong item: the app refuses.
3. If the item is missing or damaged, press short-pick and choose the reason; do not substitute.
4. Place picked items in the tote for this order only.

## SOP-06 Pack and hand over
1. Scan every item again in the packing area; the app confirms the order is complete.
2. Check the quality of each item one last time (cleanliness, tags, folding); use required packaging and the packing slip.
3. Print and attach the parcel label; seal; scan the parcel into the handover list.
4. At handover to the delivery partner, scan each parcel and count with the partner; both sign. Only then does the line become shipped.
Exceptions: label printer down (hold parcels; do not handwrite labels), damaged item found (return to QC, replace from stock or short-pick).

## SOP-07 Returns intake and inspection
1. Scan the return parcel; open the return case.
2. Inspect: original condition, tags, hygiene items per policy, damage not caused in transit.
3. Grade A (as new), B (minor wear, sells as B-grade), C (needs cleaning), D (write-off). Photograph B, C, D with reason.
4. The app moves stock by grade: A available, B bGrade, C to cleaning then A or B, D to write-off (approval). Refund proceeds per the returns rules.
Never refund or restock by memory: the case and scan are the record.

## SOP-08 Cycle count
1. A supervisor schedules counts (fast movers weekly, others monthly).
2. Counter counts blind by location and submits.
3. Variance above threshold: recount by a different person; then a supervisor approves the adjustment with a reason code.

## SOP-09 Creator sample loans
1. Scan the item out to the creator loan; record due date [SAMPLE_LOAN_DUE_DAYS]. 2. On return, inspect like SOP-07 and restock or write off. 3. Overdue loans appear on the supervisor board.

## SOP-10 Damage, loss and security
Report immediately in the app; do not discard; quarantine; photograph. Keys and access: two-person rule for the stock room after hours. Incidents with personal data (a lost parcel label list) follow the breach runbook.

## SOP-11 Power or network loss
Continue scanning offline; keep a pending count visible; never re-scan to fix sync; finish the shift; supervisor reviews the exception list after sync (docs/ops/runbooks/power-or-provider-outage.md).

## Training and sign-off
Each procedure has a short practical test; staff are signed off per SOP before working alone; the supervisor keeps a skills record (names only, no personal data in the platform).
