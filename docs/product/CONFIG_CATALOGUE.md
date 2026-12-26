# Configuration catalogue

Every business-tunable setting, with default, owner and status (the status words of [BUSINESS_RULES.md](BUSINESS_RULES.md)). Every default is `PROPOSED` until the founder marks it `DECIDED`; legal or accounting items are `TO CONFIRM`. Keys live in `core.config_values` (runtime) or environment (deployment). Changing a value is audited; sensitive ones need approval. A business setting not listed here must not exist. The variables that describe the environment itself, such as `APP_ENV` and the provider modes, are not business settings: [ENVIRONMENTS.md](../architecture/ENVIRONMENTS.md#2-runtime-configuration) section 2 owns them and `.env.example` lists them.

| Key | Type | Default | Stage | Owner | Status | Notes |
|---|---|---|---|---|---|---|
| CHECKOUT_RESERVATION_TTL_MINUTES | int | 15 | 0 | Product | PROPOSED |  |
| PAYMENT_UNKNOWN_HOLD_MAX_MINUTES | int | 60 | 0 | Product | PROPOSED | Per-customer hold limit also applies |
| PAYMENT_VERIFY_MARGIN_MINUTES | int | 3 | 0 | Product | DECIDED (founder, 2026-12-18) | BR-PAY-007 |
| CART_MAX_QTY_PER_LINE | int | 10 | 0 | Product | PROPOSED | Allowed config range 1..20; hard DDL safety ceiling 20 (ADR-0037) |
| CHECKOUT_NEW_ACCOUNT_MAX_MINOR | int (santim) | 1,500,000 (ETB 15,000) | A | Risk | PROPOSED |  |
| PRICE_MUST_BE_WHOLE_BIRR | bool | true | 0 | Finance | PROPOSED |  |
| PRICE_COMPARE_AT_MIN_DAYS | int | 14 | A | Product | PROPOSED |  |
| MARGIN_FLOOR_BPS | int | 2000 | A | Finance | PROPOSED |  |
| ORDER_CUTOFF_LOCAL_TIME | time | 15:00 | A | Operations | PROPOSED | East Africa Time |
| ORDER_MAX_FULFILMENT_DAYS | int | 30 | 0 | Legal | PROPOSED | From Art. 31 |
| UNAVAILABLE_REFUND_DAYS | int | 7 | 0 | Legal | PROPOSED | From Art. 31 |
| RETURN_WINDOW_DAYS | int | 14 | A | Product | PROPOSED | Statutory floor 7 days for suitable goods |
| RETURN_SHIPPING_POLICY | enum | CUSTOMER_PAYS_CHANGE_OF_MIND_FREE_EXCHANGE | A | Product | PROPOSED | STATUTORY_MINIMUM, CUSTOMER_PAYS_CHANGE_OF_MIND_FREE_EXCHANGE or FREE_RETURNS_30_DAYS (BR-RET-008) |
| RETURN_ABUSE_FLAG_COUNT | int | 3 | A | Risk | PROPOSED | Returns within RETURN_ABUSE_WINDOW_DAYS that flag a case for review (RET-006) |
| RETURN_ABUSE_WINDOW_DAYS | int | 30 | A | Risk | PROPOSED | RET-006 |
| RETURN_EXCLUDED_CATEGORIES | list | underwear, swimwear (opened) | A | Product | TO CONFIRM | TO CONFIRM |
| REFUND_APPROVAL_THRESHOLD_MINOR | int | 500,000 (ETB 5,000) | 0 | Finance | PROPOSED |  |
| REFUND_TRIGGER_MODE | enum | RISK_BASED | A | Risk | PROPOSED |  |
| STOCK_ADJUST_APPROVAL_QTY | int | 10 | A | Operations | PROPOSED |  |
| SAFETY_STOCK_PER_SIZE | int | 0 | A | Operations | PROPOSED | Units held back from availability per size (BR-STK-005); 0 holds nothing back |
| SAMPLE_LOAN_DUE_DAYS | int | 14 | A | Creator manager | PROPOSED |  |
| DELIVERY_FREE_THRESHOLD_MINOR | int | unset | A | Product | PROPOSED |  |
| DELIVERY_MAX_ATTEMPTS | int | 3 | A | Operations | PROPOSED |  |
| DELIVERY_CODE_TTL_HOURS | int | 72 | 0 | Operations | PROPOSED |  |
| FISCAL_ISSUE_TRIGGER | enum | DISPATCH | 0 | Accountant | TO CONFIRM | DISPATCH or DELIVERY; TO CONFIRM |
| FISCAL_REQUIRE_REGISTRATION_BEFORE_DISPATCH | bool | false | A | Accountant | TO CONFIRM | TO CONFIRM |
| FISCAL_QUEUE_ALERT_MINUTES | int | 60 | 0 | Operations | PROPOSED |  |
| LEDGER_REVENUE_TRIGGER | enum | DELIVERY | 0 | Accountant | TO CONFIRM | TO CONFIRM |
| LEDGER_COST_METHOD | enum | WEIGHTED_AVERAGE | 0 | Accountant | TO CONFIRM | TO CONFIRM |
| OTP_MAX_SENDS_PER_NUMBER_PER_HOUR | int | 5 | 0 | Security | PROPOSED |  |
| OTP_MAX_SENDS_PER_IP_PER_HOUR | int | 20 | 0 | Security | PROPOSED |  |
| OTP_DAILY_CAP_PER_NUMBER | int | 10 | 0 | Security | PROPOSED |  |
| DEVICE_TRUST_COOLDOWN_HOURS | int | 24 | 0 | Security | PROPOSED |  |
| SESSION_TTL_DAYS | int | 30 | 0 | Security | PROPOSED |  |
| STAFF_SESSION_HOURS | int | 8 | 0 | Security | PROPOSED |  |
| STAFF_LOGIN_MAX_FAILURES | int | 5 | 0 | Security | PROPOSED | Consecutive wrong passwords before the account locks (IDN-014) |
| STAFF_LOGIN_LOCK_MINUTES | int | 15 | 0 | Security | PROPOSED | Lock duration after the limit is reached (IDN-014) |
| IMAGE_MIN_SHORT_SIDE_PX | int | 1000 | A | Catalogue | PROPOSED |  |
| IMAGE_MAX_MB | int | 20 | A | Catalogue | PROPOSED |  |
| IMAGE_REQUIRED_SHOTS | list | front, back, detail, label, fabric | A | Catalogue | PROPOSED | Per category |
| PAGE_WEIGHT_BUDGET_KB | int | 600 | A | Engineering | PROPOSED | List pages, first load |
| SEARCH_P95_BUDGET_MS | int | 300 | A | Engineering | PROPOSED |  |
| ATTRIBUTION_WINDOW_DAYS | int | 7 | A | Creator manager | PROPOSED |  |
| COMMISSION_HOLD_DAYS | int | = return window | B | Finance | PROPOSED |  |
| COMMISSION_PAYOUT_CYCLE | enum | MONTHLY | B | Finance | PROPOSED |  |
| COMMISSION_MIN_PAYOUT_MINOR | int | 100,000 (ETB 1,000) | B | Finance | PROPOSED |  |
| CREATOR_WITHHOLDING_ENABLED | bool | false | B | Accountant | TO CONFIRM | TO CONFIRM |
| LOCAL_CONTENT_TARGET_PCT | int | unset | A | Legal | PROPOSED |  |
| LOCAL_CONTENT_GUARD_MODE | enum | OFF | A | Legal | PROPOSED | OFF, WARN, BLOCK |
| GIFT_CARD_DENOMINATIONS_MINOR | list | unset | B | Product | PROPOSED |  |
| GIFT_CARD_MIN_MINOR | int | unset | B | Product | PROPOSED |  |
| GIFT_CARD_MAX_MINOR | int | unset | B | Product | PROPOSED |  |
| GIFT_CARD_VALIDITY_MONTHS | int | unset (long) | B | Legal | TO CONFIRM | TO CONFIRM |
| GIFT_CARD_DAILY_PURCHASE_LIMIT_MINOR | int | unset | B | Risk | PROPOSED |  |
| GIFT_CARD_MONTHLY_PURCHASE_LIMIT_MINOR | int | unset | B | Risk | PROPOSED | BR-SV-004 |
| GIFT_CARD_ALLOW_CASH_OUT | bool | false | B | Legal | PROPOSED | Fixed false |
| STORED_VALUE_VAT_TIMING | enum | unset | B | Accountant | TO CONFIRM | TO CONFIRM |
| PRIVACY_RESPONSE_DAYS | int | unset | A | Legal | TO CONFIRM | TO CONFIRM |
| APP_MIN_VERSION_ANDROID | semver | unset | 0 | Engineering | PROPOSED | Forced-update gate (CFG-003 is Stage 0; stays unset until the apps ship at Stage B) |
| APP_MIN_VERSION_IOS | semver | unset | 0 | Engineering | PROPOSED | Forced-update gate (CFG-003 is Stage 0; stays unset until the apps ship at Stage B) |
| BACKOFFICE_ALLOWED_CIDRS | list | unset | 0 | Security | PROPOSED | Environment |
| SMS_PRIMARY_GATEWAY | string | unset | A | Operations | PROPOSED |  |
| SMS_SECONDARY_GATEWAY | string | unset | A | Operations | PROPOSED |  |
| PAYMENT_PRIMARY_PROVIDER | string | chapa | 0 | Finance | PROPOSED |  |
| FISCAL_ADAPTER | enum | stub | 0 | Accountant | PROPOSED | stub, provider, direct (deployment setting) |
| ANALYTICS_RAW_RETENTION_MONTHS | int | 18 | A | Engineering | PROPOSED |  |
| LOG_RETENTION_DAYS | int | 60 | A | Engineering | PROPOSED | Security logs 12 months |
| QC_DEFAULT_SAMPLING_PLAN | string | general-II-aql-2.5 | A | Operations | PROPOSED | plan table in receiving-qc |
| CONCESSION_APPROVAL_THRESHOLD_MINOR | int (santim) | 500,000 (ETB 5,000) | A | Operations | PROPOSED |  |
| LOOK_MIN_ITEMS | int | 1 | A | Product | PROPOSED | BR-CRE-001 |
| CONTENT_PREVIEW_TTL_MINUTES | int | 60 | A | Product | PROPOSED |  |
| NOTIFY_QUIET_HOURS_LOCAL | string | 21:00-07:00 | A | Product | PROPOSED | East Africa Time; security messages exempt |
| SEARCH_ZERO_RESULT_ALERT_PCT | int | 20 | A | Product | PROPOSED | Hourly window |
| SUPPORT_FIRST_RESPONSE_HOURS | int | 4 | A | Operations | PROPOSED | Working hours; proposal |
| SUPPORT_VIEW_AS_MAX_MINUTES | int | 15 | A | Security | PROPOSED |  |
| RISK_REVIEW_SLA_MINUTES | int | 60 | A | Risk | PROPOSED |  |
| WAREHOUSE_SCAN_SYNC_MAX_AGE_HOURS | int | 72 | A | Operations | PROPOSED | Older offline scans go to exception review |
| PROMO_MAX_STACK | int | 2 | A | Product | PROPOSED | One automatic promotion plus one code (BR-PRC-005) |
| GIFT_CARD_CODE_MAX_FAILURES | int | 5 | B | Security | PROPOSED | BR-SV-003 |
| ANALYTICS_EVENT_MAX_BYTES | int | 4096 | A | Engineering | PROPOSED |  |
| REVIEW_EDIT_WINDOW_DAYS | int | 7 | C | Product | PROPOSED | edits return the review to moderation |
| SAVED_ITEMS_MAX_PER_CUSTOMER | int | 200 | C | Product | PROPOSED |  |
| BOARDS_MAX_PER_CUSTOMER | int | 20 | C | Product | PROPOSED |  |
| FIT_MIN_SAMPLE | int | 20 | C | Product | PROPOSED | no fit percentages below this sample |
| PRIVACY_PERSONALISATION_DELETE_HOURS | int | 24 | C | Legal | TO CONFIRM | TO CONFIRM with counsel |
| FORECAST_MIN_HISTORY_DAYS | int | 90 | E | Operations | PROPOSED |  |
| ARCHIVE_RESTORE_TTL_DAYS | int | 14 | E | Engineering | PROPOSED |  |
| SITE_REPLICATION_LAG_ALERT_SECONDS | int | 60 | E | Engineering | PROPOSED |  |
| PUBLIC_TIER_MAX_STALE_SECONDS | int | 900 | E | Engineering | PROPOSED | tier needs counsel sign-off |
| DB_STATEMENT_TIMEOUT_MS | int | 5000 | 0 | Engineering | PROPOSED | Runtime `statement_timeout` for request and job transactions, set with `SET LOCAL`; migrations use MIGRATIONS.md's own values |
| DB_LOCK_TIMEOUT_MS | int | 2000 | 0 | Engineering | PROPOSED | Runtime `lock_timeout`; a checkout lock wait past it fails with STOCK_LOCK_TIMEOUT and is retried whole |
| DB_IDLE_IN_TX_TIMEOUT_MS | int | 15000 | 0 | Engineering | PROPOSED | `idle_in_transaction_session_timeout`, so a stuck transaction cannot hold stock locks |
| RELEASE_FLAG_REMOVAL_DAYS | int | 30 | A | Engineering | PROPOSED | Days a `RELEASE` flag may stay fully on in production before the stale-flag report names it (CFG-011) |

## Feature flags (stored in core.feature_flags; each has a stage tag and a kind)
Kinds (CFG-010): `STAGE` switches on a capability of its stage and stays; `KILL_SWITCH` turns a capability off in an incident and stays; `RELEASE` hides work that is not finished or is rolling out, and is removed by its removal task once fully on. A `RELEASE` flag names its owner and removal task in this table when it is added.

| Flag | Default | Stage | Kind | Owner | Removal task | Purpose |
|---|---|---|---|---|---|---|
| catalogue.kids_enabled | false | A | STAGE | Product | | Show Kids products publicly |
| checkout.split_tender | false | B | STAGE | Product | | Enable split payments |
| payments.second_provider | false | B | STAGE | Finance | | Enable failover provider |
| stored_value.enabled | false | B | STAGE | Finance | | Gift cards and store credit |
| creators.commissions | false | B | STAGE | Finance | | Commission accrual and payouts |
| search.engine_opensearch | false | C | RELEASE | Engineering | TC-007 | Use OpenSearch implementation; removed with the PostgreSQL path once the dual-run cutover is complete |
| mobile.enabled | false | B | KILL_SWITCH | Engineering | | Mobile API features for Android and iOS (ADR-0034; supersedes mobile.android_enabled) |
| campaign.protect_checkout | false | A | KILL_SWITCH | Engineering | | Disable heavy features during campaigns |
Flags for a later stage cannot be switched on while the current stage is earlier (CFG-001).
