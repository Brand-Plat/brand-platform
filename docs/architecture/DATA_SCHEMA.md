# Data schema

Authoritative description of tables by module. Stage 0 tables are given as DDL (the starting point for the first migrations; the real migrations follow MIGRATIONS.md and DATA_CONVENTIONS.md). Stage A tables are in [DATA_SCHEMA_STAGE_A.md](DATA_SCHEMA_STAGE_A.md) and Stage B to E tables in [DATA_SCHEMA_STAGE_B_TO_E.md](DATA_SCHEMA_STAGE_B_TO_E.md), also as DDL. Conventions: UUIDv7 keys supplied by the application; money in `*_minor bigint`; times `timestamptz` UTC; monthly `RANGE` partitioning on the append-only event/posting timestamp (`occurred_at` or `posted_at`, `timestamptz NOT NULL`, included in the composite primary key); status values `UPPER_SNAKE_CASE` with CHECK constraints; every column in executable migrations carries `COMMENT ON COLUMN ... IS 'PII:<class>'` (where `<class>` is `identity`, `contact`, `location`, `financial`, `device`, `behavioural`, or `none` per [DATA_CONVENTIONS.md](DATA_CONVENTIONS.md) and [SECURITY_COMPLIANCE.md](../security/SECURITY_COMPLIANCE.md); in this reference DDL, sensitive/notable columns show trailing `-- PII:<class>` comments and unannotated columns default to `PII:none`); no foreign keys across module schemas.

## Contents

- [core \[0\]](#core-0)
- [identity and identity_vault \[0\]](#identity-and-identity_vault-0)
- [permissions \[0\]](#permissions-0)
- [catalogue and pricing \[0\]](#catalogue-and-pricing-0)
- [inventory \[0\]](#inventory-0)
- [checkout \[0\]](#checkout-0)
- [orders \[0\]](#orders-0)
- [payments \[0\]](#payments-0)
- [ledger \[0\]](#ledger-0)
- [invoicing \[0\]](#invoicing-0)
- [delivery \[0\]](#delivery-0)
- [Stage A tables](#stage-a-tables)
- [Stage B to E tables](#stage-b-to-e-tables)
- [Roles and grants](#roles-and-grants)

## core [0]
Platform-core infrastructure tables (`core.market`, `core.idempotency_keys`, `core.outbox`, `core.inbox`) are shared across modules; `core.audit_log` is owned by `permissions`, and `core.feature_flags` / `core.config_values` are owned by `config`.
```sql
CREATE SCHEMA core;
CREATE TABLE core.market (
  id text PRIMARY KEY,                       -- 'ET-AA'
  name text NOT NULL,
  currency char(3) NOT NULL DEFAULT 'ETB',
  timezone text NOT NULL DEFAULT 'Africa/Addis_Ababa',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE core.idempotency_keys (
  scope text NOT NULL, key uuid NOT NULL,
  request_hash text NOT NULL,
  state text NOT NULL CHECK (state IN ('IN_PROGRESS','DONE')),
  response_status int, response_body jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (scope, key)
);
CREATE TABLE core.outbox (
  id uuid PRIMARY KEY,
  aggregate_type text NOT NULL, aggregate_id uuid NOT NULL,
  event_type text NOT NULL, schema_version int NOT NULL DEFAULT 1,
  payload jsonb NOT NULL,                    -- PII:none, enforced by tests
  occurred_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz, attempts int NOT NULL DEFAULT 0,
  trace_parent text                          -- PII:none; W3C traceparent of the span that wrote the row (EVENTS.md, trace context)
    CHECK (trace_parent ~ '^00-[0-9a-f]{32}-[0-9a-f]{16}-[0-9a-f]{2}$')
);
CREATE INDEX outbox_unpublished ON core.outbox (occurred_at) WHERE published_at IS NULL;
CREATE TABLE core.inbox (
  consumer text NOT NULL, event_id uuid NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (consumer, event_id)
);
CREATE TABLE core.audit_log (                -- append-only, partitioned monthly
  id uuid NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now(),
  actor_type text NOT NULL, actor_id uuid,
  action text NOT NULL, entity_type text NOT NULL, entity_id uuid,
  before jsonb, after jsonb, reason text, request_id text,
  PRIMARY KEY (id, occurred_at)
) PARTITION BY RANGE (occurred_at);
CREATE TABLE core.feature_flags (
  key text PRIMARY KEY, enabled boolean NOT NULL DEFAULT false,
  stage text NOT NULL, rollout_bps int NOT NULL DEFAULT 10000,
  kind text NOT NULL CHECK (kind IN ('STAGE','KILL_SWITCH','RELEASE')),  -- PII:none; CFG-010
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE core.config_values (
  key text PRIMARY KEY, value jsonb NOT NULL, stage text NOT NULL,
  description text NOT NULL, updated_by uuid, updated_at timestamptz NOT NULL DEFAULT now()
);
```

## identity and identity_vault [0]
```sql
CREATE SCHEMA identity; CREATE SCHEMA identity_vault;
CREATE TABLE identity.customers (            -- no personal data: the id is the pseudonymous customer id
  id uuid PRIMARY KEY, market_id text NOT NULL DEFAULT 'ET-AA',
  status text NOT NULL CHECK (status IN ('ACTIVE','LOCKED','ERASED')),
  created_at timestamptz NOT NULL DEFAULT now(), last_seen_at timestamptz
);
CREATE TABLE identity_vault.profiles (
  customer_id uuid PRIMARY KEY REFERENCES identity.customers(id),
  phone_hash bytea NOT NULL UNIQUE,          -- HMAC(phone), PII:contact (lookup only)
  phone_enc bytea NOT NULL,                  -- PII:contact
  name_enc bytea, email_enc bytea,           -- PII:identity, PII:contact
  dek_id text NOT NULL,                      -- per-customer data key reference (crypto-shredding)
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  erased_at timestamptz
);
CREATE TABLE identity_vault.addresses (
  id uuid PRIMARY KEY, customer_id uuid NOT NULL REFERENCES identity.customers(id),
  address_enc bytea NOT NULL,                -- JSON: sub_city, woreda, kebele?, area, landmark, house?, pin, contact name and phone; PII:location
  zone_id uuid,                              -- coarse delivery zone, PII:none
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE identity_vault.order_contacts ( -- immutable snapshot used for delivery and fiscal documents
  order_id uuid PRIMARY KEY, customer_id uuid NOT NULL REFERENCES identity.customers(id),
  contact_enc bytea NOT NULL,                -- PII:location, PII:contact, PII:identity
  zone_id uuid, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE identity.devices (
  id uuid PRIMARY KEY, customer_id uuid NOT NULL REFERENCES identity.customers(id),
  device_hash bytea NOT NULL,                -- keyed hash of device identifier; PII:device (pseudonymous)
  platform text NOT NULL CHECK (platform IN ('WEB','ANDROID','IOS')), app_version text,
  trusted_at timestamptz, last_used_at timestamptz, revoked_at timestamptz,
  UNIQUE (customer_id, device_hash)
);
-- PII tag convention (required in every migration), example:
COMMENT ON COLUMN identity_vault.profiles.phone_enc IS 'PII:contact';
CREATE TABLE identity.sessions (
  id uuid PRIMARY KEY, customer_id uuid NOT NULL REFERENCES identity.customers(id),
  device_id uuid REFERENCES identity.devices(id), token_hash bytea NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL, revoked_at timestamptz
);
CREATE TABLE identity.otp_challenges (
  id uuid PRIMARY KEY, phone_hash bytea NOT NULL, purpose text NOT NULL CHECK (purpose IN ('LOGIN','PHONE_CHANGE','STEP_UP')),
  code_hash bytea NOT NULL, attempts int NOT NULL DEFAULT 0, max_attempts int NOT NULL DEFAULT 5,
  requester_ip_hash bytea,                   -- PII:device
  expires_at timestamptz NOT NULL, consumed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE identity.staff_users (      -- IDN-014: first factor is work email plus password; second is the authenticator code
  id uuid PRIMARY KEY, status text NOT NULL CHECK (status IN ('INVITED','ACTIVE','DISABLED')),
  email_hash bytea NOT NULL UNIQUE,          -- keyed hash of the lower-cased work email, used for sign-in lookup
  password_hash text,                        -- argon2id; NULL until the invitation is accepted
  mfa_secret_enc bytea,
  failed_attempts int NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0), locked_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'ACTIVE' OR (password_hash IS NOT NULL AND mfa_secret_enc IS NOT NULL))
);
CREATE TABLE identity_vault.staff_profiles (
  staff_id uuid PRIMARY KEY REFERENCES identity.staff_users(id),
  name_enc bytea NOT NULL, email_enc bytea NOT NULL, dek_id text NOT NULL
);
```

## permissions [0]
```sql
CREATE SCHEMA permissions;
CREATE TABLE permissions.roles (id uuid PRIMARY KEY, key text NOT NULL UNIQUE, name text NOT NULL);
CREATE TABLE permissions.permissions (key text PRIMARY KEY, description text NOT NULL);
CREATE TABLE permissions.role_permissions (
  role_id uuid NOT NULL REFERENCES permissions.roles(id),
  permission_key text NOT NULL REFERENCES permissions.permissions(key),
  PRIMARY KEY (role_id, permission_key)
);
CREATE TABLE permissions.staff_roles (
  staff_id uuid NOT NULL, role_id uuid NOT NULL REFERENCES permissions.roles(id),
  scope jsonb NOT NULL DEFAULT '{}',        -- optional per-location scope
  PRIMARY KEY (staff_id, role_id)
);
CREATE TABLE permissions.approvals (
  id uuid PRIMARY KEY, action_type text NOT NULL, payload jsonb NOT NULL, payload_hash text NOT NULL,
  requested_by uuid NOT NULL, requested_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL CHECK (status IN ('PENDING','APPROVED','REJECTED','EXPIRED','EXECUTED')),
  decided_by uuid, decided_at timestamptz, expires_at timestamptz NOT NULL, executed_at timestamptz,
  CHECK (decided_by IS NULL OR decided_by <> requested_by)   -- maker is never the checker
);
```

## catalogue and pricing [0]
```sql
CREATE SCHEMA catalogue;
CREATE TABLE catalogue.brands (id uuid PRIMARY KEY, name text NOT NULL UNIQUE, is_own boolean NOT NULL DEFAULT false);
CREATE TABLE catalogue.categories (
  id uuid PRIMARY KEY, parent_id uuid REFERENCES catalogue.categories(id),
  key text NOT NULL UNIQUE, name text NOT NULL, vat_class text NOT NULL DEFAULT 'STANDARD'
);
CREATE TABLE catalogue.size_charts (id uuid PRIMARY KEY, key text NOT NULL UNIQUE, name text NOT NULL);
CREATE TABLE catalogue.size_chart_rows (
  chart_id uuid NOT NULL REFERENCES catalogue.size_charts(id), size_label text NOT NULL,
  measurements jsonb NOT NULL,              -- cm, with measurement_basis: FLAT | BODY | GARMENT_CIRCUMFERENCE
  PRIMARY KEY (chart_id, size_label)
);
-- Contract names (ADR-0028): product_models.id = productId, product_colours.id = variantId, product_sizes.id = offerId.
-- Columns named size_id / colour_id keep their physical names; the API maps them at the boundary.
CREATE TABLE catalogue.product_models (
  id uuid PRIMARY KEY, brand_id uuid NOT NULL REFERENCES catalogue.brands(id),
  category_id uuid NOT NULL REFERENCES catalogue.categories(id),
  title text NOT NULL, description text,
  gender_audience text NOT NULL CHECK (gender_audience IN ('WOMEN','MEN','UNISEX','GIRLS','BOYS')),
  age_group text NOT NULL CHECK (age_group IN ('ADULT','KIDS')),
  size_chart_id uuid REFERENCES catalogue.size_charts(id),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE catalogue.product_colours (     -- the customer-visible article
  id uuid PRIMARY KEY, model_id uuid NOT NULL REFERENCES catalogue.product_models(id),
  slug text NOT NULL UNIQUE, shop_colour text NOT NULL, supplier_colour text, season_code text,
  origin_class text NOT NULL DEFAULT 'UNKNOWN' CHECK (origin_class IN ('ETHIOPIA_MADE','ETHIOPIA_FINISHED','IMPORTED','UNKNOWN')),
  origin_country char(2),
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','READY','ACTIVE','HIDDEN','RETIRED')),
  activated_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE catalogue.product_sizes (       -- colour + size: what stock attaches to
  id uuid PRIMARY KEY, colour_id uuid NOT NULL REFERENCES catalogue.product_colours(id),
  size_label text NOT NULL, sku text NOT NULL UNIQUE, gtin text,
  garment_measurements jsonb,                -- verified at receiving (Stage A)
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','HIDDEN','RETIRED')),   -- rows are never deleted; no-option products use size_label ONE_SIZE (CAT-013)
  UNIQUE (colour_id, size_label)
);
CREATE SCHEMA pricing;
CREATE TABLE pricing.vat_rates (
  vat_class text NOT NULL, rate_bps int NOT NULL CHECK (rate_bps >= 0),   -- 1500 = 15%
  valid_from date NOT NULL, valid_to date, PRIMARY KEY (vat_class, valid_from)
);
CREATE TABLE pricing.prices (                -- VAT-inclusive customer price per colour
  id uuid PRIMARY KEY, colour_id uuid NOT NULL, market_id text NOT NULL DEFAULT 'ET-AA',
  currency char(3) NOT NULL DEFAULT 'ETB',
  amount_minor bigint NOT NULL CHECK (amount_minor >= 0),
  compare_at_minor bigint CHECK (compare_at_minor IS NULL OR compare_at_minor > amount_minor),
  valid_from timestamptz NOT NULL, valid_to timestamptz,
  created_by uuid, created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (valid_to IS NULL OR valid_to > valid_from)
);
```
(Category and VAT class link: `catalogue.categories.vat_class` → `pricing.vat_rates` by value, not by foreign key.)

## inventory [0]
```sql
CREATE SCHEMA inventory;
CREATE TABLE inventory.stock_locations (
  id uuid PRIMARY KEY, code text NOT NULL UNIQUE, name text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('WAREHOUSE','SHOWROOM')), active boolean NOT NULL DEFAULT true
);
CREATE TABLE inventory.stock_levels (        -- derived from movements; rebuildable
  size_id uuid NOT NULL, location_id uuid NOT NULL REFERENCES inventory.stock_locations(id),
  available int NOT NULL DEFAULT 0 CHECK (available >= 0),
  reserved int NOT NULL DEFAULT 0 CHECK (reserved >= 0),
  allocated int NOT NULL DEFAULT 0 CHECK (allocated >= 0),
  in_qc int NOT NULL DEFAULT 0 CHECK (in_qc >= 0),
  b_grade int NOT NULL DEFAULT 0 CHECK (b_grade >= 0),
  quarantined int NOT NULL DEFAULT 0 CHECK (quarantined >= 0),
  loaned int NOT NULL DEFAULT 0 CHECK (loaned >= 0),
  returned_pending int NOT NULL DEFAULT 0 CHECK (returned_pending >= 0),
  safety_stock int NOT NULL DEFAULT 0 CHECK (safety_stock >= 0),
  version bigint NOT NULL DEFAULT 0, updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (size_id, location_id)
);
CREATE TABLE inventory.stock_movements (     -- append-only, partitioned monthly
  id uuid NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now(),
  size_id uuid NOT NULL, location_id uuid NOT NULL,
  movement_type text NOT NULL CHECK (movement_type IN ('RECEIVE','QC_ACCEPT','QC_REJECT','PUTAWAY','RESERVE','RELEASE','ALLOCATE','PICK','SHIP','RETURN_IN','LOAN_OUT','LOAN_IN','ADJUST','DAMAGE','WRITE_OFF','TRANSFER')),
  from_bucket text, to_bucket text, qty int NOT NULL CHECK (qty > 0),
  ref_type text, ref_id uuid, batch_id uuid, reason_code text,
  actor_type text NOT NULL, actor_id uuid,
  PRIMARY KEY (id, occurred_at)
) PARTITION BY RANGE (occurred_at);
CREATE TABLE inventory.reservations (
  id uuid PRIMARY KEY, size_id uuid NOT NULL, location_id uuid NOT NULL,
  qty int NOT NULL CHECK (qty > 0), checkout_session_id uuid NOT NULL,
  status text NOT NULL CHECK (status IN ('ACTIVE','CONVERTED','RELEASED','EXPIRED')),
  expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), resolved_at timestamptz
);
CREATE INDEX reservations_expiry ON inventory.reservations (expires_at) WHERE status = 'ACTIVE';
```

## checkout [0]
```sql
CREATE SCHEMA checkout;
CREATE TABLE checkout.carts (
  id uuid PRIMARY KEY, customer_id uuid, anon_ref text,        -- anon_ref: random cookie id, PII:device
  status text NOT NULL CHECK (status IN ('ACTIVE','CONVERTED','ABANDONED')),
  market_id text NOT NULL DEFAULT 'ET-AA',
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE checkout.cart_lines (
  id uuid PRIMARY KEY, cart_id uuid NOT NULL REFERENCES checkout.carts(id),
  size_id uuid NOT NULL, qty int NOT NULL CHECK (qty BETWEEN 1 AND 20),  -- size_id is the offerId in the API; hard safety ceiling 20 (ADR-0037)
  added_at timestamptz NOT NULL DEFAULT now(), UNIQUE (cart_id, size_id)
);
CREATE TABLE checkout.checkout_sessions (
  id uuid PRIMARY KEY, cart_id uuid NOT NULL, customer_id uuid NOT NULL,
  status text NOT NULL CHECK (status IN ('OPEN','COMPLETED','EXPIRED')),
  price_snapshot jsonb NOT NULL, totals jsonb NOT NULL, zone_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL
);
```

## orders [0]
```sql
CREATE SCHEMA orders;
CREATE TABLE orders.sales_orders (
  id uuid PRIMARY KEY, order_no text NOT NULL UNIQUE, customer_id uuid NOT NULL,
  market_id text NOT NULL DEFAULT 'ET-AA', currency char(3) NOT NULL DEFAULT 'ETB',
  status text NOT NULL CHECK (status IN ('PENDING_PAYMENT','APPROVED','IN_FULFILMENT','SHIPPED','DELIVERED','CLOSED','CANCELLED','EXPIRED')),
  items_gross_minor bigint NOT NULL CHECK (items_gross_minor >= 0),
  discount_minor bigint NOT NULL DEFAULT 0 CHECK (discount_minor >= 0),
  delivery_gross_minor bigint NOT NULL DEFAULT 0 CHECK (delivery_gross_minor >= 0),
  total_gross_minor bigint NOT NULL CHECK (total_gross_minor >= 0),
  vat_total_minor bigint NOT NULL CHECK (vat_total_minor >= 0),
  zone_id uuid, placed_at timestamptz NOT NULL DEFAULT now(), approved_at timestamptz, closed_at timestamptz,
  version bigint NOT NULL DEFAULT 0,
  CONSTRAINT total_adds_up CHECK (total_gross_minor = items_gross_minor - discount_minor + delivery_gross_minor),
  CONSTRAINT vat_within_total CHECK (vat_total_minor <= total_gross_minor)
);
CREATE TABLE orders.order_lines (
  id uuid PRIMARY KEY, order_id uuid NOT NULL REFERENCES orders.sales_orders(id),
  size_id uuid NOT NULL, colour_id uuid NOT NULL, sku text NOT NULL, title_snapshot text NOT NULL,
  qty int NOT NULL CHECK (qty > 0),
  unit_list_gross_minor bigint NOT NULL, discount_minor bigint NOT NULL DEFAULT 0,
  line_gross_minor bigint NOT NULL, line_net_minor bigint NOT NULL, line_vat_minor bigint NOT NULL,
  vat_rate_bps int NOT NULL,
  unit_cost_minor bigint,                    -- landed cost snapshot at allocation (Stage A), for COGS
  status text NOT NULL CHECK (status IN ('RESERVED','ALLOCATED','PICKED','PACKED','SHIPPED','DELIVERED','DELIVERY_FAILED','CANCELLED','RETURN_REQUESTED','RETURNED','REFUNDED')),
  version bigint NOT NULL DEFAULT 0,
  CHECK (line_gross_minor = line_net_minor + line_vat_minor)
);
CREATE TABLE orders.fulfilment_orders (
  id uuid PRIMARY KEY, order_id uuid NOT NULL REFERENCES orders.sales_orders(id),
  location_id uuid NOT NULL, status text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE orders.order_events (           -- append-only, partitioned monthly
  id uuid NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now(),
  order_id uuid NOT NULL, line_id uuid, event_type text NOT NULL,
  from_status text, to_status text, actor_type text NOT NULL, actor_id uuid, reason_code text, data jsonb,
  PRIMARY KEY (id, occurred_at)
) PARTITION BY RANGE (occurred_at);
```

## payments [0]
```sql
CREATE SCHEMA payments;
CREATE TABLE payments.payment_intents (
  id uuid PRIMARY KEY, order_id uuid NOT NULL, customer_id uuid NOT NULL,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0), currency char(3) NOT NULL DEFAULT 'ETB',
  provider text NOT NULL, method text NOT NULL,
  status text NOT NULL CHECK (status IN ('CREATED','REQUIRES_ACTION','PROCESSING','SUCCEEDED','FAILED','EXPIRED','CANCELLED','UNKNOWN')),
  risk_score numeric(5,2), risk_decision text,
  expires_at timestamptz NOT NULL,   -- deadline: the order's reservation expiry at intent creation minus PAYMENT_VERIFY_MARGIN_MINUTES; extending a reservation does not move it
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(), version bigint NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX one_live_intent_per_order ON payments.payment_intents (order_id)   -- SUCCEEDED included: a paid order never gets a second intent
  WHERE status IN ('CREATED','REQUIRES_ACTION','PROCESSING','UNKNOWN','SUCCEEDED');
CREATE TABLE payments.payment_attempts (
  id uuid PRIMARY KEY, intent_id uuid NOT NULL REFERENCES payments.payment_intents(id),
  provider text NOT NULL, provider_ref text NOT NULL, method text NOT NULL,
  status text NOT NULL CHECK (status IN ('INITIATED','PENDING_CUSTOMER','CONFIRMED','FAILED','TIMEOUT','UNKNOWN')),
  failure_code text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, provider_ref)
);
CREATE UNIQUE INDEX one_confirmed_attempt_per_intent ON payments.payment_attempts (intent_id) WHERE status = 'CONFIRMED';
CREATE TABLE payments.provider_events (      -- whitelisted fields only; no raw payload with personal data
  id uuid PRIMARY KEY, provider text NOT NULL, event_id text NOT NULL, event_type text NOT NULL,
  provider_ref text, status text, amount_minor bigint, currency char(3),
  signature_ok boolean, payload_hash text, received_at timestamptz NOT NULL DEFAULT now(), processed_at timestamptz,
  UNIQUE (provider, event_id)
);
CREATE TABLE payments.refunds (
  id uuid PRIMARY KEY, intent_id uuid NOT NULL REFERENCES payments.payment_intents(id),
  order_id uuid NOT NULL, order_line_id uuid,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0), currency char(3) NOT NULL DEFAULT 'ETB',
  reason_code text NOT NULL,
  status text NOT NULL CHECK (status IN ('REQUESTED','PENDING_APPROVAL','APPROVED','SUBMITTED','SUCCEEDED','FAILED','MANUAL_REQUIRED','REVERSED')),
  refund_mode text NOT NULL CHECK (refund_mode IN ('AUTOMATIC','DELAYED','MANUAL')),
  provider_ref text, approval_id uuid, requested_by_type text NOT NULL, requested_by_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(), settled_at timestamptz
);
-- Refund bound (SUM of APPROVED, SUBMITTED, SUCCEEDED per intent <= captured amount) is enforced by a constraint trigger: see sql/stage0_integrity.sql.
```

## ledger [0]
```sql
CREATE SCHEMA ledger;
CREATE TABLE ledger.accounts (
  id uuid PRIMARY KEY, code text NOT NULL UNIQUE, name text NOT NULL,
  type text NOT NULL CHECK (type IN ('ASSET','LIABILITY','REVENUE','CONTRA_REVENUE','EXPENSE')),
  normal_side text NOT NULL CHECK (normal_side IN ('DEBIT','CREDIT'))
);
CREATE TABLE ledger.periods (
  id uuid PRIMARY KEY, start_at timestamptz NOT NULL, end_at timestamptz NOT NULL,
  fiscal_label text NOT NULL, status text NOT NULL CHECK (status IN ('OPEN','CLOSED','LOCKED')),
  CHECK (end_at > start_at)
);
CREATE TABLE ledger.journal_entries (
  id uuid PRIMARY KEY, event_type text NOT NULL, source_ref text NOT NULL,
  posted_at timestamptz NOT NULL DEFAULT now(), period_id uuid NOT NULL REFERENCES ledger.periods(id), memo text,
  UNIQUE (event_type, source_ref)            -- idempotent posting
);
CREATE TABLE ledger.journal_lines (          -- append-only, partitioned monthly
  id uuid NOT NULL, entry_id uuid NOT NULL REFERENCES ledger.journal_entries(id),
  account_id uuid NOT NULL REFERENCES ledger.accounts(id),
  side text NOT NULL CHECK (side IN ('DEBIT','CREDIT')),
  amount_minor bigint NOT NULL CHECK (amount_minor > 0), currency char(3) NOT NULL DEFAULT 'ETB',
  type text NOT NULL, subtype text, posted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id, posted_at)
) PARTITION BY RANGE (posted_at);
-- Balanced entries (SUM(DEBIT) = SUM(CREDIT) per currency, checked at commit), append-only triggers and monthly partitions: see sql/stage0_integrity.sql.
```

## invoicing [0]
```sql
CREATE SCHEMA invoicing;
CREATE TABLE invoicing.number_series (
  doc_type text PRIMARY KEY CHECK (doc_type IN ('INVOICE','CREDIT_NOTE','DEBIT_NOTE')),
  prefix text NOT NULL, next_number bigint NOT NULL DEFAULT 1
);
CREATE TABLE invoicing.fiscal_documents (
  id uuid PRIMARY KEY, doc_type text NOT NULL, number_seq bigint NOT NULL, number text NOT NULL UNIQUE,
  order_id uuid NOT NULL, related_document_id uuid REFERENCES invoicing.fiscal_documents(id),
  status text NOT NULL CHECK (status IN ('DRAFT','ISSUED','SUBMITTED','REGISTERED','REJECTED','CANCEL_REQUESTED','CANCELLED','CANCEL_REJECTED')),
  issued_at timestamptz, local_date date, currency char(3) NOT NULL DEFAULT 'ETB',
  total_net_minor bigint NOT NULL, total_vat_minor bigint NOT NULL, total_gross_minor bigint NOT NULL,
  buyer_enc bytea,                           -- only fields the rules require; PII:identity
  authority_irn text, authority_rrn text, authority_qr text,
  payload jsonb NOT NULL, content_hash bytea NOT NULL, prev_hash bytea,
  provider_ref text, manual boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (doc_type, number_seq),
  CHECK (total_gross_minor = total_net_minor + total_vat_minor)
);
CREATE TABLE invoicing.fiscal_lines (
  document_id uuid NOT NULL REFERENCES invoicing.fiscal_documents(id), line_no int NOT NULL,
  description text NOT NULL, qty int NOT NULL, unit_net_minor bigint NOT NULL,
  vat_rate_bps int NOT NULL, net_minor bigint NOT NULL, vat_minor bigint NOT NULL, gross_minor bigint NOT NULL,
  PRIMARY KEY (document_id, line_no), CHECK (gross_minor = net_minor + vat_minor)
);
CREATE TABLE invoicing.fiscal_events (
  id uuid PRIMARY KEY, document_id uuid NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now(),
  event_type text NOT NULL, request_id text, data jsonb
);
CREATE TABLE invoicing.fiscal_queue (
  id uuid PRIMARY KEY, document_id uuid NOT NULL, operation text NOT NULL,
  attempts int NOT NULL DEFAULT 0, next_attempt_at timestamptz NOT NULL, last_error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
```

## delivery [0]
```sql
CREATE SCHEMA delivery;
CREATE TABLE delivery.delivery_zones (
  id uuid PRIMARY KEY, key text NOT NULL UNIQUE, name text NOT NULL,
  fee_minor bigint NOT NULL CHECK (fee_minor >= 0), polygon jsonb, active boolean NOT NULL DEFAULT true
);
CREATE TABLE delivery.deliveries (
  id uuid PRIMARY KEY, order_id uuid NOT NULL, partner text NOT NULL, tracking_no text,
  status text NOT NULL CHECK (status IN ('CREATED','HANDED_OVER','OUT_FOR_DELIVERY','DELIVERED','ATTEMPT_FAILED','RESCHEDULED','RETURNED_TO_SENDER','LOST','DAMAGED')),
  code_hash bytea NOT NULL, code_expires_at timestamptz, attempts int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(), delivered_at timestamptz
);
CREATE TABLE delivery.delivery_events (
  id uuid PRIMARY KEY, delivery_id uuid NOT NULL REFERENCES delivery.deliveries(id),
  event_type text NOT NULL, raw_code text, source text NOT NULL CHECK (source IN ('PARTNER','RIDER_SCAN','STAFF','SYSTEM')),
  occurred_at timestamptz NOT NULL DEFAULT now()
);
```

## Stage A tables
The DDL for every table below is in [DATA_SCHEMA_STAGE_A.md](DATA_SCHEMA_STAGE_A.md) (validated by `tests/sql/run.sh`). The table is kept as the index of what exists.

| Module | Tables |
|---|---|
| media | `media_assets` (id, kind, bucket, key, mime, bytes, width, height, sha256, uploaded_by, capture_source, edited bool, original_asset_id, approved_by, approved_at), `product_media` (colour_id, asset_id, shot_type, position) |
| purchasing | `purchases`, `purchase_lines`, `inbound_parcels`, `inbound_costs`, `purchase_attachments`, `purchase_claims` |
| receiving-qc | `receipts`, `stock_batches` (landed unit cost), `inspections`, `inspection_measurements`, `inspection_defects`, `nonconformances`, `sampling_plans` |
| returns | `return_cases`, `return_lines`, `return_inspections` |
| creators | `creators`, `looks`, `look_assets`, `look_items`, `closet_picks`, `content_licences`, `creator_contracts` |
| attribution | `attribution_touches`, `order_attributions`, `creator_codes` |
| content | `pages`, `blocks`, `page_versions`, `campaign_slots` |
| notifications | `templates`, `delivery_log`, `preferences`, `consents` |
| support | `cases`, `case_notes`, `view_as_sessions` |
| risk | `rules`, `decisions`, `labels` |
| search | `search_documents`, `synonyms`, `query_log` (no user ids) |
| warehouse | `tasks`, `scans` (client scan id unique) |
| identity | `privacy_requests`, `legal_holds` |
| analytics-events | `analytics.events` (partitioned monthly, BRIN on time) |

## Stage B to E tables
The DDL is in [DATA_SCHEMA_STAGE_B_TO_E.md](DATA_SCHEMA_STAGE_B_TO_E.md); append-only and balance triggers are in `docs/architecture/sql/stage_a_to_e_integrity.sql`. Index of what exists:

- **Stage A additions beyond the module table above:** `promotions.promotions`, `promotion_codes`, `promotion_usage`; `payments.provider_settlements`, `reconciliation_items`; `media.derived_assets`; `purchasing.parcel_purchases`, `cost_allocations`; `receiving_qc.receipt_lines`.
- **B:** `stored_value.stored_value_accounts`, `stored_value_entries`, `gift_cards`; `attribution.commission_entries`, `creator_statements`, `payout_batches`, `creator_payouts`, `withholding_rules`; `promotions.customer_segments`, `promotion_rules`, `promotion_budgets`.
- **C:** `reviews.reviews`, `review_votes`, `review_reports`, `review_decisions`; `social.follows`; `saved_items.saved_items`, `boards`; `fit.fit_feedback`, `fit_summaries`; `recommendations.recommendation_models`, `co_view_counts`, `recommendation_profiles`; `identity.privacy_consents`, `consent_link_requests`.
- **D:** `content.campaigns`, `campaign_items`; `creators.creator_tiers`, `creator_tier_assignments`, `look_ranking_rules`, `look_imports`; a `campaign_id` column on `attribution.attribution_touches` and `order_attributions` (ATT-012).
- **E:** `purchasing.demand_forecasts`, `demand_forecast_runs`, `purchase_suggestions`; `analytics.archive_manifests`, `archive_restores` (the only archivable tables are those named here); `inventory.stock_transfers`, `stock_transfer_lines`; `saved_items.board_shares`; `stored_value.loyalty_programs`, `loyalty_entries`, `corporate_card_orders`; `core.sites`, `site_switchovers`, `drill_records`.

The schema for analytics events is `analytics` (module spec and AGENTS), not `analytics_events`. Stage B `stored_value` DDL (`stored_value_accounts`, `stored_value_entries`, `gift_cards`) and Stage E `stored_value` DDL (`loyalty_programs`, `loyalty_entries`, `corporate_card_orders`) live in [DATA_SCHEMA_STAGE_B_TO_E.md](DATA_SCHEMA_STAGE_B_TO_E.md); Stage B adds nothing beyond this list for SVL-011 (gift-card void and adjustment use `stored_value_entries` and `approvals`).

## Roles and grants
Application role per module has rights only on its schema; ledger, order events, stock movements, audit log and fiscal tables are INSERT/SELECT only (no UPDATE or DELETE). The BI role is read-only on a replica or restricted views, never on `identity_vault`. Migrations run as a separate owner role.
