"""Checks that event names agree across EVENTS.md, EVENT_SCHEMAS.md and the module specs.

Rules:
1. every event in a module's `Publishes:` line is defined in EVENT_SCHEMAS.md;
2. every event in EVENT_SCHEMAS.md is mentioned in the EVENTS.md catalogue (`a.b / a.c` and `refund.*` forms allowed);
3. every event a module consumes is published by some module (`refund.*` counts as all refund.*);
4. no field name in a schema or a line shape looks like personal data, in any part of the name (`customerPhone`), nor does a word of a note;
   the words are those of PERSONAL below: `name` alone or after a word for a person, so `campaignName` passes;
5. every one of those field names is camelCase, and every field entry of a schema and every
   line shape is written in the types of the EVENT_SCHEMAS.md rules, so nothing in one goes unread.
Run from the repository root: python3 tools/check_events.py
"""
import re, sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent
errs = []
PERSONAL = re.compile(
    r"(?i:phone|email|address|msisdn|token$|surname)|[oO]tp|^(?:[dD]isplay_?)?[nN]ames?$"
    r"|(?i:first|middle|last|given|family|full|customer|recipient|receiver|contact|user|creator|rider|driver|staff|holder"
    r"|owner)(?i:_?display)?_?[nN]ames?(?![a-z])")
TYPE = r"(?:(?:uuid|ts|date|money|int|bool|text|enum\([A-Z0-9_]+(?:, ?[A-Z0-9_]+)*\))(?:\[\])?|object\[\])\??(?: \([^()]*\))?"
schemas = (root / "docs/architecture/EVENT_SCHEMAS.md").read_text(encoding="utf-8")
catalogue = (root / "docs/architecture/EVENTS.md").read_text(encoding="utf-8")
defined = set(re.findall(r"^\| ([a-z_]+\.[a-z_]+) \|", schemas, re.M))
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
        names = re.findall(r"`([^`]+)`:", line)
        for shape in re.findall(r"\{([^}]*)\}", line):
            names += re.findall(r"(?:^|,)\s*([^,:]+?)\s*:", shape)
        for fld in names:
            if not re.fullmatch(r"[a-z][a-z0-9]*([A-Z][a-z0-9]+)*", fld):
                errs.append(f"EVENT_SCHEMAS.md: field {fld} is not camelCase (ADR-0030)")
        for word in re.findall(r"\w+", re.sub(r"enum\([^)]*\)", "", line.strip("| ").split(" | ", 1)[-1])):
            if PERSONAL.search(word):
                errs.append(f"EVENT_SCHEMAS.md: field {word} looks like personal data")
for line in schemas.split("\n## Schemas\n")[1].splitlines():
    cells = line.strip("| ").split(" | ")
    if not re.match(r"\| (?!Event )", line):
        continue
    if len(cells) != 4:
        errs.append(f"EVENT_SCHEMAS.md: malformed schema row: {line}")
    elif cells[3] != "(none)":
        for entry in re.split(r";(?![^(]*\))", cells[3].removesuffix(";")):
            if not re.fullmatch(rf"`[^`]+`: {TYPE}", entry.strip()):
                errs.append(f"EVENT_SCHEMAS.md: malformed field entry: {entry.strip()}")
for line in schemas.split("\n## Line shapes")[1].split("\n## ")[0].splitlines():
    if re.match(r"\| (?!Used in )", line):
        cells = line.strip("| ").split(" | ")
        if len(cells) != 2:
            errs.append(f"EVENT_SCHEMAS.md: malformed line shape row: {line}")
        elif not re.fullmatch(rf"`\{{[^\s:,]+: {TYPE}(?:, [^\s:,]+: {TYPE})*\}}`(?: \([^()]*\))?", cells[1]):
            errs.append(f"EVENT_SCHEMAS.md: malformed line shape: {cells[1]}")
print(f"events with schemas: {len(defined)} | published by modules: {len(pub_expanded)}")
for e in errs:
    print("ERROR", e)
sys.exit(1 if errs else 0)
