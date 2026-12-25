"""Checks the role-permission matrix against the seed SQL, the module specs and the route contracts.

1. The permission set in ROLE_PERMISSION_MATRIX.md equals the set in sql/seed_roles_permissions.sql.
2. Every permission named in a module spec `Permissions:` line or in a contract `permission` is in the matrix.
3. Every permission in the matrix is used by at least one module spec or contract (no dead permissions).
4. Every row of the matrix table can be read: a permission in backticks, a stage and one cell per role;
   no permission has two rows, and no such row is outside the table.
5. The OWNER role holds every permission; every role holds at least one; the links in the SQL equal the dots in the matrix.
Run from the repository root: python3 tools/check_roles.py
"""
import re, sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent
errs = []
md = (root / "docs/architecture/ROLE_PERMISSION_MATRIX.md").read_text(encoding="utf-8")
sql = (root / "docs/architecture/sql/seed_roles_permissions.sql").read_text(encoding="utf-8")

header = next(l for l in md.splitlines() if l.startswith("| Permission | Stage |"))
roles = [c.strip() for c in header.strip("|").split("|")][2:]
matrix = {}
table = md[md.index(header) + len(header):].split("\n\n")[0]
for l in table.splitlines()[2:]:
    m = re.match(r"^\| `([a-z_.]+)` \| \[[0A-E]\] \|(.*)\|$", l)
    cells = [c.strip() for c in m.group(2).split("|")] if m else []
    if len(cells) != len(roles):
        errs.append(f"malformed matrix row: {l}")
        continue
    if m.group(1) in matrix:
        errs.append(f"permission {m.group(1)} has two matrix rows")
    matrix[m.group(1)] = {r for r, c in zip(roles, cells) if c == "●"}
for l in md.replace(table, "").splitlines():
    if re.match(r"^\| `?[a-z_.]+`? \| \[[0-9A-E]\] \|", l):
        errs.append(f"matrix row outside the matrix table: {l}")

sql_perms = set(re.findall(r"^  \('([a-z_.]+)', '[^']*'\)", sql, re.M)) - set(roles)
role_ids = dict(re.findall(r"\('([0-9a-f-]{36})', '([A-Z_]+)', '", sql))
links = re.findall(r"\('([0-9a-f-]{36})', '([a-z_.]+)'\)", sql)
sql_links = {(role_ids[a], p) for a, p in links if a in role_ids}
md_links = {(r, p) for p, rs in matrix.items() for r in rs}
if set(matrix) != sql_perms:
    errs.append(f"matrix and SQL permissions differ: {sorted(set(matrix) ^ sql_perms)}")
if md_links != sql_links:
    errs.append(f"matrix and SQL links differ: {sorted(md_links ^ sql_links)[:6]}")

used = set()
for spec in (root / "docs/modules").glob("*/SPEC.md"):
    m = re.search(r"^Permissions: ([^\n]*)", spec.read_text(encoding="utf-8"), re.M)
    if m:
        used |= set(re.findall(r"\b[a-z]+(?:\.[a-z_]+)+\b", m.group(1).split("Configuration")[0]))
for c in (root / "docs/api/contracts").glob("*.md"):
    for m in re.finditer(r"permissions? `([a-z_.]+)`", c.read_text(encoding="utf-8")):
        used.add(m.group(1))
for p in sorted(used - set(matrix)):
    errs.append(f"permission {p} is used in a spec or contract but missing from the matrix")
for p in sorted(set(matrix) - used):
    errs.append(f"permission {p} is in the matrix but no spec or contract uses it")
for p, rs in matrix.items():
    if "OWNER" not in rs:
        errs.append(f"OWNER does not hold {p}")
for r in roles:
    if not any(r in rs for rs in matrix.values()):
        errs.append(f"role {r} holds no permission")
print(f"permissions: {len(matrix)} | roles: {len(roles)} | links: {len(md_links)}")
for e in errs:
    print("ERROR", e)
sys.exit(1 if errs else 0)
