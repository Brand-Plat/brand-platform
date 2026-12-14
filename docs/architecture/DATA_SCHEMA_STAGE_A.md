# Data schema: Stage A tables (DDL)

Companion to [DATA_SCHEMA.md](DATA_SCHEMA.md). That file holds the Stage 0 DDL and the table list per stage; this file holds the Stage A DDL, written from the module specs. Same conventions: UUIDv7 keys supplied by the application, money in `*_minor bigint`, times `timestamptz` UTC, monthly `RANGE` partitioning on `occurred_at` (`timestamptz NOT NULL`, included in the composite primary key), status values `UPPER_SNAKE_CASE` with CHECK constraints, no foreign keys across module schemas (references to other modules are plain `uuid` columns named for what they hold), and `COMMENT ON COLUMN ... IS 'PII:<class>'` on every column in executable migrations (allowed classes: `identity`, `contact`, `location`, `financial`, `device`, `behavioural`, `none`, per [DATA_CONVENTIONS.md](DATA_CONVENTIONS.md) and [SECURITY_COMPLIANCE.md](../security/SECURITY_COMPLIANCE.md); unannotated columns in this reference DDL default to `PII:none`).

Physical column names `colour_id` and `size_id` in these tables hold `variantId` and `offerId` (ADR-0032). Application code and the API use `variantId` and `offerId` only.

This file is validated by `tests/sql/run.sh`, which loads every ```sql block in DATA_SCHEMA.md, then every ```sql block in this file, then the integrity layer. If you change a block, run the script.

## Contents

- [media \[A\]](#media-a)
- [purchasing \[A\]](#purchasing-a)
- [receiving_qc \[A\]](#receiving_qc-a)
- [returns \[A\]](#returns-a)
- [creators \[A\]](#creators-a)
- [attribution \[A\]](#attribution-a)
- [content \[A\]](#content-a)
- [notifications \[A\]](#notifications-a)
- [support \[A\]](#support-a)
- [risk \[A\]](#risk-a)
- [search \[A\]](#search-a)
- [warehouse \[A\]](#warehouse-a)
- [identity additions \[A\]](#identity-additions-a)
- [promotions \[A\]](#promotions-a)
- [payments additions \[A\]](#payments-additions-a)
- [analytics \[A\]](#analytics-a)

## media [A]
```sql
CREATE SCHEMA media;
CREATE TABLE media.media_assets (
  id uuid PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('PRODUCT_PHOTO','LOOK_PHOTO','PAGE_IMAGE','PURCHASE_ATTACHMENT')),   -- PURCHASE_ATTACHMENT is internal, never returned by the media API
  visibility text NOT NULL CHECK (visibility IN ('PUBLIC','PRIVATE')),
  bucket text NOT NULL, object_key text NOT NULL,
  mime text NOT NULL, bytes bigint NOT NULL CHECK (bytes > 0),
  width int, height int,
  sha256 bytea NOT NULL CHECK (octet_length(sha256) = 32),
  status text NOT NULL CHECK (status IN ('RESERVED','PROCESSING','READY','APPROVED','REJECTED','ARCHIVED')),   -- RESERVED and ARCHIVED are internal
  capture_source text CHECK (capture_source IN ('PHONE_CAMERA','SUPPLIER_SAMPLE','CREATOR_SUPPLIED')),
  edited boolean NOT NULL DEFAULT false,
  original_asset_id uuid REFERENCES media.media_assets(id),
  rejection_reason text,
  uploaded_by uuid NOT NULL, uploaded_at timestamptz NOT NULL DEFAULT now(),
  approved_by uuid, approved_at timestamptz,
  UNIQUE (bucket, object_key),
  CHECK (approved_by IS NULL OR approved_by <> uploaded_by OR edited = false),
  CHECK ((status = 'APPROVED') = (approved_by IS NOT NULL AND approved_at IS NOT NULL))
);
CREATE INDEX media_assets_sha256 ON media.media_assets (sha256) WHERE status = 'APPROVED';
CREATE TABLE media.derived_assets (
  id uuid PRIMARY KEY, asset_id uuid NOT NULL REFERENCES media.media_assets(id),
  size_name text NOT NULL CHECK (size_name IN ('THUMBNAIL','CARD','DETAIL','ZOOM')),
  format text NOT NULL CHECK (format IN ('WEBP','JPEG')),
  object_key text NOT NULL, bytes bigint NOT NULL CHECK (bytes > 0), width int NOT NULL, height int NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (asset_id, size_name, format)
);
CREATE TABLE media.product_media (
  id uuid PRIMARY KEY,
  colour_id uuid NOT NULL,                   -- variantId (catalogue.product_colours.id)
  asset_id uuid NOT NULL REFERENCES media.media_assets(id),
  shot_type text NOT NULL CHECK (shot_type IN ('FRONT','BACK','DETAIL','ON_MODEL','FLAT','LABEL')),
  position int NOT NULL CHECK (position >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (colour_id, asset_id),
  UNIQUE (colour_id, position) DEFERRABLE INITIALLY DEFERRED
);
```

## purchasing [A]
```sql
CREATE SCHEMA purchasing;
CREATE TABLE purchasing.purchases (
  id uuid PRIMARY KEY, reference text NOT NULL UNIQUE,
  seller text NOT NULL, seller_order_ref text,
  status text NOT NULL CHECK (status IN ('PLANNED','ORDERED','PAID','DISPATCHED_BY_SELLER','IN_TRANSIT','ARRIVED','PARTIALLY_RECEIVED','RECEIVED','CLOSED','CANCELLED','DISPUTED')),   -- STATE_MACHINES.md section 10
  foreign_currency char(3) NOT NULL, exchange_rate_micro bigint NOT NULL CHECK (exchange_rate_micro > 0),
  payment_method_note text, ordered_on date,
  created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE purchasing.purchase_lines (
  id uuid PRIMARY KEY, purchase_id uuid NOT NULL REFERENCES purchasing.purchases(id),
  colour_id uuid,                            -- variantId when the item is already in the catalogue
  free_description text,
  size_id uuid,                              -- offerId when known; size runs use size_run
  size_run jsonb,
  quantity int NOT NULL CHECK (quantity > 0),
  unit_price_foreign_minor bigint NOT NULL CHECK (unit_price_foreign_minor >= 0),
  cost_etb_minor bigint NOT NULL CHECK (cost_etb_minor >= 0),
  received_quantity int NOT NULL DEFAULT 0 CHECK (received_quantity >= 0),
  CHECK (colour_id IS NOT NULL OR free_description IS NOT NULL)
);
CREATE INDEX purchase_lines_purchase ON purchasing.purchase_lines (purchase_id);
CREATE TABLE purchasing.inbound_parcels (
  id uuid PRIMARY KEY, carrier text NOT NULL, tracking_ref text,
  weight_grams int CHECK (weight_grams > 0), volume_cm3 bigint CHECK (volume_cm3 > 0),
  declared_value_minor bigint CHECK (declared_value_minor >= 0),
  status text NOT NULL CHECK (status IN ('EXPECTED','ARRIVED','CLEARED','RECEIVED')),
  expected_on date, cleared_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE purchasing.parcel_purchases (
  parcel_id uuid NOT NULL REFERENCES purchasing.inbound_parcels(id),
  purchase_id uuid NOT NULL REFERENCES purchasing.purchases(id),
  PRIMARY KEY (parcel_id, purchase_id)
);
CREATE TABLE purchasing.inbound_costs (
  id uuid PRIMARY KEY, parcel_id uuid NOT NULL REFERENCES purchasing.inbound_parcels(id),
  cost_type text NOT NULL CHECK (cost_type IN ('FREIGHT','INSURANCE','DUTY','SURTAX','CLEARING','HANDLING','BANK_CHARGES')),
  amount_minor bigint NOT NULL CHECK (amount_minor >= 0),
  allocation_basis text NOT NULL CHECK (allocation_basis IN ('VALUE','WEIGHT','VOLUME','QUANTITY')),
  entered_by uuid NOT NULL, entered_at timestamptz NOT NULL DEFAULT now(),
  finalised_at timestamptz
);
CREATE TABLE purchasing.cost_allocations (
  inbound_cost_id uuid NOT NULL REFERENCES purchasing.inbound_costs(id),
  purchase_line_id uuid NOT NULL REFERENCES purchasing.purchase_lines(id),
  amount_minor bigint NOT NULL CHECK (amount_minor >= 0),
  PRIMARY KEY (inbound_cost_id, purchase_line_id)
);
CREATE TABLE purchasing.purchase_attachments (
  id uuid PRIMARY KEY, purchase_id uuid NOT NULL REFERENCES purchasing.purchases(id),
  asset_id uuid NOT NULL,                    -- media.media_assets.id (private)
  attachment_type text NOT NULL CHECK (attachment_type IN ('INVOICE_PHOTO','CHAT_SCREENSHOT','PAYMENT_PROOF','PACKING_LIST','OTHER')),
  uploaded_by uuid NOT NULL, uploaded_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE purchasing.purchase_claims (
  id uuid PRIMARY KEY, purchase_line_id uuid NOT NULL REFERENCES purchasing.purchase_lines(id),
  claim_type text NOT NULL CHECK (claim_type IN ('WRONG_ITEM','SHORT_SHIPMENT','DAMAGED')),
  status text NOT NULL CHECK (status IN ('OPEN','ACCEPTED','REJECTED','SETTLED')),
  quantity int NOT NULL CHECK (quantity > 0), expected_remedy text NOT NULL CHECK (expected_remedy IN ('REFUND','REPLACEMENT','CREDIT')),
  evidence_asset_ids uuid[] NOT NULL DEFAULT '{}',
  opened_by uuid NOT NULL, opened_at timestamptz NOT NULL DEFAULT now(), resolved_at timestamptz, resolution_note text
);
```

## receiving_qc [A]
```sql
CREATE SCHEMA receiving_qc;
CREATE TABLE receiving_qc.receipts (
  id uuid PRIMARY KEY, parcel_id uuid, counted_by uuid NOT NULL,
  client_receipt_id uuid NOT NULL UNIQUE,    -- offline replay key (QC-009)
  received_at timestamptz NOT NULL DEFAULT now(), note text
);
CREATE TABLE receiving_qc.receipt_lines (
  id uuid PRIMARY KEY, receipt_id uuid NOT NULL REFERENCES receiving_qc.receipts(id),
  purchase_line_id uuid, size_id uuid,       -- offerId; NULL while unidentified (PUR-007)
  expected_quantity int NOT NULL DEFAULT 0 CHECK (expected_quantity >= 0),
  counted_quantity int NOT NULL CHECK (counted_quantity >= 0),
  placeholder_description text,
  CHECK (size_id IS NOT NULL OR placeholder_description IS NOT NULL)
);
CREATE TABLE receiving_qc.stock_batches (
  id uuid PRIMARY KEY, receipt_line_id uuid NOT NULL REFERENCES receiving_qc.receipt_lines(id),
  size_id uuid, quantity int NOT NULL CHECK (quantity > 0),
  status text NOT NULL CHECK (status IN ('IN_QC','ACCEPTED','ACCEPTED_WITH_CONCESSION','REWORK','HOLD','REJECTED')),
  unit_cost_minor bigint CHECK (unit_cost_minor >= 0),   -- landed, set by landed_cost.finalised
  concession_text text, concession_approved_by uuid,
  decided_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'ACCEPTED_WITH_CONCESSION' OR concession_text IS NOT NULL)
);
CREATE TABLE receiving_qc.sampling_plans (
  id uuid PRIMARY KEY, key text NOT NULL UNIQUE, name text NOT NULL,
  bands jsonb NOT NULL,                      -- [{lot_min,lot_max,sample_size,accept:{critical,major,minor},reject:{...}}]
  active boolean NOT NULL DEFAULT true
);
CREATE TABLE receiving_qc.inspections (
  id uuid PRIMARY KEY, batch_id uuid NOT NULL REFERENCES receiving_qc.stock_batches(id),
  plan_id uuid NOT NULL REFERENCES receiving_qc.sampling_plans(id),
  client_inspection_id uuid NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','COMPLETED')),   -- STATE_MACHINES.md section 11
  sample_size int NOT NULL CHECK (sample_size > 0),
  proposed_decision text CHECK (proposed_decision IN ('ACCEPTED','REWORK','REJECTED','HOLD')),
  inspector_id uuid NOT NULL, inspected_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE receiving_qc.inspection_measurements (
  id uuid PRIMARY KEY, inspection_id uuid NOT NULL REFERENCES receiving_qc.inspections(id),
  sample_no int NOT NULL CHECK (sample_no > 0), measurement_key text NOT NULL,
  measured_mm int NOT NULL CHECK (measured_mm > 0), chart_mm int NOT NULL CHECK (chart_mm > 0), passed boolean NOT NULL,
  CONSTRAINT uq_inspection_measurements_sample_key UNIQUE (inspection_id, sample_no, measurement_key)
);
CREATE TABLE receiving_qc.inspection_defects (
  id uuid PRIMARY KEY, inspection_id uuid NOT NULL REFERENCES receiving_qc.inspections(id),
  sample_no int NOT NULL CHECK (sample_no > 0),
  defect_class text NOT NULL CHECK (defect_class IN ('CRITICAL','MAJOR','MINOR')),
  description text NOT NULL, photo_asset_id uuid
);
CREATE TABLE receiving_qc.nonconformances (
  id uuid PRIMARY KEY, batch_id uuid NOT NULL REFERENCES receiving_qc.stock_batches(id),
  status text NOT NULL CHECK (status IN ('OPEN','CLOSED')),
  cause text, owner_id uuid, corrective_action text, purchase_claim_id uuid,
  closing_note text, opened_at timestamptz NOT NULL DEFAULT now(), closed_at timestamptz,
  CHECK (status = 'OPEN' OR closing_note IS NOT NULL)
);
```

## returns [A]
```sql
CREATE SCHEMA returns;
CREATE TABLE returns.return_cases (
  id uuid PRIMARY KEY, case_no text NOT NULL UNIQUE,
  order_id uuid NOT NULL, customer_id uuid NOT NULL,
  status text NOT NULL CHECK (status IN ('REQUESTED','APPROVED','PICKUP_BOOKED','IN_TRANSIT','RECEIVED','INSPECTED','REFUND_PENDING','REFUNDED','REJECTED','EXPIRED','LOST','REFUND_DENIED')),   -- STATE_MACHINES.md section 6
  reason_code text NOT NULL, customer_note text,
  window_ends_at timestamptz NOT NULL,
  created_by_staff uuid, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX return_cases_order ON returns.return_cases (order_id);
CREATE TABLE returns.return_lines (
  id uuid PRIMARY KEY, return_id uuid NOT NULL REFERENCES returns.return_cases(id),
  order_line_id uuid NOT NULL, offer_ref uuid NOT NULL,   -- offerId
  quantity int NOT NULL CHECK (quantity > 0),
  refund_minor bigint NOT NULL CHECK (refund_minor >= 0),
  UNIQUE (return_id, order_line_id)
);
CREATE TABLE returns.return_inspections (
  id uuid PRIMARY KEY, return_line_id uuid NOT NULL REFERENCES returns.return_lines(id),
  received boolean NOT NULL,
  grade char(1) CHECK (grade IN ('A','B','C','D')),   -- BR-RET-006: A as new, B minor imperfection, C needs cleaning, D damaged
  CHECK (received = (grade IS NOT NULL)),
  deduction_minor bigint NOT NULL DEFAULT 0 CHECK (deduction_minor >= 0),
  note text, photo_asset_ids uuid[] NOT NULL DEFAULT '{}',
  inspector_id uuid NOT NULL, inspected_at timestamptz NOT NULL DEFAULT now()
);
```

## creators [A]
```sql
CREATE SCHEMA creators;
CREATE TABLE creators.creators (
  id uuid PRIMARY KEY, handle text NOT NULL UNIQUE CHECK (handle ~ '^[a-z0-9_]{3,30}$'),
  display_name text NOT NULL, bio text, avatar_asset_id uuid,
  status text NOT NULL CHECK (status IN ('PROSPECT','ONBOARDING','ACTIVE','PAUSED','TERMINATED')),   -- STATE_MACHINES.md section 13
  links jsonb NOT NULL DEFAULT '[]', adult_confirmed_by uuid, adult_confirmed_at timestamptz,   -- CRT-001; contact details live in the vault
  customer_id uuid,                          -- optional link to a customer account
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE creators.creator_contracts (
  id uuid PRIMARY KEY, creator_id uuid NOT NULL REFERENCES creators.creators(id),
  rate_bps int NOT NULL CHECK (rate_bps BETWEEN 0 AND 5000),   -- ATT contract rate: 0 to 5000
  cookie_window_days int NOT NULL CHECK (cookie_window_days > 0),
  fixed_fee_minor bigint NOT NULL DEFAULT 0 CHECK (fixed_fee_minor >= 0),
  scope text NOT NULL DEFAULT 'LOOK_ITEMS_ONLY' CHECK (scope IN ('LOOK_ITEMS_ONLY','ALL_ATTRIBUTED')),   -- BR-CRE-007
  status text NOT NULL CHECK (status IN ('DRAFT','ACTIVE','ENDED')),
  starts_on date NOT NULL, ends_on date,
  document_asset_id uuid, signed_at timestamptz,
  created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_on IS NULL OR ends_on > starts_on)
);
CREATE TABLE creators.looks (
  id uuid PRIMARY KEY, creator_id uuid NOT NULL REFERENCES creators.creators(id),
  title text NOT NULL, description text,
  status text NOT NULL CHECK (status IN ('DRAFT','IN_REVIEW','AWAITING_CREATOR','APPROVED','SCHEDULED','PUBLISHED','UNPUBLISHED','ARCHIVED','REJECTED')),   -- STATE_MACHINES.md section 12
  disclosure_label text,                     -- fixed list (CRT-006); required before PUBLISHED
  creator_approved_at timestamptz, creator_approval_ref text,   -- CRT-005
  curated_by uuid, publish_at timestamptz, published_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE creators.look_assets (
  look_id uuid NOT NULL REFERENCES creators.looks(id), asset_id uuid NOT NULL, position int NOT NULL CHECK (position >= 0),
  PRIMARY KEY (look_id, asset_id)
);
CREATE TABLE creators.look_items (
  look_id uuid NOT NULL REFERENCES creators.looks(id), colour_id uuid NOT NULL,  -- variantId
  size_id uuid,                              -- offerId, the exact item shown
  note text, position int NOT NULL CHECK (position >= 0),
  PRIMARY KEY (look_id, colour_id)
);
CREATE TABLE creators.closet_picks (
  creator_id uuid NOT NULL REFERENCES creators.creators(id), colour_id uuid NOT NULL,
  note text, position int NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (creator_id, colour_id)
);
CREATE TABLE creators.content_licences (
  id uuid PRIMARY KEY, creator_id uuid NOT NULL REFERENCES creators.creators(id),
  scope text NOT NULL CHECK (scope IN ('SITE','APP','SOCIAL','PAID_ADS')),
  territory text NOT NULL DEFAULT 'ET', exclusive boolean NOT NULL DEFAULT false, asset_ids uuid[] NOT NULL DEFAULT '{}',
  starts_on date NOT NULL, ends_on date, revoked_at timestamptz,
  CHECK (ends_on IS NULL OR ends_on > starts_on)
);
```

## attribution [A]
```sql
CREATE SCHEMA attribution;
CREATE TABLE attribution.creator_codes (
  id uuid PRIMARY KEY, creator_id uuid NOT NULL, code text NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9]{4,20}$'),
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','SUSPENDED','EXPIRED')), expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE attribution.attribution_touches (
  id uuid PRIMARY KEY, session_key text NOT NULL, customer_id uuid,
  creator_id uuid NOT NULL, look_id uuid, source text NOT NULL CHECK (source IN ('LOOK','CREATOR_PAGE','CODE','LINK')),
  touched_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX attribution_touches_session ON attribution.attribution_touches (session_key, touched_at DESC);
CREATE TABLE attribution.order_attributions (
  order_id uuid PRIMARY KEY, creator_id uuid NOT NULL, touch_id uuid REFERENCES attribution.attribution_touches(id),
  method text NOT NULL CHECK (method IN ('LAST_TOUCH','CODE')),
  attributed_at timestamptz NOT NULL DEFAULT now(), reversed_at timestamptz
);
```

## content [A]
```sql
CREATE SCHEMA content;
CREATE TABLE content.pages (
  id uuid PRIMARY KEY, slug text NOT NULL UNIQUE, title text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('HOME','LANDING','POLICY','HELP','SIZE_GUIDE')),
  published_version_id uuid, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE content.page_versions (
  id uuid PRIMARY KEY, page_id uuid NOT NULL REFERENCES content.pages(id), version_no int NOT NULL CHECK (version_no > 0),
  status text NOT NULL CHECK (status IN ('DRAFT','IN_REVIEW','PUBLISHED','ARCHIVED')),   -- CNT-001
  effective_from timestamptz,                 -- policy pages (CNT-007); orders reference the version in force
  publish_at timestamptz, unpublish_at timestamptz,   -- scheduled in Africa/Addis_Ababa, stored UTC (CNT-004)
  created_by uuid NOT NULL, approved_by uuid, published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (page_id, version_no),
  CHECK (approved_by IS NULL OR approved_by <> created_by)
);
CREATE TABLE content.blocks (
  id uuid PRIMARY KEY, page_version_id uuid NOT NULL REFERENCES content.page_versions(id),
  block_type text NOT NULL, position int NOT NULL CHECK (position >= 0), data jsonb NOT NULL,
  UNIQUE (page_version_id, position)
);
CREATE TABLE content.campaign_slots (
  id uuid PRIMARY KEY, slot_key text NOT NULL, page_version_id uuid NOT NULL REFERENCES content.page_versions(id),
  priority int NOT NULL DEFAULT 0, starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL, CHECK (ends_at > starts_at)
);
```

## notifications [A]
```sql
CREATE SCHEMA notifications;
CREATE TABLE notifications.templates (
  id uuid PRIMARY KEY, key text NOT NULL, channel text NOT NULL CHECK (channel IN ('SMS','IN_APP','PUSH','EMAIL')),
  locale text NOT NULL DEFAULT 'en', type text NOT NULL CHECK (type IN ('TRANSACTIONAL','SECURITY','MARKETING')),
  subject text, body text NOT NULL, placeholders text[] NOT NULL DEFAULT '{}', version int NOT NULL DEFAULT 1 CHECK (version > 0),
  status text NOT NULL CHECK (status IN ('DRAFT','PUBLISHED','RETIRED')),
  UNIQUE (key, channel, locale, version)
);
CREATE TABLE notifications.delivery_log (
  id uuid PRIMARY KEY, template_key text NOT NULL, channel text NOT NULL CHECK (channel IN ('SMS','IN_APP','PUSH','EMAIL')), recipient_ref uuid NOT NULL,
  dedupe_key text NOT NULL UNIQUE, provider text, provider_message_id text,
  state text NOT NULL CHECK (state IN ('QUEUED','SENT','DELIVERED','FAILED','SUPPRESSED')),
  failure_code text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE notifications.preferences (
  customer_id uuid NOT NULL, channel text NOT NULL CHECK (channel IN ('SMS','IN_APP','PUSH','EMAIL')),
  category text NOT NULL CHECK (category IN ('TRANSACTIONAL','MARKETING')), enabled boolean NOT NULL,   -- SECURITY cannot be switched off and has no row
  updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (customer_id, channel, category)
);
CREATE TABLE notifications.consents (
  id uuid PRIMARY KEY, customer_id uuid NOT NULL, channel text NOT NULL CHECK (channel IN ('SMS','EMAIL')),
  purpose text NOT NULL CHECK (purpose IN ('MARKETING_SMS','MARKETING_EMAIL')), granted boolean NOT NULL,
  CHECK ((purpose = 'MARKETING_SMS') = (channel = 'SMS')),
  text_version text NOT NULL, source text NOT NULL, recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX consents_latest ON notifications.consents (customer_id, channel, purpose, recorded_at DESC);
```

## support [A]
```sql
CREATE SCHEMA support;
CREATE TABLE support.cases (
  id uuid PRIMARY KEY, case_no text NOT NULL UNIQUE, customer_id uuid, order_id uuid,
  channel text NOT NULL CHECK (channel IN ('PHONE','TELEGRAM','EMAIL','IN_APP','WALK_IN')),
  category text NOT NULL, status text NOT NULL CHECK (status IN ('OPEN','PENDING_CUSTOMER','PENDING_INTERNAL','RESOLVED','CLOSED')),   -- STATE_MACHINES.md section 14
  assignee_id uuid, subject text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), resolved_at timestamptz
);
CREATE TABLE support.case_notes (
  id uuid PRIMARY KEY, case_id uuid NOT NULL REFERENCES support.cases(id), author_id uuid NOT NULL,
  visibility text NOT NULL CHECK (visibility IN ('INTERNAL','CUSTOMER')), body text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE support.view_as_sessions (
  id uuid PRIMARY KEY, staff_id uuid NOT NULL, customer_id uuid NOT NULL, case_id uuid NOT NULL REFERENCES support.cases(id),
  reason text NOT NULL, started_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL, ended_at timestamptz,
  CHECK (expires_at > started_at)
);
```

## risk [A]
```sql
CREATE SCHEMA risk;
CREATE TABLE risk.rules (
  id uuid PRIMARY KEY, key text NOT NULL, version int NOT NULL CHECK (version > 0),
  status text NOT NULL CHECK (status IN ('DRAFT','ACTIVE','INACTIVE')),
  definition jsonb NOT NULL, action text NOT NULL CHECK (action IN ('ALLOW','STEP_UP','REVIEW','BLOCK')),
  last_dry_run_id uuid,                      -- activation needs a DONE dry run (RISK_DRY_RUN_REQUIRED)
  created_by uuid NOT NULL, approved_by uuid, activated_at timestamptz,
  UNIQUE (key, version), CHECK (approved_by IS NULL OR approved_by <> created_by)
);
CREATE TABLE risk.decisions (
  id uuid PRIMARY KEY, subject_type text NOT NULL CHECK (subject_type IN ('CHECKOUT','PAYMENT','RETURN','LOGIN')), subject_id uuid NOT NULL,
  rule_id uuid REFERENCES risk.rules(id), outcome text NOT NULL CHECK (outcome IN ('ALLOW','STEP_UP','REVIEW','BLOCK')),
  dry_run boolean NOT NULL DEFAULT false, signals jsonb NOT NULL DEFAULT '{}', decided_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX decisions_subject ON risk.decisions (subject_type, subject_id);
CREATE TABLE risk.dry_runs (
  id uuid PRIMARY KEY, rule_id uuid NOT NULL REFERENCES risk.rules(id),
  status text NOT NULL CHECK (status IN ('QUEUED','RUNNING','DONE','FAILED')),
  sample_size int, hits int, false_positives int, missed_fraud int,
  requested_by uuid NOT NULL, requested_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz
);
CREATE TABLE risk.risk_reviews (
  id uuid PRIMARY KEY, decision_id uuid NOT NULL REFERENCES risk.decisions(id), subject_type text NOT NULL, subject_id uuid NOT NULL,
  status text NOT NULL CHECK (status IN ('OPEN','APPROVED','REJECTED','INFO_REQUESTED')),
  opened_at timestamptz NOT NULL DEFAULT now(), due_at timestamptz NOT NULL, decided_by uuid, decided_at timestamptz,
  CHECK (status = 'OPEN' OR decided_by IS NOT NULL)
);
CREATE TABLE risk.labels (
  id uuid PRIMARY KEY, decision_id uuid NOT NULL REFERENCES risk.decisions(id),
  label text NOT NULL CHECK (label IN ('GOOD','FRAUD','ABUSE','UNKNOWN')), labelled_by uuid NOT NULL, labelled_at timestamptz NOT NULL DEFAULT now()
);
```

## search [A]
```sql
CREATE SCHEMA search;
CREATE TABLE search.search_documents (
  product_id uuid PRIMARY KEY, title text NOT NULL, brand text NOT NULL, category_path text NOT NULL, attributes jsonb NOT NULL DEFAULT '{}',
  tsv tsvector NOT NULL, popularity_score numeric(8,4) NOT NULL DEFAULT 0, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX search_documents_tsv ON search.search_documents USING gin (tsv);
CREATE TABLE search.synonyms (
  id uuid PRIMARY KEY, term text NOT NULL UNIQUE, equivalents text[] NOT NULL CHECK (cardinality(equivalents) > 0), created_by uuid NOT NULL
);
CREATE TABLE search.query_log (          -- no user ids by design
  id uuid PRIMARY KEY, query_text text NOT NULL, result_count int NOT NULL CHECK (result_count >= 0), clicked_product_id uuid, at timestamptz NOT NULL DEFAULT now()
);
```

## warehouse [A]
```sql
CREATE SCHEMA warehouse;
CREATE TABLE warehouse.tasks (
  id uuid PRIMARY KEY, kind text NOT NULL CHECK (kind IN ('PICK','PACK','HANDOVER','RECEIVE','RETURN_RECEIPT','COUNT','EXCEPTION','TRANSFER_DISPATCH','TRANSFER_RECEIVE')),
  status text NOT NULL CHECK (status IN ('OPEN','ASSIGNED','IN_PROGRESS','DONE','EXCEPTION')),   -- WHS-001
  order_id uuid, assignee_id uuid, payload jsonb NOT NULL DEFAULT '{}',   -- count tasks carry no expected quantity (WHS-006)
  exception_code text, created_at timestamptz NOT NULL DEFAULT now(), assigned_at timestamptz, done_at timestamptz,
  CHECK (status NOT IN ('ASSIGNED','IN_PROGRESS') OR assignee_id IS NOT NULL)
);
CREATE INDEX tasks_open ON warehouse.tasks (kind, created_at) WHERE status = 'OPEN';
CREATE TABLE warehouse.scans (
  id uuid PRIMARY KEY, client_scan_id uuid NOT NULL UNIQUE, task_id uuid REFERENCES warehouse.tasks(id),
  barcode text NOT NULL, staff_id uuid NOT NULL, scanned_at timestamptz NOT NULL, received_at timestamptz NOT NULL DEFAULT now(),
  result text NOT NULL CHECK (result IN ('OK','WRONG_ITEM','UNKNOWN_BARCODE','DUPLICATE'))
);
```

## identity additions [A]
```sql
CREATE TABLE identity.privacy_requests (
  id uuid PRIMARY KEY, customer_id uuid NOT NULL, kind text NOT NULL CHECK (kind IN ('ACCESS','EXPORT','CORRECTION','DELETION','OBJECTION')),
  status text NOT NULL CHECK (status IN ('RECEIVED','VERIFIED','ON_HOLD','PROCESSING','COMPLETED','REJECTED')),   -- STATE_MACHINES.md section 17
  rejection_reason text, due_at timestamptz NOT NULL, received_at timestamptz NOT NULL DEFAULT now(), completed_at timestamptz,
  CHECK (status <> 'REJECTED' OR rejection_reason IS NOT NULL)
);
CREATE TABLE identity.legal_holds (
  id uuid PRIMARY KEY, customer_id uuid NOT NULL, reason text NOT NULL, placed_by uuid NOT NULL,
  placed_at timestamptz NOT NULL DEFAULT now(), released_at timestamptz
);
```

## promotions [A]
```sql
CREATE SCHEMA promotions;
CREATE TABLE promotions.promotions (
  id uuid PRIMARY KEY, name text NOT NULL,
  type text NOT NULL CHECK (type IN ('PERCENTAGE','FIXED_AMOUNT','FREE_DELIVERY')),
  percent_bps int CHECK (percent_bps BETWEEN 1 AND 10000), fixed_off_minor bigint CHECK (fixed_off_minor > 0),
  scope text NOT NULL CHECK (scope IN ('ALL','CATEGORY','BRAND','COLOUR')), scope_ref uuid,
  min_basket_minor bigint NOT NULL DEFAULT 0 CHECK (min_basket_minor >= 0),
  excludes_sale_items boolean NOT NULL DEFAULT true,
  starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL,
  status text NOT NULL CHECK (status IN ('DRAFT','SCHEDULED','ACTIVE','PAUSED','ENDED')),   -- approval, when needed, is a permissions.approvals row
  created_by uuid NOT NULL, approved_by uuid, created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at),
  CHECK ((type = 'PERCENTAGE') = (percent_bps IS NOT NULL)),
  CHECK ((type = 'FIXED_AMOUNT') = (fixed_off_minor IS NOT NULL)),
  CHECK ((scope = 'ALL') = (scope_ref IS NULL)),
  CHECK (approved_by IS NULL OR approved_by <> created_by)
);
CREATE TABLE promotions.promotion_codes (
  id uuid PRIMARY KEY, promotion_id uuid NOT NULL REFERENCES promotions.promotions(id),
  code_lower text NOT NULL UNIQUE CHECK (code_lower = lower(code_lower)),
  creator_id uuid,                           -- creator codes are codes owned by a creator
  max_uses int CHECK (max_uses > 0), max_uses_per_customer int CHECK (max_uses_per_customer > 0),
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','DISABLED'))
);
CREATE TABLE promotions.promotion_usage (
  id uuid PRIMARY KEY, promotion_id uuid NOT NULL REFERENCES promotions.promotions(id),
  code_id uuid REFERENCES promotions.promotion_codes(id),
  customer_id uuid NOT NULL, checkout_id uuid NOT NULL, order_id uuid,
  status text NOT NULL CHECK (status IN ('RESERVED','CONFIRMED','RELEASED')),
  discount_minor bigint NOT NULL CHECK (discount_minor >= 0),
  reserved_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (promotion_id, checkout_id)
);
CREATE INDEX promotion_usage_counts ON promotions.promotion_usage (promotion_id, code_id, customer_id) WHERE status IN ('RESERVED','CONFIRMED');
```

## payments additions [A]
```sql
CREATE TABLE payments.provider_settlements (
  id uuid PRIMARY KEY, provider text NOT NULL, settlement_ref text NOT NULL,
  period_start date NOT NULL, period_end date NOT NULL,
  gross_minor bigint NOT NULL, fee_minor bigint NOT NULL CHECK (fee_minor >= 0), net_minor bigint NOT NULL,
  bank_statement_ref text, status text NOT NULL CHECK (status IN ('IMPORTED','MATCHED','EXCEPTION')),
  imported_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, settlement_ref), CHECK (net_minor = gross_minor - fee_minor)
);
CREATE TABLE payments.reconciliation_items (
  id uuid PRIMARY KEY, run_date date NOT NULL,
  kind text NOT NULL CHECK (kind IN ('CAPTURED_NO_ORDER','ORDER_NO_PAYMENT','AMOUNT_MISMATCH','UNMATCHED_SETTLEMENT','UNMATCHED_BANK_LINE')),
  intent_id uuid, order_id uuid, settlement_id uuid REFERENCES payments.provider_settlements(id),
  expected_minor bigint, actual_minor bigint,
  status text NOT NULL CHECK (status IN ('OPEN','RESOLVED','WRITTEN_OFF')),
  owner_id uuid, due_at timestamptz NOT NULL, resolution_note text, resolved_at timestamptz,
  CHECK (status = 'OPEN' OR resolution_note IS NOT NULL)
);
CREATE UNIQUE INDEX reconciliation_items_open_once ON payments.reconciliation_items (run_date, kind, COALESCE(intent_id, order_id, settlement_id)) WHERE status = 'OPEN';
```

## analytics [A]
```sql
CREATE SCHEMA analytics;
CREATE TABLE analytics.events (
  id uuid NOT NULL, occurred_at timestamptz NOT NULL, name text NOT NULL, session_key text, customer_id uuid,
  properties jsonb NOT NULL DEFAULT '{}', PRIMARY KEY (id, occurred_at)
) PARTITION BY RANGE (occurred_at);
CREATE TABLE analytics.events_default PARTITION OF analytics.events DEFAULT;
CREATE INDEX events_time_brin ON analytics.events USING brin (occurred_at);
```
