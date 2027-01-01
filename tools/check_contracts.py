"""Contract checks: docs/api/contracts/*.md against module specs, the error catalogue and API_SURFACE.md.
It compares documents with each other (G-022); `pnpm test:contract` compares them with the registered routes (G-021). Run: python3 -I tools/check_contracts.py"""
import re, glob, pathlib, sys
import yaml
root = pathlib.Path(__file__).resolve().parent.parent
errs = []
cat = yaml.safe_load((root / "docs/api/error-catalogue.yaml").read_text(encoding="utf-8"))
codes = {c["code"] for c in cat["codes"]}
reqs = {}
perms = {}
for sp in glob.glob(str(root / "docs/modules/*/SPEC.md")):
    mod = pathlib.Path(sp).parent.name
    text = pathlib.Path(sp).read_text(encoding="utf-8")
    for m in re.finditer(r"^\| ([A-Z]{2,5}-\d{3}) \| \[([0-9A-E])\] \|", text, re.M):
        reqs[m.group(1)] = m.group(2)
    m = re.search(r"^Permissions: (.*?)\. Configuration", text, re.M)
    perms[mod] = set(x.strip() for x in m.group(1).split(",")) if m else set()
modules = set(perms)
head = re.compile(r"^### `([A-Z]+) (/[^`]*)`: (\w+)$")
route_like = re.compile(
    r"^ {0,3}(?:###|(?:#+ .*|\*\*)`(?i:GET|HEAD|POST|PUT|PATCH|DELETE) |#+ (?:GET|HEAD|POST|PUT|PATCH|DELETE) /)")
meta = re.compile(r"^Stage \[([0-9A-E])\] · module `([a-z-]+)` · auth: (.*?) · (`Idempotency-Key` required|no idempotency key) · success `(\d+)` · requirements (.*)$")
routes = {}
ops = set()
for f in sorted(glob.glob(str(root / "docs/api/contracts/*.md"))):
    name = pathlib.Path(f).name
    lines = pathlib.Path(f).read_text(encoding="utf-8").splitlines()
    for i, l in enumerate(lines):
        h = head.match(l)
        if not h:
            if route_like.match(l):
                errs.append(f"{name}: malformed route heading: {l} (level 3 is only for routes: ### `METHOD /path`: operationId)")
            continue
        method, path, op = h.groups()
        key = (method, path)
        where = f"{name}: {method} {path}"
        if key in routes:
            errs.append(f"{where}: defined twice")
        if op in ops:
            errs.append(f"{where}: operationId {op} not unique")
        ops.add(op)
        m = meta.match(lines[i + 2]) if i + 2 < len(lines) else None
        if not m:
            errs.append(f"{where}: missing or malformed meta line")
            continue
        stage, mod, auth, idem, status, rq = m.groups()
        routes[key] = (name, mod, auth, stage)
        if mod not in modules:
            errs.append(f"{where}: unknown module {mod}")
        for seg in path.strip("/").split("/"):
            if seg.startswith("{"):
                if not re.fullmatch(r"\{[a-z][a-zA-Z0-9]*\}", seg) or re.search(r"[A-Z]{2}", seg):
                    errs.append(f"{where}: path parameter {seg} is not camelCase")
            elif not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*(:resolve)?", seg):
                errs.append(f"{where}: path segment {seg} is not kebab-case")
        if method in ("POST", "PUT", "PATCH") and "required" not in idem and not re.search(r"previews|dry-runs|searches|evaluations|unsubscriptions|step-up|:resolve$|^/webhooks/|^/events$", path):
            errs.append(f"{where}: state-changing route without Idempotency-Key")
        pm = re.search(r"permission `([^`]+)`", auth)
        if pm and pm.group(1) not in perms.get(mod, set()):
            errs.append(f"{where}: permission {pm.group(1)} not listed in {mod}/SPEC.md")
        for r in [x.strip() for x in rq.split(",") if x.strip() and not x.startswith("none")]:
            if r not in reqs:
                errs.append(f"{where}: unknown requirement {r}")
            elif reqs[r] != stage and r.split("-")[0] != "CAT":
                errs.append(f"{where}: stage [{stage}] differs from {r} [{reqs[r]}]")
        j = i
        while j + 1 < len(lines) and not head.match(lines[j + 1]):
            j += 1
            e = re.match(r"\*\*Errors:\*\* (.*)", lines[j])
            if e:
                for c in re.findall(r"`([A-Z_]+)`", e.group(1)):
                    if c not in codes:
                        errs.append(f"{where}: error code {c} not in catalogue")
            for fld in re.findall(r"^\| `([^`]+)` \|", lines[j]):
                if not re.fullmatch(r"[a-z][a-z0-9]*([A-Z][a-z0-9]+)*", fld):
                    errs.append(f"{where}: field {fld} is not camelCase (ADR-0030)")
surface = (root / "docs/api/API_SURFACE.md").read_text(encoding="utf-8").split("## Routes with full contracts")[-1]
listed = set()
for m in re.finditer(r"^\| ([A-Z]+ /\S+) \| ([a-z-]+) \| .*? \| \S* \| ([0-9A-E]) \| \[([^\]]+)\]", surface, re.M):
    method, path = m.group(1).split(" ", 1)
    listed.add((method, path))
    if (method, path) not in routes:
        errs.append(f"API_SURFACE.md lists {method} {path} with no contract")
    elif routes[(method, path)][3] != m.group(3) or routes[(method, path)][1] != m.group(2):
        errs.append(f"API_SURFACE.md row for {method} {path} differs from its contract (module or stage)")
for k in routes:
    if k not in listed:
        errs.append(f"contract {k[0]} {k[1]} is not listed in API_SURFACE.md")
print("contract routes:", len(routes), "| operationIds:", len(ops))
if errs:
    print("\n".join(errs))
    sys.exit(1)
print("contract checks OK")
