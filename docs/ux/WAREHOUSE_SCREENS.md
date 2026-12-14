# Warehouse app screen and flow inventory

Functional inventory for `apps/warehouse`: an offline-tolerant web app for Android phones and handheld scanners. Visual design is separate. Principles: large touch targets, one action per screen, high contrast, English only with simple words, sound and vibration feedback on every scan, works with no connection, never loses a scan.

Offline model: the app caches the task list and the item list for its tasks in IndexedDB, stores every scan with a client-generated scan id, device id and client time, shows the number of pending scans at all times, and syncs in order when a connection returns. The server is the source of truth: the first valid scan wins and conflicts are shown as exceptions, never silently dropped (WHS-004, WHS-005). Scans older than WAREHOUSE_SCAN_SYNC_MAX_AGE_HOURS go to supervisor review.

| ID | Screen | Role / permission | Actions | States | Requirements | Stage |
|---|---|---|---|---|---|---|
| WA-001 | Sign in | any warehouse role | Staff code or phone OTP, device bound | offline sign-in with cached session until expiry | IDN-* | A |
| WA-002 | Task list | warehouse.pick, warehouse.pack, warehouse.count, warehouse.admin | See open tasks, take next task (locked), resume | no tasks, pending scans banner | WHS-001, WHS-009 | A |
| WA-003 | Receive parcel | qc.receive | Scan or pick parcel, count items per line (blind), note discrepancies, photo | over/short count | QC-001..002, WHS-006 | A |
| WA-004 | Inspect sample | qc.inspect | Show sample size, enter measurements and defects, photos, pass/fail per sample | offline entry replay | QC-003..004, QC-009 | A |
| WA-005 | Put away | warehouse.pick | Scan item and bin, confirm move | unknown bin, unknown item | INV-005 | A |
| WA-006 | Pick | warehouse.pick | Scan item for each line, quantity increments, short-pick button | wrong item, already picked, order cancelled | WHS-002, WHS-005, WHS-007 | A |
| WA-007 | Pack | warehouse.pack | Scan all items, check slip, print parcel label, close | item missing, reprint label | WHS-003 | A |
| WA-008 | Handover | warehouse.pack | Scan parcels to the delivery partner, signature or count | parcel not packed | WHS-008, DEL-* | A |
| WA-009 | Cycle count | warehouse.count | Blind count by location, submit, recount on variance | variance above threshold | INV-007 | A |
| WA-010 | Returns intake | warehouse.pick | Scan return parcel, open inspection task | unknown return | RET-* | A |
| WA-011 | Returns inspection | returns.inspect | Grade A, B, C, D with photos and reasons | needs approval for write-off | INV-010, RET-* | A |
| WA-012 | Exceptions | warehouse.pick | Report damaged, missing, wrong item with reason code and photo | supervisor notified | WHS-007 | A |
| WA-013 | Sample loans | warehouse.admin | Loan out and in for creator samples | overdue | INV-008 | A |
| WA-014 | Sync status | any | Pending scans, last sync, retry, export diagnostics (no personal data) | stuck scans | WHS-004 | A |
| WA-015 | Wave and batch pick | warehouse.pick | Group picks by zone | — | WHS-010 | B |

## Hardware assumptions (to confirm in X-items)
Android phones with camera scanning as the baseline; optional Bluetooth or USB handheld scanners; one thermal label printer; barcodes Code 128 for locations and parcels, EAN-13 or internal SKU labels for items; labels printed from the server as PDF or ZPL (decision when the printer is chosen). No RFID.

## Failure behaviour (each is a test)
No network for a full shift; battery death mid-scan; two devices scanning the same item; clock wrong on device; app updated while scans are pending (queue must survive); server rejects a scan after an order was cancelled; duplicate sync after timeout.
