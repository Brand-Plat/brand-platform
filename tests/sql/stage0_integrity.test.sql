-- Each assertion raises on failure. Run through tests/sql/run.sh.
\set ON_ERROR_STOP 1
CREATE FUNCTION pg_temp.expect_fail(stmt text, code text, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE stmt;
  EXCEPTION WHEN OTHERS THEN
    IF SQLSTATE = code THEN RAISE NOTICE 'ok   %', label; RETURN; END IF;
    RAISE EXCEPTION 'FAIL % : expected % got % (%)', label, code, SQLSTATE, SQLERRM;
  END;
  RAISE EXCEPTION 'FAIL % : statement succeeded but should have failed', label;
END $$;
CREATE FUNCTION pg_temp.ok(cond boolean, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF cond THEN RAISE NOTICE 'ok   %', label; ELSE RAISE EXCEPTION 'FAIL %', label; END IF; END $$;

-- ids
CREATE FUNCTION pg_temp.u() RETURNS uuid LANGUAGE sql AS 'SELECT gen_random_uuid()';

-- 1. partitions
SELECT pg_temp.ok(core.ensure_month_partitions('ledger.journal_lines','2026-12-15',3) = 3, 'creates 3 month partitions');
SELECT pg_temp.ok(core.ensure_month_partitions('ledger.journal_lines','2026-12-01',3) = 0, 'ensure_month_partitions is idempotent');
SELECT pg_temp.ok((SELECT count(*) FROM pg_inherits WHERE inhparent='ledger.journal_lines'::regclass) = 4, '3 months + default attached');
SELECT core.ensure_month_partitions('core.audit_log','2026-12-01',2);
SELECT core.ensure_month_partitions('inventory.stock_movements','2026-12-01',2);
SELECT core.ensure_month_partitions('orders.order_events','2026-12-01',2);

-- 2. ledger fixtures
INSERT INTO ledger.periods VALUES ('00000000-0000-0000-0000-0000000000a1','2026-01-01','2027-01-01','FY-TEST','OPEN');
INSERT INTO ledger.accounts VALUES
 ('00000000-0000-0000-0000-0000000000b1','1000','Cash','ASSET','DEBIT'),
 ('00000000-0000-0000-0000-0000000000b2','4000','Sales','REVENUE','CREDIT');

-- balanced entry commits
BEGIN;
INSERT INTO ledger.journal_entries(id,event_type,source_ref,period_id,posted_at) VALUES ('00000000-0000-0000-0000-0000000000c1','SALE','o1','00000000-0000-0000-0000-0000000000a1','2026-12-20');
INSERT INTO ledger.journal_lines(id,entry_id,account_id,side,amount_minor,type,posted_at) VALUES
 (pg_temp.u(),'00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000b1','DEBIT',10000,'X','2026-12-20'),
 (pg_temp.u(),'00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000b2','CREDIT',10000,'X','2026-12-20');
COMMIT;
SELECT pg_temp.ok((SELECT count(*) FROM ledger.journal_lines_2026_12) = 2, 'rows routed to the December partition');

-- unbalanced entry is rejected when constraints are checked (commit time in production)
SELECT pg_temp.expect_fail($x$ DO $d$ DECLARE e uuid := gen_random_uuid(); BEGIN
  INSERT INTO ledger.journal_entries(id,event_type,source_ref,period_id) VALUES (e,'SALE','unbal','00000000-0000-0000-0000-0000000000a1');
  INSERT INTO ledger.journal_lines(id,entry_id,account_id,side,amount_minor,type) VALUES
    (gen_random_uuid(),e,'00000000-0000-0000-0000-0000000000b1','DEBIT',10000,'X'),
    (gen_random_uuid(),e,'00000000-0000-0000-0000-0000000000b2','CREDIT',9999,'X');
  SET CONSTRAINTS ALL IMMEDIATE; END $d$ $x$, '23514', 'unbalanced journal entry rejected');

-- balanced per currency: a debit in ETB cannot be balanced by a credit in USD
SELECT pg_temp.expect_fail($x$ DO $d$ DECLARE e uuid := gen_random_uuid(); BEGIN
  INSERT INTO ledger.journal_entries(id,event_type,source_ref,period_id) VALUES (e,'SALE','cur','00000000-0000-0000-0000-0000000000a1');
  INSERT INTO ledger.journal_lines(id,entry_id,account_id,side,amount_minor,currency,type) VALUES
    (gen_random_uuid(),e,'00000000-0000-0000-0000-0000000000b1','DEBIT',100,'ETB','X'),
    (gen_random_uuid(),e,'00000000-0000-0000-0000-0000000000b2','CREDIT',100,'USD','X');
  SET CONSTRAINTS ALL IMMEDIATE; END $d$ $x$, '23514', 'cross-currency balancing rejected');

-- entry without lines
SELECT pg_temp.expect_fail($x$ DO $d$ BEGIN
  INSERT INTO ledger.journal_entries(id,event_type,source_ref,period_id) VALUES (gen_random_uuid(),'SALE','empty','00000000-0000-0000-0000-0000000000a1');
  SET CONSTRAINTS ALL IMMEDIATE; END $d$ $x$, '23514', 'entry with no lines rejected');

-- idempotent posting
SELECT pg_temp.expect_fail($x$ INSERT INTO ledger.journal_entries(id,event_type,source_ref,period_id)
  VALUES (gen_random_uuid(),'SALE','o1','00000000-0000-0000-0000-0000000000a1') $x$, '23505', 'duplicate (event_type, source_ref) rejected');

-- invalid line values
SELECT pg_temp.expect_fail($x$ INSERT INTO ledger.journal_lines(id,entry_id,account_id,side,amount_minor,type)
  VALUES (gen_random_uuid(),'00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000b1','DEBIT',0,'X') $x$, '23514', 'zero-amount line rejected');

-- append-only
SELECT pg_temp.expect_fail($x$ UPDATE ledger.journal_lines SET amount_minor = 1 $x$, '23000', 'journal_lines UPDATE blocked');
SELECT pg_temp.expect_fail($x$ DELETE FROM ledger.journal_lines $x$, '23000', 'journal_lines DELETE blocked');
SELECT pg_temp.expect_fail($x$ TRUNCATE ledger.journal_lines $x$, '23000', 'journal_lines TRUNCATE blocked');
SELECT pg_temp.expect_fail($x$ UPDATE ledger.journal_entries SET memo='x' $x$, '23000', 'journal_entries UPDATE blocked');
INSERT INTO core.audit_log(id,occurred_at,actor_type,action,entity_type,entity_id) VALUES (gen_random_uuid(),'2026-12-05','SYSTEM','T','t',gen_random_uuid());
SELECT pg_temp.expect_fail($x$ UPDATE core.audit_log SET action='Z' $x$, '23000', 'audit_log UPDATE blocked');
SELECT pg_temp.expect_fail($x$ DELETE FROM core.audit_log $x$, '23000', 'audit_log DELETE blocked');
SELECT pg_temp.ok((SELECT count(*) FROM core.audit_log_2026_12) = 1, 'audit row routed to month partition');
INSERT INTO core.audit_log(id,occurred_at,actor_type,action,entity_type) VALUES (gen_random_uuid(),'2031-01-01','SYSTEM','T','t');
SELECT pg_temp.ok((SELECT count(*) FROM core.audit_log_default) = 1, 'out-of-range row lands in default partition');

-- payments: intents, attempts, partial unique indexes
INSERT INTO payments.payment_intents(id,order_id,customer_id,amount_minor,provider,method,status,expires_at)
 VALUES ('00000000-0000-0000-0000-0000000000d1','00000000-0000-0000-0000-0000000000e1',gen_random_uuid(),10000,'chapa','wallet','CREATED',now()+interval '1 hour');
SELECT pg_temp.expect_fail($x$ INSERT INTO payments.payment_intents(id,order_id,customer_id,amount_minor,provider,method,status,expires_at)
 VALUES (gen_random_uuid(),'00000000-0000-0000-0000-0000000000e1',gen_random_uuid(),10000,'chapa','wallet','CREATED',now()+interval '1 hour') $x$,
 '23505', 'second open intent for an order rejected');
UPDATE payments.payment_intents SET status='FAILED' WHERE id='00000000-0000-0000-0000-0000000000d1';
INSERT INTO payments.payment_intents(id,order_id,customer_id,amount_minor,provider,method,status,expires_at)
 VALUES ('00000000-0000-0000-0000-0000000000d2','00000000-0000-0000-0000-0000000000e1',gen_random_uuid(),10000,'chapa','wallet','SUCCEEDED',now()+interval '1 hour');
SELECT pg_temp.ok(true, 'new intent allowed after FAILED');
SELECT pg_temp.expect_fail($x$ INSERT INTO payments.payment_intents(id,order_id,customer_id,amount_minor,provider,method,status,expires_at)
 VALUES (gen_random_uuid(),'00000000-0000-0000-0000-0000000000e1',gen_random_uuid(),10000,'chapa','wallet','CREATED',now()+interval '1 hour') $x$,
 '23505', 'new intent after SUCCEEDED rejected');
INSERT INTO payments.payment_attempts(id,intent_id,provider,provider_ref,method,status) VALUES (gen_random_uuid(),'00000000-0000-0000-0000-0000000000d2','chapa','r1','wallet','CONFIRMED');
SELECT pg_temp.expect_fail($x$ INSERT INTO payments.payment_attempts(id,intent_id,provider,provider_ref,method,status) VALUES (gen_random_uuid(),'00000000-0000-0000-0000-0000000000d2','chapa','r2','wallet','CONFIRMED') $x$, '23505', 'two CONFIRMED attempts rejected');
SELECT pg_temp.expect_fail($x$ INSERT INTO payments.payment_attempts(id,intent_id,provider,provider_ref,method,status) VALUES (gen_random_uuid(),'00000000-0000-0000-0000-0000000000d2','chapa','r1','wallet','FAILED') $x$, '23505', 'duplicate provider_ref rejected');
INSERT INTO payments.provider_events(id,provider,event_id,event_type) VALUES (gen_random_uuid(),'chapa','ev1','charge');
SELECT pg_temp.expect_fail($x$ INSERT INTO payments.provider_events(id,provider,event_id,event_type) VALUES (gen_random_uuid(),'chapa','ev1','charge') $x$, '23505', 'duplicate webhook event rejected');

-- refunds: bound and intent state
SELECT pg_temp.expect_fail($x$ INSERT INTO payments.refunds(id,intent_id,order_id,amount_minor,reason_code,status,refund_mode,requested_by_type)
 VALUES (gen_random_uuid(),'00000000-0000-0000-0000-0000000000d1','00000000-0000-0000-0000-0000000000e1',100,'R','APPROVED','MANUAL','STAFF') $x$, '23514', 'refund on non-succeeded intent rejected');
INSERT INTO payments.refunds(id,intent_id,order_id,amount_minor,reason_code,status,refund_mode,requested_by_type)
 VALUES (gen_random_uuid(),'00000000-0000-0000-0000-0000000000d2','00000000-0000-0000-0000-0000000000e1',6000,'R','SUCCEEDED','AUTOMATIC','STAFF');
INSERT INTO payments.refunds(id,intent_id,order_id,amount_minor,reason_code,status,refund_mode,requested_by_type)
 VALUES (gen_random_uuid(),'00000000-0000-0000-0000-0000000000d2','00000000-0000-0000-0000-0000000000e1',4000,'R','APPROVED','AUTOMATIC','STAFF');
SELECT pg_temp.ok(true, 'refunds up to the captured amount accepted (6000 + 4000 of 10000)');
SELECT pg_temp.expect_fail($x$ INSERT INTO payments.refunds(id,intent_id,order_id,amount_minor,reason_code,status,refund_mode,requested_by_type)
 VALUES (gen_random_uuid(),'00000000-0000-0000-0000-0000000000d2','00000000-0000-0000-0000-0000000000e1',1,'R','SUBMITTED','AUTOMATIC','STAFF') $x$, '23514', 'refund above captured amount rejected');
-- a FAILED refund does not count, so it can be inserted; moving it to SUBMITTED over the cap must fail
INSERT INTO payments.refunds(id,intent_id,order_id,amount_minor,reason_code,status,refund_mode,requested_by_type)
 VALUES ('00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000d2','00000000-0000-0000-0000-0000000000e1',500,'R','FAILED','AUTOMATIC','STAFF');
SELECT pg_temp.expect_fail($x$ UPDATE payments.refunds SET status='SUBMITTED' WHERE id='00000000-0000-0000-0000-0000000000f1' $x$, '23514', 'status change that breaches the bound rejected');

-- CHECK constraints
SELECT pg_temp.expect_fail($x$ INSERT INTO inventory.stock_levels(size_id,location_id,available) SELECT gen_random_uuid(), id, 0 FROM (SELECT gen_random_uuid() id) s $x$, '23503', 'stock_levels needs a real location (FK)');
INSERT INTO inventory.stock_locations VALUES ('00000000-0000-0000-0000-0000000000aa','MAIN','Main','WAREHOUSE',true);
SELECT pg_temp.expect_fail($x$ INSERT INTO inventory.stock_levels(size_id,location_id,available) VALUES (gen_random_uuid(),'00000000-0000-0000-0000-0000000000aa',-1) $x$, '23514', 'negative available stock rejected');
SELECT pg_temp.expect_fail($x$ INSERT INTO pricing.prices(id,colour_id,amount_minor,compare_at_minor,valid_from) VALUES (gen_random_uuid(),gen_random_uuid(),5000,5000,now()) $x$, '23514', 'compare_at must exceed price');
SELECT pg_temp.expect_fail($x$ INSERT INTO pricing.prices(id,colour_id,amount_minor,valid_from,valid_to) VALUES (gen_random_uuid(),gen_random_uuid(),5000,now(),now()-interval '1 day') $x$, '23514', 'valid_to must follow valid_from');
-- the database holds the hard ceiling of 20 (ADR-0043); the configured limit of 10 is the application's
INSERT INTO checkout.carts(id,status) VALUES ('00000000-0000-0000-0000-0000000000ca','ACTIVE');
INSERT INTO checkout.cart_lines(id,cart_id,size_id,qty) VALUES (gen_random_uuid(),'00000000-0000-0000-0000-0000000000ca',gen_random_uuid(),20);
SELECT pg_temp.ok(true, 'cart line qty at the ceiling of 20 accepted');
SELECT pg_temp.expect_fail($x$ INSERT INTO checkout.cart_lines(id,cart_id,size_id,qty) VALUES (gen_random_uuid(),'00000000-0000-0000-0000-0000000000ca',gen_random_uuid(),21) $x$, '23514', 'cart line qty above 20 rejected');
SELECT pg_temp.expect_fail($x$ INSERT INTO orders.sales_orders(id,order_no,customer_id,status,items_gross_minor,discount_minor,delivery_gross_minor,total_gross_minor,vat_total_minor)
  VALUES (gen_random_uuid(),'N1',gen_random_uuid(),'PENDING_PAYMENT',10000,1000,500,10000,100) $x$, '23514', 'order total must equal items - discount + delivery');
INSERT INTO orders.sales_orders(id,order_no,customer_id,status,items_gross_minor,discount_minor,delivery_gross_minor,total_gross_minor,vat_total_minor)
  VALUES ('00000000-0000-0000-0000-0000000000e9','N2',gen_random_uuid(),'PENDING_PAYMENT',10000,1000,500,9500,1239);
SELECT pg_temp.expect_fail($x$ INSERT INTO orders.order_lines(id,order_id,size_id,colour_id,sku,title_snapshot,qty,unit_list_gross_minor,line_gross_minor,line_net_minor,line_vat_minor,vat_rate_bps,status)
  VALUES (gen_random_uuid(),'00000000-0000-0000-0000-0000000000e9',gen_random_uuid(),gen_random_uuid(),'S','t',1,10000,10000,8696,1303,1500,'RESERVED') $x$, '23514', 'line gross must equal net + VAT');
SELECT pg_temp.expect_fail($x$ INSERT INTO orders.sales_orders(id,order_no,customer_id,status,items_gross_minor,total_gross_minor,vat_total_minor)
  VALUES (gen_random_uuid(),'N3',gen_random_uuid(),'SHIPPING',1,1,0) $x$, '23514', 'unknown order status rejected');
SELECT pg_temp.expect_fail($x$ INSERT INTO orders.sales_orders(id,order_no,customer_id,status,items_gross_minor,total_gross_minor,vat_total_minor)
  VALUES (gen_random_uuid(),'N2',gen_random_uuid(),'PENDING_PAYMENT',1,1,0) $x$, '23505', 'duplicate order_no rejected');
