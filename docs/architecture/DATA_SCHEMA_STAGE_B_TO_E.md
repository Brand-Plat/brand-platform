# Data schema: Stage B to E tables (DDL)

Companion to [DATA_SCHEMA.md](DATA_SCHEMA.md) and [DATA_SCHEMA_STAGE_A.md](DATA_SCHEMA_STAGE_A.md). Same conventions, including explicit `COMMENT ON COLUMN ... IS 'PII:<class>'` tags on every column in executable migrations (allowed classes: `identity`, `contact`, `location`, `financial`, `device`, `behavioural`, `none`, per [DATA_CONVENTIONS.md](DATA_CONVENTIONS.md) and [SECURITY_COMPLIANCE.md](../security/SECURITY_COMPLIANCE.md); unannotated columns in this reference DDL default to `PII:none`). Blocks are grouped by the stage that first needs them; later stages add tables or columns with `ALTER TABLE`, never by changing a block that shipped. Append-only triggers for the tables marked append-only are in `docs/architecture/sql/stage_a_to_e_integrity.sql`.

Identifiers follow ADR-0032: `colour_id` holds a variantId and `size_id` an offerId (physical names only here).

## Contents

- [Stage B: stored value](#stage-b-stored-value)
- [Stage B: creator commissions and payouts](#stage-b-creator-commissions-and-payouts)
- [Stage B: creator verification (CRT-011)](#stage-b-creator-verification-crt-011)
- [Stage B: promotions depth](#stage-b-promotions-depth)
- [Stage C: reviews, saved items, social, fit, recommendations, consents](#stage-c-reviews-saved-items-social-fit-recommendations-consents)
- [Stage D: campaigns, creator tiers, look ranking, imports](#stage-d-campaigns-creator-tiers-look-ranking-imports)
- [Stage E: forecasting, archive, transfers, shared boards, loyalty, corporate cards, sites](#stage-e-forecasting-archive-transfers-shared-boards-loyalty-corporate-cards-sites)

## Stage B: stored value
See [stored-value/SPEC.md](../modules/stored-value/SPEC.md) (Stage B `SVL-001`..`SVL-011`; Stage E `SVL-012`..`SVL-014` tables are in the Stage E section below).
```sql
CREATE SCHEMA stored_value;
CREATE TABLE stored_value.stored_value_accounts (
  id uuid PRIMARY KEY, kind text NOT NULL CHECK (kind IN ('GIFT_CARD','STORE_CREDIT')),
  customer_id uuid,                           -- NULL for a gift card not yet claimed
  currency char(3) NOT NULL DEFAULT 'ETB',
  status text NOT NULL CHECK (status IN ('PENDING_PAYMENT','ISSUED','SENT','CLAIMED','PARTIALLY_USED','EXHAUSTED','EXPIRED','VOIDED','CANCELLED')),   -- STATE_MACHINES.md section 16; a code lock is gift_cards.locked_at, not a state
  expires_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (kind = 'GIFT_CARD' OR customer_id IS NOT NULL)
);
CREATE TABLE stored_value.gift_cards (
  account_id uuid PRIMARY KEY REFERENCES stored_value.stored_value_accounts(id),
  code_hash bytea NOT NULL UNIQUE, code_last4 char(4) NOT NULL,
  initial_minor bigint NOT NULL CHECK (initial_minor > 0),
  purchaser_id uuid, purchase_order_id uuid,
  recipient_channel text CHECK (recipient_channel IN ('SMS','EMAIL')), recipient_ref uuid,   -- vault reference, never the number or address
  message text, sender_name text, deliver_at timestamptz, delivered_at timestamptz,
  failed_attempts int NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0), locked_at timestamptz
);
CREATE TABLE stored_value.stored_value_entries (   -- append-only
  id uuid PRIMARY KEY, account_id uuid NOT NULL REFERENCES stored_value.stored_value_accounts(id),
  kind text NOT NULL CHECK (kind IN ('ISSUE','REDEEM','CREDIT','EXPIRE','VOID','ADJUST')),
  amount_minor bigint NOT NULL CHECK (amount_minor <> 0),   -- signed: ISSUE/CREDIT positive, REDEEM/EXPIRE/VOID negative
  source_type text NOT NULL, source_ref text NOT NULL,
  approval_id uuid, created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_stored_value_entries_source UNIQUE (account_id, kind, source_type, source_ref),
  CHECK ((kind IN ('ISSUE','CREDIT') AND amount_minor > 0) OR (kind IN ('REDEEM','EXPIRE','VOID') AND amount_minor < 0) OR kind = 'ADJUST'),
  CHECK (kind NOT IN ('VOID','ADJUST') OR approval_id IS NOT NULL)
);
CREATE INDEX stored_value_entries_account ON stored_value.stored_value_entries (account_id, created_at);
```

## Stage B: creator commissions and payouts
```sql
CREATE TABLE attribution.commission_entries (
  id uuid PRIMARY KEY, creator_id uuid NOT NULL, order_id uuid NOT NULL, order_line_id uuid NOT NULL,
  contract_id uuid NOT NULL, basis_minor bigint NOT NULL CHECK (basis_minor >= 0), rate_bps int NOT NULL CHECK (rate_bps BETWEEN 0 AND 10000),
  amount_minor bigint NOT NULL CHECK (amount_minor >= 0),
  status text NOT NULL CHECK (status IN ('PENDING','ACCRUED','HELD','PAYABLE','PAID','REVERSED','CLAWED_BACK')),   -- STATE_MACHINES.md section 15
  payable_at timestamptz NOT NULL, statement_id uuid, reversed_reason text,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_line_id, creator_id)
);
CREATE TABLE attribution.withholding_rules (
  id uuid PRIMARY KEY, version int NOT NULL UNIQUE CHECK (version > 0), rate_bps int NOT NULL CHECK (rate_bps BETWEEN 0 AND 10000),
  applies_from date NOT NULL, counsel_ref text NOT NULL, status text NOT NULL CHECK (status IN ('DRAFT','ACTIVE','RETIRED')),
  created_by uuid NOT NULL, approved_by uuid, CHECK (approved_by IS NULL OR approved_by <> created_by)
);
CREATE TABLE attribution.creator_statements (   -- immutable once issued
  id uuid PRIMARY KEY, creator_id uuid NOT NULL, period_start date NOT NULL, period_end date NOT NULL,
  gross_minor bigint NOT NULL CHECK (gross_minor >= 0), reversals_minor bigint NOT NULL DEFAULT 0 CHECK (reversals_minor >= 0),
  withholding_minor bigint NOT NULL DEFAULT 0 CHECK (withholding_minor >= 0), net_minor bigint NOT NULL,
  withholding_rule_id uuid REFERENCES attribution.withholding_rules(id), issued_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (creator_id, period_start, period_end), CHECK (net_minor = gross_minor - reversals_minor - withholding_minor)
);
CREATE TABLE attribution.payout_batches (
  id uuid PRIMARY KEY, status text NOT NULL CHECK (status IN ('DRAFT','APPROVED','RELEASED','PARTIAL','FAILED')),
  total_minor bigint NOT NULL CHECK (total_minor >= 0), created_by uuid NOT NULL, approved_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(), released_at timestamptz, CHECK (approved_by IS NULL OR approved_by <> created_by)
);
CREATE TABLE attribution.creator_payouts (
  id uuid PRIMARY KEY, batch_id uuid NOT NULL REFERENCES attribution.payout_batches(id),
  statement_id uuid NOT NULL UNIQUE REFERENCES attribution.creator_statements(id), creator_id uuid NOT NULL,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0), method text NOT NULL CHECK (method IN ('BANK_TRANSFER','MOBILE_MONEY')),
  status text NOT NULL CHECK (status IN ('PENDING','PAID','FAILED')), reference text, paid_at timestamptz
);
ALTER TABLE attribution.commission_entries ADD FOREIGN KEY (statement_id) REFERENCES attribution.creator_statements(id);
```

## Stage B: creator verification (CRT-011)
```sql
CREATE TABLE creators.creator_verifications (
  id uuid PRIMARY KEY, creator_id uuid NOT NULL REFERENCES creators.creators(id),
  status text NOT NULL CHECK (status IN ('PENDING','VERIFIED','REJECTED')),
  provider_reference text,                    -- opaque identifier returned by the verification; never the national ID number
  decided_by uuid, decided_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status = 'PENDING' OR decided_by IS NOT NULL)
);
CREATE UNIQUE INDEX creator_verifications_one_open ON creators.creator_verifications (creator_id) WHERE status IN ('PENDING','VERIFIED');
```

## Stage B: promotions depth
```sql
CREATE TABLE promotions.customer_segments (
  id uuid PRIMARY KEY, key text NOT NULL UNIQUE, definition jsonb NOT NULL, created_by uuid NOT NULL
);
CREATE TABLE promotions.promotion_rules (
  id uuid PRIMARY KEY, promotion_id uuid NOT NULL REFERENCES promotions.promotions(id),
  rule_type text NOT NULL CHECK (rule_type IN ('TIER','BUY_MORE_SAVE_MORE','BUNDLE','SEGMENT')),
  definition jsonb NOT NULL, segment_id uuid REFERENCES promotions.customer_segments(id)
);
CREATE TABLE promotions.promotion_budgets (
  promotion_id uuid PRIMARY KEY REFERENCES promotions.promotions(id),
  budget_minor bigint NOT NULL CHECK (budget_minor > 0), spent_minor bigint NOT NULL DEFAULT 0 CHECK (spent_minor >= 0),
  CHECK (spent_minor <= budget_minor)
);
```

## Stage C: reviews, saved items, social, fit, recommendations, consents
```sql
CREATE SCHEMA reviews;
CREATE TABLE reviews.reviews (
  id uuid PRIMARY KEY, product_id uuid NOT NULL, customer_id uuid NOT NULL, order_line_id uuid NOT NULL,
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5), body text CHECK (char_length(body) <= 2000),
  display_name text NOT NULL,
  status text NOT NULL CHECK (status IN ('PENDING_MODERATION','PUBLISHED','REJECTED','WITHDRAWN')),
  helpful_count int NOT NULL DEFAULT 0 CHECK (helpful_count >= 0), report_count int NOT NULL DEFAULT 0 CHECK (report_count >= 0),
  anonymised_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (customer_id, product_id)
);
CREATE INDEX reviews_product_published ON reviews.reviews (product_id) WHERE status = 'PUBLISHED';
CREATE TABLE reviews.review_votes (
  review_id uuid NOT NULL REFERENCES reviews.reviews(id), customer_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (review_id, customer_id)
);
CREATE TABLE reviews.review_reports (
  id uuid PRIMARY KEY, review_id uuid NOT NULL REFERENCES reviews.reviews(id), reporter_id uuid NOT NULL,
  reason text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (review_id, reporter_id)
);
CREATE TABLE reviews.review_decisions (   -- append-only
  id uuid PRIMARY KEY, review_id uuid NOT NULL REFERENCES reviews.reviews(id),
  decision text NOT NULL CHECK (decision IN ('PUBLISH','REJECT')), reason text, moderator_id uuid NOT NULL,
  decided_at timestamptz NOT NULL DEFAULT now(), CHECK (decision = 'PUBLISH' OR reason IS NOT NULL)
);

CREATE SCHEMA saved_items;
CREATE TABLE saved_items.boards (
  id uuid PRIMARY KEY, customer_id uuid NOT NULL, name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (customer_id, name)
);
CREATE TABLE saved_items.saved_items (
  id uuid PRIMARY KEY, customer_id uuid NOT NULL, colour_id uuid NOT NULL, preferred_size_id uuid,
  board_id uuid REFERENCES saved_items.boards(id) ON DELETE SET NULL, created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (customer_id, colour_id)
);

CREATE SCHEMA social;
CREATE TABLE social.follows (
  customer_id uuid NOT NULL, creator_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (customer_id, creator_id)
);
CREATE INDEX follows_creator ON social.follows (creator_id);

CREATE SCHEMA fit;
CREATE TABLE fit.fit_feedback (
  id uuid PRIMARY KEY, customer_id uuid NOT NULL, order_line_id uuid NOT NULL UNIQUE, product_id uuid NOT NULL, size_id uuid NOT NULL,
  fit text NOT NULL CHECK (fit IN ('SMALL','TRUE_TO_SIZE','LARGE')), height_cm smallint CHECK (height_cm BETWEEN 100 AND 230),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE fit.fit_summaries (
  product_id uuid NOT NULL, size_id uuid NOT NULL, small_count int NOT NULL DEFAULT 0, true_count int NOT NULL DEFAULT 0, large_count int NOT NULL DEFAULT 0,
  return_too_small int NOT NULL DEFAULT 0, return_too_large int NOT NULL DEFAULT 0, updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (product_id, size_id)
);

CREATE SCHEMA recommendations;
CREATE TABLE recommendations.recommendation_models (
  id uuid PRIMARY KEY, source_key text NOT NULL, version int NOT NULL CHECK (version > 0),
  status text NOT NULL CHECK (status IN ('CANDIDATE','ACTIVE','RETIRED')), hit_rate_bps int, baseline_hit_rate_bps int,
  evaluated_at timestamptz, activated_at timestamptz, UNIQUE (source_key, version)
);
CREATE TABLE recommendations.co_view_counts (
  product_a uuid NOT NULL, product_b uuid NOT NULL, views int NOT NULL CHECK (views >= 0), window_end date NOT NULL,
  PRIMARY KEY (product_a, product_b), CHECK (product_a < product_b)
);
CREATE TABLE recommendations.recommendation_profiles (   -- deleted on consent withdrawal (IDN-013)
  customer_id uuid PRIMARY KEY, features jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE identity.privacy_consents (
  id uuid PRIMARY KEY, customer_id uuid NOT NULL, purpose text NOT NULL CHECK (purpose IN ('ANALYTICS','PERSONALISATION')),
  wording_version text NOT NULL, granted_at timestamptz NOT NULL DEFAULT now(), withdrawn_at timestamptz,
  CHECK (withdrawn_at IS NULL OR withdrawn_at >= granted_at)
);
CREATE UNIQUE INDEX privacy_consents_one_active ON identity.privacy_consents (customer_id, purpose) WHERE withdrawn_at IS NULL;
CREATE TABLE identity.consent_link_requests (
  id uuid PRIMARY KEY, customer_id uuid NOT NULL, visit_token_hash bytea NOT NULL, written_request_ref text NOT NULL,
  status text NOT NULL CHECK (status IN ('PENDING_APPROVAL','APPROVED','REJECTED')),
  requested_by uuid NOT NULL, approved_by uuid, created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (approved_by IS NULL OR approved_by <> requested_by)
);
```

## Stage D: campaigns, creator tiers, look ranking, imports
```sql
CREATE TABLE content.campaigns (
  id uuid PRIMARY KEY, name text NOT NULL, starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL,
  status text NOT NULL CHECK (status IN ('DRAFT','SCHEDULED','LIVE','ENDED')),
  created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), CHECK (ends_at > starts_at)
);
CREATE TABLE content.campaign_items (
  campaign_id uuid NOT NULL REFERENCES content.campaigns(id), item_type text NOT NULL CHECK (item_type IN ('SLOT','PROMOTION','LOOK')), item_id uuid NOT NULL,
  PRIMARY KEY (campaign_id, item_type, item_id)
);
ALTER TABLE attribution.attribution_touches ADD COLUMN campaign_id uuid;
ALTER TABLE attribution.order_attributions ADD COLUMN campaign_id uuid;

CREATE TABLE creators.creator_tiers (
  id uuid PRIMARY KEY, key text NOT NULL UNIQUE, threshold_net_minor bigint NOT NULL CHECK (threshold_net_minor >= 0),
  commission_bps int NOT NULL CHECK (commission_bps BETWEEN 0 AND 10000), perks jsonb NOT NULL DEFAULT '[]',
  status text NOT NULL CHECK (status IN ('DRAFT','ACTIVE','RETIRED')), created_by uuid NOT NULL, approved_by uuid,
  CHECK (approved_by IS NULL OR approved_by <> created_by)
);
CREATE TABLE creators.creator_tier_assignments (
  id uuid PRIMARY KEY, creator_id uuid NOT NULL REFERENCES creators.creators(id), tier_id uuid NOT NULL REFERENCES creators.creator_tiers(id),
  trailing_net_minor bigint NOT NULL CHECK (trailing_net_minor >= 0), effective_from date NOT NULL, UNIQUE (creator_id, effective_from)
);
CREATE TABLE creators.look_ranking_rules (
  id uuid PRIMARY KEY, version int NOT NULL UNIQUE CHECK (version > 0), return_rate_threshold_bps int NOT NULL CHECK (return_rate_threshold_bps BETWEEN 0 AND 10000),
  penalty_factor numeric(4,3) NOT NULL CHECK (penalty_factor > 0 AND penalty_factor <= 1),
  status text NOT NULL CHECK (status IN ('DRAFT','ACTIVE','RETIRED')), created_by uuid NOT NULL, approved_by uuid,
  CHECK (approved_by IS NULL OR approved_by <> created_by)
);
CREATE TABLE creators.look_imports (
  id uuid PRIMARY KEY, external_ref text NOT NULL UNIQUE, mode text NOT NULL CHECK (mode IN ('DRY_RUN','APPLY')),
  status text NOT NULL CHECK (status IN ('QUEUED','RUNNING','DONE','FAILED')), row_count int NOT NULL DEFAULT 0, error_count int NOT NULL DEFAULT 0,
  errors jsonb NOT NULL DEFAULT '[]', created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
```

## Stage E: forecasting, archive, transfers, shared boards, loyalty, corporate cards, sites
```sql
CREATE TABLE purchasing.demand_forecast_runs (
  id uuid PRIMARY KEY, model_version text NOT NULL, ran_at timestamptz NOT NULL DEFAULT now(),
  backtest_wape_bps int, status text NOT NULL CHECK (status IN ('QUEUED','RUNNING','DONE','FAILED')),
  model_state text NOT NULL DEFAULT 'CANDIDATE' CHECK (model_state IN ('CANDIDATE','ACTIVE','REFUSED','RETIRED'))
);
CREATE TABLE purchasing.demand_forecasts (
  run_id uuid NOT NULL REFERENCES purchasing.demand_forecast_runs(id), size_id uuid NOT NULL, horizon_days int NOT NULL CHECK (horizon_days > 0),
  forecast_units int NOT NULL CHECK (forecast_units >= 0), PRIMARY KEY (run_id, size_id, horizon_days)
);
CREATE TABLE purchasing.purchase_suggestions (
  id uuid PRIMARY KEY, run_id uuid NOT NULL REFERENCES purchasing.demand_forecast_runs(id), size_id uuid NOT NULL,
  suggested_quantity int NOT NULL CHECK (suggested_quantity > 0), reason text NOT NULL,
  status text NOT NULL CHECK (status IN ('OPEN','DISMISSED','ORDERED')), dismissal_reason text, created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'DISMISSED' OR dismissal_reason IS NOT NULL)
);

CREATE TABLE analytics.archive_manifests (
  id uuid PRIMARY KEY, table_name text NOT NULL, period_start date NOT NULL, period_end date NOT NULL, row_count bigint NOT NULL CHECK (row_count >= 0),
  sha256 bytea NOT NULL CHECK (octet_length(sha256) = 32), object_key text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (table_name, period_start)
);
CREATE TABLE analytics.archive_restores (
  id uuid PRIMARY KEY, manifest_id uuid NOT NULL REFERENCES analytics.archive_manifests(id), requested_by uuid NOT NULL,
  status text NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED','RUNNING','DONE','FAILED')), checksum_verified boolean NOT NULL DEFAULT false, restored_at timestamptz, expires_at timestamptz NOT NULL
);

CREATE TABLE inventory.stock_transfers (
  id uuid PRIMARY KEY, from_location_id uuid NOT NULL, to_location_id uuid NOT NULL, CHECK (from_location_id <> to_location_id),
  status text NOT NULL CHECK (status IN ('OPEN','IN_TRANSIT','RECEIVED','CANCELLED')),   -- a quantity difference opens a warehouse exception task; stock is unchanged until it is resolved (WHS-012)
  created_by uuid NOT NULL, dispatched_at timestamptz, received_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE inventory.stock_transfer_lines (
  transfer_id uuid NOT NULL REFERENCES inventory.stock_transfers(id), size_id uuid NOT NULL,
  dispatched_quantity int NOT NULL CHECK (dispatched_quantity > 0), received_quantity int CHECK (received_quantity >= 0),
  PRIMARY KEY (transfer_id, size_id)
);

CREATE TABLE saved_items.board_shares (
  id uuid PRIMARY KEY, board_id uuid NOT NULL REFERENCES saved_items.boards(id) ON DELETE CASCADE,
  token_hash bytea NOT NULL UNIQUE, created_at timestamptz NOT NULL DEFAULT now(), revoked_at timestamptz
);

CREATE TABLE stored_value.loyalty_programs (
  id uuid PRIMARY KEY, version int NOT NULL UNIQUE CHECK (version > 0), points_per_minor_bps int NOT NULL CHECK (points_per_minor_bps > 0),
  expiry_months int CHECK (expiry_months > 0), redeem_value_minor_per_point bigint NOT NULL CHECK (redeem_value_minor_per_point > 0),
  status text NOT NULL CHECK (status IN ('DRAFT','ACTIVE','RETIRED')), created_by uuid NOT NULL, approved_by uuid,
  CHECK (approved_by IS NULL OR approved_by <> created_by)
);
CREATE TABLE stored_value.loyalty_entries (   -- append-only
  id uuid PRIMARY KEY, customer_id uuid NOT NULL, program_id uuid NOT NULL REFERENCES stored_value.loyalty_programs(id),
  kind text NOT NULL CHECK (kind IN ('EARN','REDEEM','EXPIRE','ADJUST')), points int NOT NULL CHECK (points <> 0),
  source_type text NOT NULL, source_ref text NOT NULL, expires_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (customer_id, kind, source_type, source_ref)
);
CREATE TABLE stored_value.corporate_card_orders (
  id uuid PRIMARY KEY, company_name text NOT NULL, invoice_ref text NOT NULL UNIQUE, card_count int NOT NULL CHECK (card_count > 0),
  denomination_minor bigint NOT NULL CHECK (denomination_minor > 0),
  status text NOT NULL CHECK (status IN ('PENDING_PAYMENT','ISSUED','CANCELLED')),
  confirmed_by uuid, confirmed_at timestamptz, delivered_at timestamptz, created_by uuid NOT NULL, CHECK (confirmed_by IS NULL OR confirmed_by <> created_by)
);

CREATE TABLE core.sites (
  id text PRIMARY KEY, role text NOT NULL CHECK (role IN ('ACTIVE','PASSIVE','PUBLIC_READ')), read_only boolean NOT NULL DEFAULT false,
  replication_lag_seconds int, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE core.site_switchovers (
  id uuid PRIMARY KEY, from_site text NOT NULL REFERENCES core.sites(id), to_site text NOT NULL REFERENCES core.sites(id),
  reason text NOT NULL, requested_by uuid NOT NULL, approved_by uuid NOT NULL, started_at timestamptz NOT NULL, ended_at timestamptz,
  outcome text CHECK (outcome IN ('SUCCEEDED','ROLLED_BACK','FAILED')), CHECK (approved_by <> requested_by)
);
CREATE TABLE core.drill_records (
  id uuid PRIMARY KEY, kind text NOT NULL CHECK (kind IN ('SWITCHOVER','DISASTER_RECOVERY')), started_at timestamptz NOT NULL, ended_at timestamptz NOT NULL,
  data_loss_seconds int NOT NULL CHECK (data_loss_seconds >= 0), checklist_passed boolean NOT NULL, runbook_ref text NOT NULL, CHECK (ended_at > started_at)
);
```
