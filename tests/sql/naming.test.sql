-- ADR-0030: every database identifier is lowercase snake_case.
-- Covers schemas, tables, views, sequences, indexes, columns, constraints, functions, triggers and enum types.
-- Pattern: lowercase words of letters and digits joined by single underscores, starting with a letter.
DO $$
DECLARE
  bad text;
  pat constant text := '^[a-z][a-z0-9]*(_[a-z0-9]+)*$';
BEGIN
  SELECT string_agg(kind || ' ' || name, E'\n') INTO bad FROM (
    SELECT 'schema' AS kind, nspname::text AS name FROM pg_namespace
      WHERE nspname NOT LIKE 'pg\_%' AND nspname <> 'information_schema' AND nspname !~ pat
    UNION ALL
    SELECT 'relation', n.nspname || '.' || c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname NOT LIKE 'pg\_%' AND n.nspname <> 'information_schema'
        AND c.relkind IN ('r','p','v','m','S','i','I') AND c.relname !~ pat
    UNION ALL
    SELECT 'column', c.relname || '.' || a.attname FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname NOT LIKE 'pg\_%' AND n.nspname <> 'information_schema'
        AND c.relkind IN ('r','p','v','m') AND a.attnum > 0 AND NOT a.attisdropped AND a.attname !~ pat
    UNION ALL
    SELECT 'constraint', co.conname FROM pg_constraint co JOIN pg_namespace n ON n.oid = co.connamespace
      WHERE n.nspname NOT LIKE 'pg\_%' AND n.nspname <> 'information_schema' AND co.conname !~ pat
    UNION ALL
    SELECT 'function', n.nspname || '.' || p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname NOT LIKE 'pg\_%' AND n.nspname <> 'information_schema' AND p.proname !~ pat
    UNION ALL
    SELECT 'trigger', t.tgname FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgname !~ pat
    UNION ALL
    SELECT 'type', n.nspname || '.' || t.typname FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
      WHERE n.nspname NOT LIKE 'pg\_%' AND n.nspname <> 'information_schema'
        AND t.typtype IN ('e','d') AND t.typname !~ pat
  ) x;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION E'database identifiers that are not snake_case (ADR-0030):\n%', bad;
  END IF;
  -- PostgreSQL silently truncates identifiers longer than 63 bytes; a truncated name is a different name.
  SELECT string_agg(c.relname, E'\n') INTO bad FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname NOT LIKE 'pg\_%' AND n.nspname <> 'information_schema' AND length(c.relname) >= 63;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION E'identifiers at the 63-byte limit, likely truncated:\n%', bad;
  END IF;
END $$;
-- Negative control: the check itself must detect a camelCase column.
DO $$
BEGIN
  CREATE TEMP TABLE naming_probe ("badColumn" int);
  IF (SELECT count(*) FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid
        WHERE c.relname = 'naming_probe' AND a.attnum > 0 AND a.attname !~ '^[a-z][a-z0-9]*(_[a-z0-9]+)*$') <> 1 THEN
    RAISE EXCEPTION 'naming pattern failed to flag a camelCase column';
  END IF;
  DROP TABLE naming_probe;
END $$;
SELECT 'naming: ok' AS result;
