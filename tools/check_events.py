#!/usr/bin/env python3
"""Checks that event names agree across EVENTS.md, EVENT_SCHEMAS.md and the module specs.

Rules:
1. every event in a module's `Publishes:` line is defined in EVENT_SCHEMAS.md;
2. every event in EVENT_SCHEMAS.md is mentioned in the EVENTS.md catalogue (`a.b / a.c` and `refund.*` forms allowed);
3. every event a module consumes is published by some module (`refund.*` counts as all refund.*);
4. no schema field name looks like personal data;
5. every schema field name is camelCase.
Run from the repository root: python3 tools/check_events.py
"""
import re, sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent
errs = []
schemas = (root / "docs/architecture/EVENT_SCHEMAS.md").read_text(encoding="utf-8")
catalogue = (root / "docs/architecture/EVENTS.md").read_text(encoding="utf-8")
defined = set(re.findall(r"^\| ([a-z_]+\.[a-z_]+) \|", schemas, re.M))  # event types are lowercase dotted values
cat_names = set(re.findall(r"\b([a-z_]+\.[a-z_]+)\b", catalogue))

published, consumed = {}, {}
for spec in sorted((root / "docs/modules").glob("*/SPEC.md")):
    mod = spec.parent.name
    text = spec.read_text(encoding="utf-8")
    for kind, bucket in (("Publishes", published), ("Consumes", consumed)):
        m = re.search(rf"^{kind}: (.*?)(?:\. Consumes:|\.$|$)" if kind == "Publishes" else rf"{kind}: (.*)$", text, re.M)
        if not m:
            continue
        for ev in re.findall(r"\b([a-z_]+\.(?:[a-z_]+|\*))\b", m.group(1)):
            bucket.setdefault(ev, set()).add(mod)

pub_expanded = set()
for ev in published:
    if ev.endswith(".*"):
        pub_expanded |= {d for d in defined if d.startswith(ev[:-1])}
    else:
        pub_expanded.add(ev)
for ev, mods in published.items():
    if not ev.endswith(".*") and ev not in defined:
        errs.append(f"{sorted(mods)}: publishes {ev}, which has no schema in EVENT_SCHEMAS.md")
for ev in sorted(defined):
    if ev not in cat_names:
        errs.append(f"EVENT_SCHEMAS.md: {ev} is not in the EVENTS.md catalogue")
    if ev not in pub_expanded and ev not in ("analytics.events",):
        errs.append(f"EVENT_SCHEMAS.md: {ev} has a schema but no module publishes it")
for ev, mods in consumed.items():
    if ev not in pub_expanded and not ev.endswith(".*") and ev not in ("all.domain",):
        errs.append(f"{sorted(mods)}: consumes {ev}, which no module publishes")
for line in schemas.splitlines():
    if line.startswith("| ") and "`data` fields" not in line and not line.startswith("|---"):
        for fld in re.findall(r"`([a-z][A-Za-z0-9_]*)`:", line):
            if not re.fullmatch(r"[a-z][a-z0-9]*([A-Z][a-z0-9]+)*", fld):
                errs.append(f"EVENT_SCHEMAS.md: field {fld} is not camelCase (ADR-0030)")
            if re.search(r"phone|email|firstName|lastName|address|msisdn|otp|token$", fld):
                errs.append(f"EVENT_SCHEMAS.md: field {fld} looks like personal data")
print(f"events with schemas: {len(defined)} | published by modules: {len(pub_expanded)}")
for e in errs:
    print("ERROR", e)
sys.exit(1 if errs else 0)
