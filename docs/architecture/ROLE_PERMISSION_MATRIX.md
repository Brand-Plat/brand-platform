# Role-permission matrix

Seed roles and the permissions each one holds, for the first migration of `permissions.roles`, `permissions.permissions` and `permissions.role_permissions`. Roles and links are data and can be edited by `admin.roles` (with approval); this file is the starting point and the reference the tests compare against. The same content as SQL is in `docs/architecture/sql/seed_roles_permissions.sql`; `tools/check_roles.py` fails when the two, the module specs and the route contracts disagree.

## Contents

- [Principles](#principles)
- [Roles](#roles)
- [Matrix](#matrix)
- [Permission descriptions](#permission-descriptions)
- [Permission ownership and surface references](#permission-ownership-and-surface-references)
- [Change policy and ownership](#change-policy-and-ownership)
- [Not decided here](#not-decided-here)

## Principles
- **Least privilege.** A role gets only what its daily work needs. Roles are additive; a person with two roles holds both.
- **Maker and checker are different people, always.** The database refuses an approval decided by its requester (`permissions.approvals`), so a role may hold both the request and the approve permission (OWNER, ADMIN, SUPPORT_LEAD) without allowing self-approval. Roles that only make (WAREHOUSE_SUPERVISOR for adjustments, CREATOR_MANAGER for payout batches) are kept away from the approve side on purpose.
- **Money out needs finance.** Payout approval, withholding rules, period lock, fiscal operations and stored-value adjustment are held by FINANCE and OWNER only. ADMIN does not hold them.
- **OWNER holds every permission.** The owner is a solo founder who also acts as every role; day-to-day work should use a narrower role and the OWNER login stays for break-glass (MFA, VPN, audited).
- **Floor staff hold nothing sensitive.** PICKER_PACKER holds `warehouse.pick`, `warehouse.pack`, `warehouse.count` and `orders.view` only.
- **Customer data.** `support.pii.reveal` is held by SUPPORT_LEAD and OWNER only; SUPPORT_AGENT sees masked fields. No role holds a database-level grant to the vault.
- **New permission = new row here.** A permission used in a module spec or route contract and absent from this file fails `tools/check_roles.py`.

## Roles
| Role | Who | Typical scope |
|---|---|---|
| OWNER | Founder | Everything, break-glass |
| ADMIN | Trusted operations lead | Broad operations and configuration; not money-out, period, fiscal or withholding actions, role changes, PII reveal, floor scanner tasks, archive restore or switchover |
| FINANCE | Bookkeeper or accountant | Ledger, payments, fiscal invoices, payouts, promotions approval, stored value |
| CATALOGUE_EDITOR | Catalogue and photo staff | Products, media, search, content drafts |
| MERCHANDISER | Merchandiser and buyer | Pricing, promotions, purchasing, looks, content, review moderation |
| CREATOR_MANAGER | Creator partnerships | Creators, contracts, looks, attribution reports |
| WAREHOUSE_SUPERVISOR | Warehouse lead | Warehouse tasks, adjustments (request), receiving, returns inspection, delivery |
| PICKER_PACKER | Floor staff | Pick, pack and count tasks on the scanner |
| RECEIVER_QC | Receiving and QC | Receipts, inspections, returns inspection, media upload |
| SUPPORT_AGENT | Support | Cases, view-as, refund and return requests |
| SUPPORT_LEAD | Support lead | Agent rights plus approvals, PII reveal, moderation, consent linking |

## Matrix
`●` means the role holds the permission. Stage is when the permission first has an effect.

| Permission | Stage | OWNER | ADMIN | FINANCE | CATALOGUE_EDITOR | MERCHANDISER | CREATOR_MANAGER | WAREHOUSE_SUPERVISOR | PICKER_PACKER | RECEIVER_QC | SUPPORT_AGENT | SUPPORT_LEAD |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `admin.config` | [0] | ● | ● |  |  |  |  |  |  |  |  |  |
| `admin.roles` | [0] | ● |  |  |  |  |  |  |  |  |  |  |
| `admin.staff` | [0] | ● | ● |  |  |  |  |  |  |  |  |  |
| `analytics.view` | [A] | ● | ● | ● |  | ● | ● |  |  |  |  | ● |
| `archive.restore` | [E] | ● |  |  |  |  |  |  |  |  |  |  |
| `archive.view` | [E] | ● | ● |  |  |  |  |  |  |  |  |  |
| `attribution.view` | [A] | ● | ● | ● |  | ● | ● |  |  |  |  |  |
| `audit.view` | [0] | ● | ● | ● |  |  |  |  |  |  |  |  |
| `catalogue.activate` | [0] | ● | ● |  | ● |  |  |  |  |  |  |  |
| `catalogue.edit` | [0] | ● | ● |  | ● | ● |  |  |  |  |  |  |
| `content.edit` | [A] | ● | ● |  | ● | ● |  |  |  |  |  |  |
| `content.publish` | [A] | ● | ● |  |  | ● |  |  |  |  |  |  |
| `creators.look.edit` | [A] | ● | ● |  |  | ● | ● |  |  |  |  |  |
| `creators.look.publish` | [A] | ● | ● |  |  |  | ● |  |  |  |  |  |
| `creators.manage` | [A] | ● | ● |  |  |  | ● |  |  |  |  |  |
| `delivery.manage` | [0] | ● | ● |  |  |  |  | ● |  |  |  | ● |
| `finance.export` | [A] | ● |  | ● |  |  |  |  |  |  |  |  |
| `finance.fiscal` | [0] | ● |  | ● |  |  |  |  |  |  |  |  |
| `finance.payment.match` | [A] | ● |  | ● |  |  |  |  |  |  |  | ● |
| `finance.payout.approve` | [B] | ● |  | ● |  |  |  |  |  |  |  |  |
| `finance.period.lock` | [A] | ● |  | ● |  |  |  |  |  |  |  |  |
| `finance.rules.edit` | [B] | ● |  | ● |  |  |  |  |  |  |  |  |
| `finance.view` | [0] | ● | ● | ● |  |  |  |  |  |  |  |  |
| `identity.consent.link` | [C] | ● | ● |  |  |  |  |  |  |  |  | ● |
| `inventory.adjust` | [0] | ● | ● |  |  |  |  | ● |  |  |  |  |
| `inventory.writeoff.approve` | [0] | ● | ● | ● |  |  |  |  |  |  |  |  |
| `media.approve` | [A] | ● | ● |  | ● | ● |  |  |  |  |  |  |
| `media.upload` | [A] | ● | ● |  | ● | ● | ● |  |  | ● |  |  |
| `notifications.log.view` | [A] | ● | ● |  |  |  |  |  |  |  | ● | ● |
| `notifications.template.edit` | [A] | ● | ● |  |  |  |  |  |  |  |  | ● |
| `orders.intervene` | [0] | ● | ● |  |  |  |  | ● |  |  |  | ● |
| `orders.refund.approve` | [0] | ● | ● | ● |  |  |  |  |  |  |  | ● |
| `orders.refund.request` | [0] | ● | ● |  |  |  |  |  |  |  | ● | ● |
| `orders.view` | [0] | ● | ● | ● |  |  |  | ● | ● |  | ● | ● |
| `pricing.edit` | [0] | ● | ● |  |  | ● |  |  |  |  |  |  |
| `promotions.approve` | [A] | ● | ● | ● |  |  |  |  |  |  |  |  |
| `promotions.manage` | [A] | ● | ● |  |  | ● |  |  |  |  |  |  |
| `purchasing.claim` | [A] | ● | ● |  |  | ● |  |  |  | ● |  |  |
| `purchasing.cost.finalise` | [A] | ● |  | ● |  |  |  |  |  |  |  |  |
| `purchasing.manage` | [A] | ● | ● |  |  | ● |  |  |  |  |  |  |
| `qc.concession.approve` | [A] | ● | ● |  |  |  |  |  |  |  |  |  |
| `qc.inspect` | [A] | ● | ● |  |  |  |  | ● |  | ● |  |  |
| `qc.receive` | [A] | ● | ● |  |  |  |  | ● |  | ● |  |  |
| `resilience.switchover` | [E] | ● |  |  |  |  |  |  |  |  |  |  |
| `resilience.view` | [E] | ● | ● |  |  |  |  |  |  |  |  |  |
| `returns.inspect` | [A] | ● | ● |  |  |  |  | ● |  | ● |  |  |
| `returns.manage` | [A] | ● | ● |  |  |  |  |  |  |  | ● | ● |
| `reviews.moderate` | [C] | ● | ● |  |  | ● |  |  |  |  |  | ● |
| `risk.review` | [A] | ● | ● | ● |  |  |  |  |  |  |  | ● |
| `risk.rules.edit` | [A] | ● | ● |  |  |  |  |  |  |  |  |  |
| `search.reindex` | [A] | ● | ● |  | ● |  |  |  |  |  |  |  |
| `search.synonyms.edit` | [A] | ● | ● |  | ● | ● |  |  |  |  |  |  |
| `storedvalue.adjust` | [B] | ● |  | ● |  |  |  |  |  |  |  |  |
| `storedvalue.view` | [B] | ● | ● | ● |  |  |  |  |  |  |  | ● |
| `storedvalue.void` | [B] | ● | ● | ● |  |  |  |  |  |  |  | ● |
| `support.case` | [A] | ● | ● |  |  |  |  |  |  |  | ● | ● |
| `support.pii.reveal` | [A] | ● |  |  |  |  |  |  |  |  |  | ● |
| `support.view_as` | [A] | ● | ● |  |  |  |  |  |  |  | ● | ● |
| `warehouse.admin` | [A] | ● | ● |  |  |  |  | ● |  |  |  |  |
| `warehouse.count` | [A] | ● |  |  |  |  |  | ● | ● | ● |  |  |
| `warehouse.pack` | [A] | ● |  |  |  |  |  | ● | ● |  |  |  |
| `warehouse.pick` | [A] | ● |  |  |  |  |  | ● | ● |  |  |  |

## Permission descriptions
| Permission | Meaning |
|---|---|
| `admin.config` | Change configuration values and feature flags |
| `admin.roles` | Create roles and change role-permission links (needs approval) |
| `admin.staff` | Create, disable and assign staff accounts |
| `analytics.view` | Read dashboards and aggregated analytics (no personal data) |
| `archive.restore` | Request a read-only restore of archived analytics data |
| `archive.view` | See archive manifests |
| `attribution.view` | Read attribution and commission reports |
| `audit.view` | Read the audit log |
| `catalogue.activate` | Activate a colour once the gate passes |
| `catalogue.edit` | Edit products, colours, sizes and attributes |
| `content.edit` | Edit page and block drafts |
| `content.publish` | Approve and publish content versions (not the author) |
| `creators.look.edit` | Create and edit looks |
| `creators.look.publish` | Publish and unpublish looks |
| `creators.manage` | Manage creators, contracts, licences, codes and tiers |
| `delivery.manage` | Manage zones, partners and delivery exceptions |
| `finance.export` | Export accounting data |
| `finance.fiscal` | Operate fiscal invoicing and credit notes |
| `finance.payment.match` | Match bank transfers, import provider settlements and resolve reconciliation exceptions |
| `finance.payout.approve` | Approve payout batches (not the maker) |
| `finance.period.lock` | Lock and unlock accounting periods |
| `finance.rules.edit` | Edit withholding and commission rules (needs approval) |
| `finance.view` | Read ledger, payments and finance reports |
| `identity.consent.link` | Request or approve linking an anonymous visit to an account |
| `inventory.adjust` | Request stock adjustments |
| `inventory.writeoff.approve` | Approve stock write-offs and large adjustments |
| `media.approve` | Approve media assets (not the uploader for edited assets) |
| `media.upload` | Upload media assets |
| `notifications.log.view` | Read the notification delivery log |
| `notifications.template.edit` | Edit notification templates (needs approval) |
| `orders.intervene` | Cancel, hold or amend an order |
| `orders.refund.approve` | Approve refunds (not the requester) |
| `orders.refund.request` | Request refunds |
| `orders.view` | Read orders |
| `pricing.edit` | Change prices and compare-at prices |
| `promotions.approve` | Approve promotions that need approval |
| `promotions.manage` | Create and edit promotions and codes |
| `purchasing.claim` | Open and update purchase claims |
| `purchasing.cost.finalise` | Finalise landed cost |
| `purchasing.manage` | Create and edit purchases, parcels and inbound costs |
| `qc.concession.approve` | Approve a concession batch above the threshold |
| `qc.inspect` | Record inspections and propose batch decisions |
| `qc.receive` | Record receipts |
| `resilience.switchover` | Approve and run a site switchover |
| `resilience.view` | See site health and drill records |
| `returns.inspect` | Inspect returned items |
| `returns.manage` | Create and decide return cases |
| `reviews.moderate` | Moderate reviews |
| `risk.review` | Work the risk review queue |
| `risk.rules.edit` | Edit risk rules (needs approval) |
| `search.reindex` | Trigger a reindex |
| `search.synonyms.edit` | Edit synonyms |
| `storedvalue.adjust` | Adjust a stored-value balance (needs approval) |
| `storedvalue.view` | Look up gift cards and stored-value ledgers |
| `storedvalue.void` | Void a gift card (needs approval) |
| `support.case` | Work support cases |
| `support.pii.reveal` | Reveal masked personal fields with a reason |
| `support.view_as` | Start a read-only view-as-customer session |
| `warehouse.admin` | Manage warehouse tasks, locations and exceptions |
| `warehouse.count` | Run stock counts |
| `warehouse.pack` | Pack orders |
| `warehouse.pick` | Pick orders |

## Permission ownership and surface references

| Permission | Owning module | Stage | Protection | API operations | UX screens | Non-UI / non-API justification |
|---|---|---|---|---|---|---|
| `admin.config` | `config` | [0] | `standard` | `listFeatureFlags`, `updateFeatureFlag`, `listConfigValues`, `setConfigValue`, `listVatRates`, `createVatRate` | `BO-034` | — |
| `admin.roles` | `permissions` | [0] | `protected (roles)` | `listRoles`, `createRole`, `setRolePermissions`, `listPermissions`, `setStaffRoles` | `BO-033` | — |
| `admin.staff` | `identity` | [0] | `standard` | `listStaffUsers`, `inviteStaffUser`, `updateStaffUser` | `BO-033` | — |
| `analytics.view` | `analytics-events` | [A] | `standard` | `getDashboard` | `BO-036` | — |
| `archive.restore` | `analytics-events` | [E] | `protected (pii)` | `startArchiveRestore` | `BO-048` | — |
| `archive.view` | `analytics-events` | [E] | `standard` | `listArchiveManifests` | `BO-048` | — |
| `attribution.view` | `attribution` | [A] | `standard` | `getAttributionReport` | `BO-025` | — |
| `audit.view` | `permissions` | [0] | `standard` | `listAuditLog` | `BO-037` | — |
| `catalogue.activate` | `catalogue` | [0] | `standard` | `activateProductColour` | `BO-009` | — |
| `catalogue.edit` | `catalogue` | [0] | `standard` | `createProductModel`, `listProductModels`, `getProductModel`, `updateProductModel`, `createProductColour`, `listStaffVariants`, `getStaffVariant`, `updateProductColour`, `createProductSize`, `updateProductSize`, `getActivationChecks`, `transitionProductColour`, `listSizeCharts`, `setSizeChart`, `createCategory`, `updateCategory`, `createCatalogueImport`, `getCatalogueImport` | `BO-008`, `BO-010` | — |
| `content.edit` | `content` | [A] | `standard` | `createPage`, `listStaffPages`, `setPageBlocks`, `createPagePreview`, `listCampaigns`, `createCampaign`, `updateCampaign`, `getCampaignPerformance` | `BO-027`, `BO-045` | — |
| `content.publish` | `content` | [A] | `protected (maker-checker)` | `publishPage`, `setCampaignSlot` | `BO-027` | — |
| `creators.look.edit` | `creators` | [A] | `standard` | `createLook`, `updateLook`, `listStaffLooks`, `recordLookCreatorApproval` | `BO-024` | — |
| `creators.look.publish` | `creators` | [A] | `protected (maker-checker)` | `publishLook` | `BO-024` | — |
| `creators.manage` | `creators` | [A] | `standard` | `listCreatorCodes`, `createCreatorCode`, `updateCreatorCode`, `listCreatorContracts`, `createCreatorContract`, `activateCreatorContract`, `listCreatorVerifications`, `decideCreatorVerification`, `createCommissionAdjustment`, `createPayoutBatch`, `createCreator`, `listStaffCreators`, `updateCreator`, `transitionCreator`, `createContentLicence`, `setCreatorCloset`, `listCreatorTiers`, `createCreatorTier`, `getCreatorTier`, `createLookImport`, `getLookImport`, `listLookRankingRules`, `setLookRankingRule` | `BO-023`, `BO-039`, `BO-040`, `BO-043`, `BO-044` | — |
| `delivery.manage` | `delivery` | [0] | `standard` | `listDeliveries`, `recordDeliveryEvent`, `overrideDeliveryConfirmation`, `listDeliveryZones`, `setDeliveryZone`, `listDeliveryScorecards` | `BO-019` | — |
| `finance.export` | `ledger` | [A] | `protected (money)` | `exportJournals` | `BO-022` | — |
| `finance.fiscal` | `invoicing` | [0] | `protected (fiscal)` | `listFiscalDocuments`, `getFiscalDocument`, `retryFiscalDocument`, `requestFiscalCancellation`, `recordManualFiscalRegistration`, `getFiscalReconciliation` | `BO-021` | — |
| `finance.payment.match` | `payments` | [A] | `protected (money)` | `resolveReconciliationException`, `matchBankTransfer`, `importProviderSettlement` | `BO-006` | — |
| `finance.payout.approve` | `attribution` | [B] | `protected (money)` | (none) | `BO-026`, `BO-040` | Maker-checker approval permission evaluated via `decideApproval` (`POST /approvals/{approvalId}/decisions`); no separate per-domain approve endpoint. |
| `finance.period.lock` | `ledger` | [A] | `protected (fiscal)` | `lockPeriod` | `BO-022` | — |
| `finance.rules.edit` | `attribution` | [B] | `protected (money)` | `createWithholdingRule` | `BO-040` | — |
| `finance.view` | `ledger` | [0] | `standard` | `listCommissionEntries`, `listCommissionStatements`, `getCommissionStatement`, `getPayoutBatch`, `listWithholdingRules`, `listRefunds`, `getRefund`, `listReconciliationExceptions`, `getPaymentHealth`, `getRefundReserve`, `listJournalEntries`, `getJournalEntry`, `listLedgerPeriods`, `getLedgerInvariants`, `getTrialBalance` | `BO-006`, `BO-007`, `BO-022` | — |
| `identity.consent.link` | `identity` | [C] | `standard` | `createConsentLinkingRequest` | `BO-042` | — |
| `inventory.adjust` | `inventory` | [0] | `standard` | `listStockLevels`, `listStockMovements`, `createStockAdjustment`, `createSampleLoan`, `returnSampleLoan`, `listInventoryExceptions`, `listStockLocations`, `createStockLocation` | `BO-017`, `BO-047` | — |
| `inventory.writeoff.approve` | `inventory` | [0] | `protected (money)` | `createStockAdjustment` | `BO-017` | — |
| `media.approve` | `media` | [A] | `protected (maker-checker)` | `decideMediaAsset`, `getMediaDownload`, `listMediaOrphanReports`, `decideMediaOrphanReport` | `BO-011` | — |
| `media.upload` | `media` | [A] | `standard` | `createMediaUpload`, `completeMediaUpload`, `createMediaBulkUpload`, `listMediaAssets`, `getMediaAsset`, `setColourMedia` | `BO-011` | — |
| `notifications.log.view` | `notifications` | [A] | `standard` | `searchNotificationDeliveries`, `getNotificationDelivery` | `BO-029` | — |
| `notifications.template.edit` | `notifications` | [A] | `protected (maker-checker)` | `listNotificationTemplates`, `createNotificationTemplate`, `getNotificationTemplate`, `createNotificationTemplateVersion`, `previewNotificationTemplateVersion`, `publishNotificationTemplateVersion`, `listConsentWordings`, `createConsentWording` | `BO-029` | — |
| `orders.intervene` | `orders` | [0] | `standard` | `createOrderIntervention` | `BO-004` | — |
| `orders.refund.approve` | `payments` | [0] | `protected (money)` | (none) | `BO-007`, `BO-005` | Maker-checker approval permission evaluated via `decideApproval` (`POST /approvals/{approvalId}/decisions`); no separate per-domain approve endpoint. |
| `orders.refund.request` | `payments` | [0] | `standard` | `createRefund` | `BO-004`, `BO-007` | — |
| `orders.view` | `orders` | [0] | `standard` | `listStaffOrders`, `getStaffOrder`, `listOrderExceptions` | `BO-003` | — |
| `pricing.edit` | `pricing` | [0] | `standard` | `listPrices`, `setPrice` | `BO-012` | — |
| `promotions.approve` | `promotions` | [A] | `protected (money)` | (none) | `BO-013`, `BO-005` | Maker-checker approval permission evaluated via `decideApproval` (`POST /approvals/{approvalId}/decisions`); no separate per-domain approve endpoint. |
| `promotions.manage` | `promotions` | [A] | `standard` | `listPromotions`, `createPromotion`, `getPromotion`, `updatePromotion`, `activatePromotion`, `deactivatePromotion`, `listPromotionCodes`, `createPromotionCodes`, `updatePromotionCode`, `getPromotionUsage`, `evaluatePromotions`, `listPromotionSegments`, `createPromotionSegment`, `setPromotionLimits` | `BO-013` | — |
| `purchasing.claim` | `purchasing` | [A] | `standard` | `createPurchaseClaim`, `updatePurchaseClaim` | `BO-014` | — |
| `purchasing.cost.finalise` | `purchasing` | [A] | `protected (money)` | `finaliseLandedCost` | `BO-015` | — |
| `purchasing.manage` | `purchasing` | [A] | `standard` | `createPurchase`, `listPurchases`, `getPurchase`, `updatePurchase`, `transitionPurchase`, `createPurchaseAttachment`, `completePurchaseAttachment`, `createInboundParcel`, `listInboundParcels`, `getInboundParcel`, `updateInboundParcel`, `addInboundCost`, `listDemandForecasts`, `startDemandForecastRun`, `getDemandForecastRun`, `listPurchaseSuggestions` | `BO-014`, `BO-046` | — |
| `qc.concession.approve` | `receiving-qc` | [A] | `protected (maker-checker)` | `listSamplingPlans`, `setSamplingPlan` | `BO-016` | — |
| `qc.inspect` | `receiving-qc` | [A] | `standard` | `listStockBatches`, `createInspection`, `decideBatch`, `listNonconformances`, `closeNonconformance` | `BO-016`, `WA-004` | — |
| `qc.receive` | `receiving-qc` | [A] | `standard` | `createReceipt`, `listReceipts` | `BO-016`, `WA-003` | — |
| `resilience.switchover` | `config` | [E] | `protected (resilience)` | `startSiteSwitchover` | `BO-049` | — |
| `resilience.view` | `config` | [E] | `standard` | `listSites`, `getPublicTierStatus` | `BO-049` | — |
| `returns.inspect` | `returns` | [A] | `standard` | `receiveReturn`, `inspectReturn` | `WA-011` | — |
| `returns.manage` | `returns` | [A] | `standard` | `listReturnCases`, `getReturnCase`, `decideReturnCase` | `BO-020` | — |
| `reviews.moderate` | `reviews` | [C] | `standard` | `listReviewModerationQueue`, `decideReviewModeration` | `BO-041` | — |
| `risk.review` | `risk` | [A] | `standard` | `listRiskDecisions`, `getRiskDecision`, `listRiskReviews`, `getRiskReview`, `decideRiskReview` | `BO-031` | — |
| `risk.rules.edit` | `risk` | [A] | `protected (maker-checker)` | `listRiskSignals`, `listRiskRules`, `createRiskRule`, `getRiskRule`, `createRiskRuleVersion`, `startRiskDryRun`, `getRiskDryRun`, `activateRiskRuleVersion` | `BO-038` | — |
| `search.reindex` | `search` | [A] | `standard` | `createSearchReindex` | (none) | Operational admin API trigger (`POST /search/reindexes`); no dedicated back-office UI screen. |
| `search.synonyms.edit` | `search` | [A] | `standard` | `listZeroResultQueries`, `setSearchSynonyms` | `BO-028` | — |
| `storedvalue.adjust` | `stored-value` | [B] | `protected (money)` | `listLoyaltyEntries`, `getCorporateGiftCardOrder`, `adjustGiftCard`, `listLoyaltyPrograms`, `createLoyaltyProgram`, `createCorporateGiftCardOrder` | `BO-050` | — |
| `storedvalue.view` | `stored-value` | [B] | `standard` | `searchGiftCards`, `getGiftCardLedger` | `BO-035` | — |
| `storedvalue.void` | `stored-value` | [B] | `protected (money)` | `voidGiftCard` | `BO-035` | — |
| `support.case` | `support` | [A] | `standard` | `listSupportCases`, `getStaffSupportCase`, `updateSupportCase`, `addSupportNote`, `applySupportMacro`, `lookupCustomer` | `BO-030` | — |
| `support.pii.reveal` | `support` | [A] | `protected (pii)` | `startCustomerRecovery`, `listPrivacyRequests`, `decidePrivacyRequest`, `placeLegalHold`, `releaseLegalHold` | `BO-030`, `BO-032` | — |
| `support.view_as` | `support` | [A] | `standard` | `startViewAsSession` | `BO-030` | — |
| `warehouse.admin` | `warehouse` | [A] | `standard` | `createStockTransfer`, `getStockTransfer` | `BO-018`, `BO-047`, `WA-002`, `WA-013` | — |
| `warehouse.count` | `warehouse` | [A] | `standard` | `submitCycleCount` | `WA-002`, `WA-009` | — |
| `warehouse.pack` | `warehouse` | [A] | `standard` | `confirmPack`, `confirmHandover` | `WA-002`, `WA-007`, `WA-008` | — |
| `warehouse.pick` | `warehouse` | [A] | `standard` | `confirmPick` | `WA-002`, `WA-005`, `WA-006`, `WA-010`, `WA-012`, `WA-015` | — |

## Change policy and ownership

- **Owners:** Permissions owner (`repository owner until assigned`) and repository owner (`repository owner until assigned`).
- **Adding a permission:** Add the key (lowercase dotted `^[a-z]+(?:\.[a-z_]+)+$`), stage, role links, description, owning module, protection class, API operations, UX screens (or explicit non-UI/non-API justification) to this file; synchronize `docs/architecture/sql/seed_roles_permissions.sql`; and update the owning module `SPEC.md` and `AGENTS.md`, `docs/api/contracts/`, `docs/api/API_SURFACE.md`, `docs/ux/BACKOFFICE_SCREENS.md` / `docs/ux/WAREHOUSE_SCREENS.md`, and `docs/product/TRACEABILITY.md` in the same change.
- **Renaming or deprecating a permission:** Never silently change the meaning of an existing permission key. Add a new permission key for a new capability or meaning, and retire an unused key only after all module, API, UX, and seed SQL references are migrated.
- **Granting or removing role links:** Update both `## Matrix` in this file and `docs/architecture/sql/seed_roles_permissions.sql` together, preserving `OWNER` holding every permission, every role holding at least one permission, least privilege, and maker-checker separation.
- **Review route:** Every permission change requires repository-owner and permissions-owner review. Changes affecting protected operations (money, PII, role changes, fiscal actions, maker-checker approvals, and resilience switchover) additionally require explicit human review before merge.

## Not decided here
- Whether ADMIN should exist as a separate role while the team is one person: kept so the structure is ready; assign it only when someone other than the owner needs broad access.
- Thresholds that turn a request into an approval (refund amount, adjustment quantity, concession value) are configuration, not role data: see CONFIG_CATALOGUE.md.
- Scope by location (PRM-005) applies to warehouse and inventory permissions and is set on the assignment, not here.
