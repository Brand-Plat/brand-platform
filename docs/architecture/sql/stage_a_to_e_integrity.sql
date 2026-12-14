-- Integrity layer for Stage A to E tables. Loaded after stage0_integrity.sql (needs core.forbid_mutation()).
-- Append-only tables.
CREATE TRIGGER no_update_delete BEFORE UPDATE OR DELETE ON stored_value.stored_value_entries FOR EACH ROW EXECUTE FUNCTION core.forbid_mutation();
CREATE TRIGGER no_update_delete BEFORE UPDATE OR DELETE ON stored_value.loyalty_entries FOR EACH ROW EXECUTE FUNCTION core.forbid_mutation();
CREATE TRIGGER no_update_delete BEFORE UPDATE OR DELETE ON reviews.review_decisions FOR EACH ROW EXECUTE FUNCTION core.forbid_mutation();
CREATE TRIGGER no_update_delete BEFORE UPDATE OR DELETE ON attribution.creator_statements FOR EACH ROW EXECUTE FUNCTION core.forbid_mutation();

-- A stored-value account balance can never go negative.
CREATE OR REPLACE FUNCTION stored_value.assert_balance_non_negative() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE bal bigint;
BEGIN
  PERFORM 1 FROM stored_value.stored_value_accounts WHERE id = NEW.account_id FOR UPDATE;
  SELECT COALESCE(sum(amount_minor),0) INTO bal FROM stored_value.stored_value_entries WHERE account_id = NEW.account_id;
  IF bal < 0 THEN
    RAISE EXCEPTION 'stored value account % would go negative (%)', NEW.account_id, bal USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER balance_non_negative AFTER INSERT ON stored_value.stored_value_entries
  DEFERRABLE INITIALLY IMMEDIATE FOR EACH ROW EXECUTE FUNCTION stored_value.assert_balance_non_negative();

-- Loyalty points balance can never go negative.
CREATE OR REPLACE FUNCTION stored_value.assert_points_non_negative() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE bal bigint;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.customer_id::text, 0));
  SELECT COALESCE(sum(points),0) INTO bal FROM stored_value.loyalty_entries WHERE customer_id = NEW.customer_id;
  IF bal < 0 THEN RAISE EXCEPTION 'loyalty balance for % would go negative', NEW.customer_id USING ERRCODE = 'check_violation'; END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER points_non_negative AFTER INSERT ON stored_value.loyalty_entries
  DEFERRABLE INITIALLY IMMEDIATE FOR EACH ROW EXECUTE FUNCTION stored_value.assert_points_non_negative();

-- A transfer line cannot be received for more than was dispatched.
CREATE OR REPLACE FUNCTION inventory.assert_transfer_received_bound() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.received_quantity IS NOT NULL AND NEW.received_quantity > NEW.dispatched_quantity THEN
    RAISE EXCEPTION 'received % exceeds dispatched %', NEW.received_quantity, NEW.dispatched_quantity USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER received_bound BEFORE INSERT OR UPDATE ON inventory.stock_transfer_lines FOR EACH ROW EXECUTE FUNCTION inventory.assert_transfer_received_bound();

-- Promotion budget spent is derived; a promotion usage cannot exceed its code limit (checked under lock).
CREATE OR REPLACE FUNCTION promotions.assert_usage_within_limit() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE lim int; used int; lim_c int; used_c int;
BEGIN
  IF NEW.code_id IS NULL OR NEW.status = 'RELEASED' THEN RETURN NEW; END IF;
  SELECT max_uses, max_uses_per_customer INTO lim, lim_c FROM promotions.promotion_codes WHERE id = NEW.code_id FOR UPDATE;
  IF lim IS NOT NULL THEN
    SELECT count(*) INTO used FROM promotions.promotion_usage WHERE code_id = NEW.code_id AND status IN ('RESERVED','CONFIRMED') AND id <> NEW.id;
    IF used + 1 > lim THEN RAISE EXCEPTION 'promotion code limit reached' USING ERRCODE = 'check_violation'; END IF;
  END IF;
  IF lim_c IS NOT NULL THEN
    SELECT count(*) INTO used_c FROM promotions.promotion_usage WHERE code_id = NEW.code_id AND customer_id = NEW.customer_id AND status IN ('RESERVED','CONFIRMED') AND id <> NEW.id;
    IF used_c + 1 > lim_c THEN RAISE EXCEPTION 'promotion customer limit reached' USING ERRCODE = 'check_violation'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER usage_within_limit BEFORE INSERT OR UPDATE OF status ON promotions.promotion_usage FOR EACH ROW EXECUTE FUNCTION promotions.assert_usage_within_limit();
