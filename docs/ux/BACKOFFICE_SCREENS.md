# Back-office screen and flow inventory

Functional inventory, not visual design. Every screen lists the permission that opens it, its main actions, the states it must handle, the requirement IDs it exercises and its stage. The back-office is undesigned; this file is the brief for that design. Build order follows stage tags. Stage 0 has no screens: staff work goes through the API and the staff command-line tool (T0-092, decision E5). States every screen handles: loading, empty, error (problem+json with trace id), forbidden, stale data (version conflict), and pending approval.

Common rules: English-only; Ethiopic text accepted in text fields; times shown 24-hour or AM/PM in Africa/Addis_Ababa, stored UTC; money shown as whole birr unless santim exist; personal data masked until revealed with a reason (support.pii.reveal); every state-changing action shows who and when; destructive or money-moving actions use maker-checker (permissions approvals); keyboard-first tables with saved filters; staff sessions follow STAFF_SESSION_HOURS and require MFA.

| ID | Screen | Opens with permission | Main actions and data | Key states | Requirements | Stage |
|---|---|---|---|---|---|---|
| BO-001 | Sign in and MFA | (public) | Staff OTP/MFA, device trust, session list | locked, expired, new device | IDN-* | A |
| BO-002 | Dashboard | any staff role | Orders today, pending payments (UNKNOWN count), fiscal queue, low stock, open cases, review queue | partial data | ORD, PAY, FIS, INV | A |
| BO-003 | Orders list and detail | orders.view | Filter by status, line status, date; order timeline from order_events; payments and refunds; delivery; invoice | cancelled, partially shipped | ORD-* | A |
| BO-004 | Order actions | orders.intervene, orders.refund.request | Cancel, request refund (creates approval), add note, resend notification | approval pending | ORD, PAY, NTF | A |
| BO-005 | Approvals inbox | any approver role | Pending approvals with payload and hash, approve or reject using the action's approve permission, never own requests | self-approval blocked, expired | PRM-* | A |
| BO-006 | Payments and reconciliation | finance.view, finance.payment.match | Intents by state, UNKNOWN resolution, provider events, late-success handling, daily reconciliation report | mismatch, duplicate event | PAY-* | A / B |
| BO-007 | Refunds | finance.view, orders.refund.request, orders.refund.approve | Refund list, manual-required queue, mark manually refunded with evidence | provider cannot refund | PAY-*, RFD rules | A |
| BO-008 | Catalogue: models and colours | catalogue.edit | Create model, colours, sizes, attributes, size charts, origin class; draft/ready/active/hidden/retired | missing required data blocks activation | CAT-*, QC-010, MED-006 | A |
| BO-009 | Catalogue activation checklist | catalogue.activate | Accepted batch, approved photos, verified measurements, origin known, price set; activate or list blockers | each blocker named | QC-010, BR-LOC-001 | A |
| BO-010 | Bulk import and export | catalogue.edit | CSV template, dry run with row errors, apply | partial failure report | CAT-* | A |
| BO-011 | Media library | media.upload, media.approve | Upload, provenance, edited flag, shots per colour, approve | resolution too low, missing provenance | MED-001..008 | A |
| BO-012 | Pricing | pricing.edit | Prices with validity windows, compare-at rules, below-cost approval | overlap rejected | PRC-*, PRO-006 | A |
| BO-013 | Promotions and codes | promotions.manage, promotions.approve | Create, schedule, scope, limits, usage, creator codes | below margin needs approval | PRO-* | A |
| BO-014 | Purchases | purchasing.manage, purchasing.claim | Purchase log, lines, attachments, status, exchange rate, claims | disputed, cancelled | PUR-* | A |
| BO-015 | Inbound parcels and landed cost | purchasing.cost.finalise | Parcels, cost lines, allocation basis, finalise | not cleared, unallocated cost | PUR-004..006 | A |
| BO-016 | Receiving and QC | qc.receive, qc.inspect, qc.concession.approve | Receipts, discrepancies, inspections, defects, decisions, concessions, nonconformances | needs second approver | QC-* | A |
| BO-017 | Inventory | inventory.adjust, inventory.writeoff.approve | Stock by size and location and bucket, movements, adjustments with reason, counts, loans | approval required, count variance | INV-* | A |
| BO-018 | Warehouse tasks (supervisor) | warehouse.admin | Task board, exceptions, assignment, scan log | stale offline sync | WHS-* | A |
| BO-019 | Delivery | delivery.manage | Shipments, partner status, failed attempts, delivery code override with reason | lost, damaged | DEL-* | A |
| BO-020 | Returns | returns.manage | Return cases, inspection grade, disposition, refund trigger | window closed, denied | RET-* | A |
| BO-021 | Invoices and fiscal queue | finance.fiscal | Documents, fiscal state, queue, retry, credit notes | rejected, pending registration | FIS-* | A |
| BO-022 | Ledger and periods | finance.view, finance.period.lock, finance.export | Journal entries, trial balance, periods, exports | period closed | LED-* | A |
| BO-023 | Creators | creators.manage | Profiles, contracts, licences, status | licence expired | CRT-001..002 | A |
| BO-024 | Looks editor | creators.look.edit, creators.look.publish | Assemble look from photos and exact items, disclosure label, submit, creator approval record, publish | no purchasable item, hidden automatically | CRT-003..009 | A |
| BO-025 | Attribution and codes report | attribution.view | Touches, attributed orders by creator and look | small group suppressed | ATT-001..006 | A |
| BO-026 | Commissions and payouts | finance.payout.approve | Entries, holds, statements, payout batches (maker-checker) | reversed, clawback | ATT-007..011 | B |
| BO-027 | Content editor | content.edit, content.publish | Pages, blocks, versions, preview, schedule | scheduled, preview expired | CNT-* | A |
| BO-028 | Search tuning | search.synonyms.edit | Synonyms, zero-result queries, judged query set results | regression | SRC-004, 008, 009 | A |
| BO-029 | Notifications | notifications.template.edit, notifications.log.view | Templates, versions, delivery log (hashed destinations), consents | segment count warning | NTF-* | A |
| BO-030 | Support cases | support.case, support.view_as, support.pii.reveal | Case list, SLA clock, notes, macros, linked order, view-as, reveal | holiday clock, legal hold | SUP-* | A |
| BO-031 | Risk review queue | risk.review | Held orders with rule explanation, approve, reject, request info | SLA breach | RSK-* | A |
| BO-032 | Privacy requests | support.pii.reveal | Requests, verification, holds, erasure execution (approval) | hold blocks erasure | IDN-*, PRV-* | A |
| BO-033 | Roles and staff | admin.roles, admin.staff | Roles, permissions, assignments, scope, audit view | self-escalation blocked | PRM-* | A |
| BO-034 | Configuration and flags | admin.config | Config values, feature flags, app version gate; change audit | sensitive values masked | CFG-* | A |
| BO-035 | Gift cards and store credit | storedvalue.view, storedvalue.void | Cards, entries, voids, adjustments (approval) | locked, expired | SVL-* | B |
| BO-036 | Analytics views | analytics.view | Funnel, search quality, stock-outs, delivery times, return reasons | no personal data | ANL-007 | A |
| BO-037 | Audit log viewer | audit.view | Filter by actor, entity, time; before and after | partition boundaries | PRM-004 | A |
| BO-038 | Risk rules and dry runs | risk.rules.edit | Rules and versions, dry run against labelled decisions, activation with second approver | draft, dry run running, approval required | RSK-001, RSK-002, RSK-006 | A |
| BO-039 | Creator contracts and verification | creators.manage | Draft and activate contracts (approval), identity and tax verification decisions | payout blocked until VERIFIED | CRT-002, CRT-011 | A / B |
| BO-040 | Statements, payout batches and withholding rules | creators.manage, finance.rules.edit, finance.payout.approve | Statements, build payout batch, approve, withholding rule versions | partial payout, hold not elapsed | ATT-010, ATT-011 | B |
| BO-041 | Review moderation | reviews.moderate | Queue of new, edited and reported reviews, publish or reject with reason | empty queue, reported after publish | REV-003, REV-005, REV-006 | C |
| BO-042 | Consent linking | identity.consent.link | Request linking of an anonymous visit token to an account, approval, audit | approval pending, self-approval blocked | IDN-012 | C |
| BO-043 | Creator tiers and look-ranking rules | creators.manage | Tier definitions, creator tier progress, ranking-penalty rules (approval) | approval required | CRT-013, CRT-016 | D |
| BO-044 | Look imports | creators.manage | Upload CSV, dry run, row errors, apply | row errors, duplicate file | CRT-015 | D |
| BO-045 | Campaigns | content.edit | Create campaign, attach slots, promotions and looks, schedule, performance | referenced promotion ends early | CNT-011, CNT-012, ATT-012 | D |
| BO-046 | Forecasts and purchase suggestions | purchasing.manage | Forecast runs, backtest error, suggestions, dismiss with reason | model worse than active | PUR-012, PUR-013, PUR-014 | E |
| BO-047 | Stock locations and transfers | inventory.adjust, warehouse.admin | Locations, transfers, in-transit view, receipt exceptions | mismatch on receipt | INV-012, INV-013, WHS-011, WHS-012 | E |
| BO-048 | Archive and restore | archive.view, archive.restore | Manifests, checksum state, read-only restore with reason | corrupted archive | ANL-009 | E |
| BO-049 | Sites and switchover | resilience.view, resilience.switchover | Replication lag, drill records, planned switchover (approval, reason) | lag above threshold | CFG-006, CFG-007, CFG-008 | E |
| BO-050 | Loyalty and corporate gift cards | storedvalue.adjust | Programme versions (approval), points entries, corporate orders | payment not confirmed | SVL-012, SVL-013 | E |

## Contract-to-screen coverage
Routes in `docs/api/contracts/` that reuse an existing screen: media (BO-011), promotions (BO-013), notifications templates, preferences wordings and delivery search (BO-029), risk decisions and review queue (BO-031), attribution reports and creator codes (BO-025), returns queue and inspections (BO-020), gift-card lookup, ledger, void and adjust (BO-035), commission entries and adjustments (BO-026). Customer routes have no back-office screen.

## Key flows (each becomes an end-to-end test)
1. **Receive to sellable:** purchase logged → parcel arrives → receipt and count → inspection → batch accepted → photos approved → catalogue checklist green → price set → activate → appears in search.
2. **Order to delivered:** order placed → payment succeeds → approved → pick task → pick and pack scans → handover scan → delivery partner updates → delivery code confirmed → invoice registered.
3. **Return to refund:** return requested → approved → received → inspected (grade) → stock disposition → refund (automatic or approval) → credit note.
4. **UNKNOWN payment:** deadline passes with no provider answer → UNKNOWN → stock held to the limit → lookup finds it paid and the order is approved, finds it unpaid and the order expires at once, or the hold runs out and the order expires → late success handled.
5. **Look publishing:** assemble look → licence and label → creator approval recorded → publish → hides automatically when items sell out.
6. **Payout cycle [B]:** accrual → hold → statement → payout batch → second person approves → payment → ledger.
