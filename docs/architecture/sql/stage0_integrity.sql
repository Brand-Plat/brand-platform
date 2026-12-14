-- Stage 0 integrity layer. Applied AFTER the table DDL in DATA_SCHEMA.md.
-- Tested by tests/sql/stage0_integrity.test.sql (run by tests/sql/run.sh).

-- 1. Monthly partitions -------------------------------------------------------
-- A DEFAULT partition is a safety net so a missed month never fails a checkout.
-- Alert on any row in a *_default table; move rows into a proper month partition.
CREATE OR REPLACE FUNCTION core.ensure_month_partitions(parent regclass, from_month date, months int)
RETURNS int LANGUAGE plpgsql AS $$
DECLARE m date; n int := 0; part text; rel text := parent::text;
BEGIN
  FOR i IN 0..months-1 LOOP
    m := (date_trunc('month', from_month) + make_interval(months => i))::date;
    part := format('%s_%s', rel, to_char(m, 'YYYY_MM'));
    IF to_regclass(part) IS NULL THEN
      EXECUTE format('CREATE TABLE %s PARTITION OF %s FOR VALUES FROM (%L) TO (%L)',
                     part, rel, m::timestamptz, (m + interval '1 month')::timestamptz);
      n := n + 1;
    END IF;
  END LOOP;
  RETURN n;
END $$;

CREATE TABLE core.audit_log_default        PARTITION OF core.audit_log        DEFAULT;
CREATE TABLE inventory.stock_movements_default PARTITION OF inventory.stock_movements DEFAULT;
CREATE TABLE orders.order_events_default   PARTITION OF orders.order_events   DEFAULT;
CREATE TABLE ledger.journal_lines_default  PARTITION OF ledger.journal_lines  DEFAULT;

-- 2. Append-only tables -------------------------------------------------------
CREATE OR REPLACE FUNCTION core.forbid_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'append-only table %.%: % is not allowed', TG_TABLE_SCHEMA, TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'integrity_constraint_violation';
END $$;

CREATE TRIGGER no_update_delete BEFORE UPDATE OR DELETE ON core.audit_log
  FOR EACH ROW EXECUTE FUNCTION core.forbid_mutation();
CREATE TRIGGER no_update_delete BEFORE UPDATE OR DELETE ON inventory.stock_movements
  FOR EACH ROW EXECUTE FUNCTION core.forbid_mutation();
CREATE TRIGGER no_update_delete BEFORE UPDATE OR DELETE ON orders.order_events
  FOR EACH ROW EXECUTE FUNCTION core.forbid_mutation();
CREATE TRIGGER no_update_delete BEFORE UPDATE OR DELETE ON ledger.journal_lines
  FOR EACH ROW EXECUTE FUNCTION core.forbid_mutation();
CREATE TRIGGER no_update_delete BEFORE UPDATE OR DELETE ON ledger.journal_entries
  FOR EACH ROW EXECUTE FUNCTION core.forbid_mutation();
CREATE TRIGGER no_truncate BEFORE TRUNCATE ON ledger.journal_lines
  FOR EACH STATEMENT EXECUTE FUNCTION core.forbid_mutation();
CREATE TRIGGER no_truncate BEFORE TRUNCATE ON ledger.journal_entries
  FOR EACH STATEMENT EXECUTE FUNCTION core.forbid_mutation();
-- Triggers do not stop a superuser from disabling them; production also REVOKEs UPDATE, DELETE,
-- TRUNCATE on these tables from the application role (see SECURITY_COMPLIANCE.md, database roles).

-- 3. Balanced journal entries (checked at commit) ----------------------------------
CREATE OR REPLACE FUNCTION ledger.assert_entry_balanced() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE bad record;
BEGIN
  SELECT currency, SUM(CASE side WHEN 'DEBIT' THEN amount_minor ELSE -amount_minor END) AS diff
    INTO bad
    FROM ledger.journal_lines WHERE entry_id = NEW.entry_id
    GROUP BY currency HAVING SUM(CASE side WHEN 'DEBIT' THEN amount_minor ELSE -amount_minor END) <> 0
    LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION 'journal entry % unbalanced in % by % santim', NEW.entry_id, bad.currency, bad.diff
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER journal_balanced AFTER INSERT ON ledger.journal_lines
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION ledger.assert_entry_balanced();

-- An entry with no lines is also invalid.
CREATE OR REPLACE FUNCTION ledger.assert_entry_has_lines() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM ledger.journal_lines WHERE entry_id = NEW.id) THEN
    RAISE EXCEPTION 'journal entry % has no lines', NEW.id USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER journal_entry_has_lines AFTER INSERT ON ledger.journal_entries
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION ledger.assert_entry_has_lines();

-- 4. Refund bound -----------------------------------------------------------------
-- SUM(refunds in APPROVED, SUBMITTED, SUCCEEDED) per intent <= intent amount.
-- The intent row is locked so concurrent refunds on one intent serialise.
CREATE OR REPLACE FUNCTION payments.assert_refund_bound() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE cap bigint; total bigint;
BEGIN
  SELECT amount_minor INTO cap FROM payments.payment_intents WHERE id = NEW.intent_id FOR UPDATE;
  SELECT COALESCE(SUM(amount_minor), 0) INTO total FROM payments.refunds
   WHERE intent_id = NEW.intent_id AND status IN ('APPROVED','SUBMITTED','SUCCEEDED');
  IF total > cap THEN
    RAISE EXCEPTION 'refunds % exceed captured % for intent %', total, cap, NEW.intent_id
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER refund_bound AFTER INSERT OR UPDATE OF amount_minor, status ON payments.refunds
  DEFERRABLE INITIALLY IMMEDIATE FOR EACH ROW EXECUTE FUNCTION payments.assert_refund_bound();
-- A refund may only count against an intent that actually captured money.
CREATE OR REPLACE FUNCTION payments.assert_refund_intent_succeeded() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status IN ('APPROVED','SUBMITTED','SUCCEEDED')
     AND NOT EXISTS (SELECT 1 FROM payments.payment_intents WHERE id = NEW.intent_id AND status = 'SUCCEEDED') THEN
    RAISE EXCEPTION 'intent % has not succeeded; cannot refund', NEW.intent_id USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER refund_intent_succeeded BEFORE INSERT OR UPDATE OF status ON payments.refunds
  FOR EACH ROW EXECUTE FUNCTION payments.assert_refund_intent_succeeded();
