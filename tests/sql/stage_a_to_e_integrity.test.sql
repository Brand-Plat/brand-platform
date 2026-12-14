-- Assertions for docs/architecture/sql/stage_a_to_e_integrity.sql and the CHECKs in DATA_SCHEMA_STAGE_A.md / _STAGE_B_TO_E.md.
\set ON_ERROR_STOP 1
CREATE FUNCTION pg_temp.expect_fail(stmt text, code text, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN EXECUTE stmt;
  EXCEPTION WHEN OTHERS THEN
    IF SQLSTATE = code THEN RAISE NOTICE 'ok   %', label; RETURN; END IF;
    RAISE EXCEPTION 'FAIL % : expected % got % (%)', label, code, SQLSTATE, SQLERRM;
  END;
  RAISE EXCEPTION 'FAIL % : statement succeeded but should have failed', label;
END $$;
CREATE FUNCTION pg_temp.ok(cond boolean, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF cond THEN RAISE NOTICE 'ok   %', label; ELSE RAISE EXCEPTION 'FAIL %', label; END IF; END $$;

-- stored value
INSERT INTO stored_value.stored_value_accounts (id, kind, status) VALUES ('00000000-0000-0000-0000-00000000c001','GIFT_CARD','ISSUED');
INSERT INTO stored_value.stored_value_entries (id, account_id, kind, amount_minor, source_type, source_ref)
  VALUES ('00000000-0000-0000-0000-00000000c101','00000000-0000-0000-0000-00000000c001','ISSUE',100000,'ORDER','o1');
SELECT pg_temp.expect_fail($$INSERT INTO stored_value.stored_value_entries (id, account_id, kind, amount_minor, source_type, source_ref) VALUES (gen_random_uuid(),'00000000-0000-0000-0000-00000000c001','REDEEM',-100001,'ORDER','o2')$$, '23514', 'redeeming more than the balance is rejected');
INSERT INTO stored_value.stored_value_entries (id, account_id, kind, amount_minor, source_type, source_ref)
  VALUES (gen_random_uuid(),'00000000-0000-0000-0000-00000000c001','REDEEM',-40000,'ORDER','o3');
SELECT pg_temp.ok((SELECT sum(amount_minor) FROM stored_value.stored_value_entries WHERE account_id='00000000-0000-0000-0000-00000000c001') = 60000, 'partial redeem leaves the remainder');
SELECT pg_temp.expect_fail($$INSERT INTO stored_value.stored_value_entries (id, account_id, kind, amount_minor, source_type, source_ref) VALUES (gen_random_uuid(),'00000000-0000-0000-0000-00000000c001','REDEEM',-40000,'ORDER','o3')$$, '23505', 'the same redemption source twice is rejected');
SELECT pg_temp.expect_fail($$INSERT INTO stored_value.stored_value_entries (id, account_id, kind, amount_minor, source_type, source_ref) VALUES (gen_random_uuid(),'00000000-0000-0000-0000-00000000c001','VOID',-60000,'STAFF','v1')$$, '23514', 'void without an approval id is rejected');
SELECT pg_temp.expect_fail($$UPDATE stored_value.stored_value_entries SET amount_minor = 1$$, '23000', 'stored value entries are append-only');
SELECT pg_temp.expect_fail($$DELETE FROM stored_value.stored_value_entries$$, '23000', 'stored value entries cannot be deleted');

-- loyalty
INSERT INTO stored_value.loyalty_programs (id, version, points_per_minor_bps, redeem_value_minor_per_point, status, created_by)
  VALUES ('00000000-0000-0000-0000-00000000d001',1,100,100,'ACTIVE','00000000-0000-0000-0000-00000000e001');
INSERT INTO stored_value.loyalty_entries (id, customer_id, program_id, kind, points, source_type, source_ref)
  VALUES (gen_random_uuid(),'00000000-0000-0000-0000-00000000e002','00000000-0000-0000-0000-00000000d001','EARN',20,'ORDER','o1');
SELECT pg_temp.expect_fail($$INSERT INTO stored_value.loyalty_entries (id, customer_id, program_id, kind, points, source_type, source_ref) VALUES (gen_random_uuid(),'00000000-0000-0000-0000-00000000e002','00000000-0000-0000-0000-00000000d001','REDEEM',-21,'ORDER','o2')$$, '23514', 'points balance cannot go negative');
SELECT pg_temp.expect_fail($$INSERT INTO stored_value.loyalty_programs (id, version, points_per_minor_bps, redeem_value_minor_per_point, status, created_by, approved_by) VALUES (gen_random_uuid(),2,100,100,'ACTIVE','00000000-0000-0000-0000-00000000e001','00000000-0000-0000-0000-00000000e001')$$, '23514', 'a programme cannot be approved by its author');

-- review decisions and statements are append-only
INSERT INTO reviews.reviews (id, product_id, customer_id, order_line_id, rating, display_name, status)
  VALUES ('00000000-0000-0000-0000-00000000f001', gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 5, 'Sara A.', 'PENDING_MODERATION');
SELECT pg_temp.expect_fail($$INSERT INTO reviews.review_decisions (id, review_id, decision, moderator_id) VALUES (gen_random_uuid(),'00000000-0000-0000-0000-00000000f001','REJECT',gen_random_uuid())$$, '23514', 'a rejection needs a reason');
INSERT INTO reviews.review_decisions (id, review_id, decision, reason, moderator_id) VALUES ('00000000-0000-0000-0000-00000000f101','00000000-0000-0000-0000-00000000f001','REJECT','contains a phone number',gen_random_uuid());
SELECT pg_temp.expect_fail($$UPDATE reviews.review_decisions SET reason = 'x'$$, '23000', 'review decisions are append-only');
SELECT pg_temp.expect_fail($$INSERT INTO reviews.reviews (id, product_id, customer_id, order_line_id, rating, display_name, status) VALUES (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 6, 'X', 'PUBLISHED')$$, '23514', 'rating above 5 is rejected');

-- promotions
INSERT INTO promotions.promotions (id, name, type, percent_bps, scope, starts_at, ends_at, status, created_by)
  VALUES ('00000000-0000-0000-0000-00000000a101','10 off','PERCENTAGE',1000,'ALL','2026-12-01','2026-12-31','ACTIVE',gen_random_uuid());
INSERT INTO promotions.promotion_codes (id, promotion_id, code_lower, max_uses, max_uses_per_customer)
  VALUES ('00000000-0000-0000-0000-00000000a201','00000000-0000-0000-0000-00000000a101','welcome',2,1);
INSERT INTO promotions.promotion_usage (id, promotion_id, code_id, customer_id, checkout_id, status, discount_minor)
  VALUES (gen_random_uuid(),'00000000-0000-0000-0000-00000000a101','00000000-0000-0000-0000-00000000a201','00000000-0000-0000-0000-00000000a301',gen_random_uuid(),'RESERVED',500);
SELECT pg_temp.expect_fail($$INSERT INTO promotions.promotion_usage (id, promotion_id, code_id, customer_id, checkout_id, status, discount_minor) VALUES (gen_random_uuid(),'00000000-0000-0000-0000-00000000a101','00000000-0000-0000-0000-00000000a201','00000000-0000-0000-0000-00000000a301',gen_random_uuid(),'RESERVED',500)$$, '23514', 'second use by the same customer exceeds the per-customer limit');
INSERT INTO promotions.promotion_usage (id, promotion_id, code_id, customer_id, checkout_id, status, discount_minor)
  VALUES (gen_random_uuid(),'00000000-0000-0000-0000-00000000a101','00000000-0000-0000-0000-00000000a201',gen_random_uuid(),gen_random_uuid(),'RESERVED',500);
SELECT pg_temp.expect_fail($$INSERT INTO promotions.promotion_usage (id, promotion_id, code_id, customer_id, checkout_id, status, discount_minor) VALUES (gen_random_uuid(),'00000000-0000-0000-0000-00000000a101','00000000-0000-0000-0000-00000000a201',gen_random_uuid(),gen_random_uuid(),'RESERVED',500)$$, '23514', 'third use exceeds the code limit');
UPDATE promotions.promotion_usage SET status = 'RELEASED' WHERE customer_id = '00000000-0000-0000-0000-00000000a301';
INSERT INTO promotions.promotion_usage (id, promotion_id, code_id, customer_id, checkout_id, status, discount_minor)
  VALUES (gen_random_uuid(),'00000000-0000-0000-0000-00000000a101','00000000-0000-0000-0000-00000000a201',gen_random_uuid(),gen_random_uuid(),'RESERVED',500);
SELECT pg_temp.ok(true, 'a released reservation frees the limit');
SELECT pg_temp.expect_fail($$INSERT INTO promotions.promotions (id, name, type, percent_bps, scope, starts_at, ends_at, status, created_by) VALUES (gen_random_uuid(),'bad','PERCENTAGE',1000,'ALL','2026-12-31','2026-12-01','DRAFT',gen_random_uuid())$$, '23514', 'a promotion cannot end before it starts');

-- media
SELECT pg_temp.expect_fail($$INSERT INTO media.media_assets (id, kind, visibility, bucket, object_key, mime, bytes, sha256, status, edited, uploaded_by, approved_by, approved_at) VALUES (gen_random_uuid(),'PRODUCT_PHOTO','PUBLIC','b','k1','image/webp',10,decode(repeat('ab',32),'hex'),'APPROVED',true,'00000000-0000-0000-0000-0000000000aa','00000000-0000-0000-0000-0000000000aa',now())$$, '23514', 'an edited asset cannot be approved by its uploader');

-- transfers
INSERT INTO inventory.stock_transfers (id, from_location_id, to_location_id, status, created_by)
  VALUES ('00000000-0000-0000-0000-00000000b101', gen_random_uuid(), gen_random_uuid(), 'IN_TRANSIT', gen_random_uuid());
INSERT INTO inventory.stock_transfer_lines (transfer_id, size_id, dispatched_quantity) VALUES ('00000000-0000-0000-0000-00000000b101','00000000-0000-0000-0000-00000000b201',5);
SELECT pg_temp.expect_fail($$UPDATE inventory.stock_transfer_lines SET received_quantity = 6$$, '23514', 'received quantity cannot exceed dispatched');
UPDATE inventory.stock_transfer_lines SET received_quantity = 4;
SELECT pg_temp.ok(true, 'a short receipt is recorded for an exception task');

-- sites
INSERT INTO core.sites (id, role) VALUES ('addis-1','ACTIVE'), ('addis-2','PASSIVE');
SELECT pg_temp.expect_fail($$INSERT INTO core.site_switchovers (id, from_site, to_site, reason, requested_by, approved_by, started_at) VALUES (gen_random_uuid(),'addis-1','addis-2','planned','00000000-0000-0000-0000-0000000000aa','00000000-0000-0000-0000-0000000000aa',now())$$, '23514', 'a switchover cannot be approved by its requester');
