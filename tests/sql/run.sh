#!/usr/bin/env bash
# Usage: tests/sql/run.sh <psql connection args>   e.g.  -h /tmp/pg -p 5433 -U postgres
# Builds a scratch database from DATA_SCHEMA.md DDL + integrity layer, then runs the tests.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
PSQL=(psql "$@" -v ON_ERROR_STOP=1 -q)
DB=stage0_test
"${PSQL[@]}" -d postgres -c "DROP DATABASE IF EXISTS $DB" -c "CREATE DATABASE $DB"
python3 -I - "$ROOT" <<'PY' | "${PSQL[@]}" -d $DB
import re,sys
for f in ('DATA_SCHEMA.md','DATA_SCHEMA_STAGE_A.md','DATA_SCHEMA_STAGE_B_TO_E.md'):
    t=open(sys.argv[1]+'/docs/architecture/'+f).read()
    for b in re.findall(r'```sql\n(.*?)```',t,re.S):
        print(b)
PY
"${PSQL[@]}" -d $DB -f "$ROOT/docs/architecture/sql/stage0_integrity.sql"
"${PSQL[@]}" -d $DB -f "$ROOT/docs/architecture/sql/stage_a_to_e_integrity.sql"
"${PSQL[@]}" -d $DB -f "$ROOT/tests/sql/stage0_integrity.test.sql"
"${PSQL[@]}" -d $DB -f "$ROOT/tests/sql/stage_a_to_e_integrity.test.sql"
"${PSQL[@]}" -d $DB -f "$ROOT/tests/sql/naming.test.sql"
echo "ALL SQL TESTS PASSED"
