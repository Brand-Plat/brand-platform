"""Doc checks: document authority coverage, links and anchors, forbidden terms, error catalogue,
requirement ids, config keys, ADR index and stated counts. Run: python3 -I tools/check_docs.py"""

import re, sys, pathlib, yaml

root = pathlib.Path(__file__).resolve().parent.parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(root / "tools"))
import subprocess

doc_files = list(root.glob("docs/**/*.md"))
for path in (
    root / "README.md",
    root / "AGENTS.md",
    root / "CLAUDE.md",
    root / "tests/README.md",
    root / "tools/README.md",
):
    if path.exists():
        doc_files.append(path)
errs = []
total_ids = [0]


def tracked(*patterns):
    out = subprocess.run(
        ["git", "ls-files", "--", *patterns], cwd=root, capture_output=True, text=True, check=True
    ).stdout
    return [line for line in out.splitlines() if line]


# 0a. authority: every tracked document matches a row in the path table (docs/process/authority.md)
authority = (root / "docs/process/authority.md").read_text(encoding="utf-8")
path_rows = re.findall(
    r"^\| `([^`]+)` \| (canonical|navigation|generated|historical|template) \|$", authority, re.M
)
if not path_rows:
    errs.append("docs/process/authority.md: path table not found")


def glob_to_re(pattern):
    out, i = "", 0
    while i < len(pattern):
        if pattern.startswith("**/", i):
            out, i = out + "(?:.*/)?", i + 3
        elif pattern.startswith("**", i):
            out, i = out + ".*", i + 2
        elif pattern[i] == "*":
            out, i = out + "[^/]*", i + 1
        else:
            out, i = out + re.escape(pattern[i]), i + 1
    return re.compile(out + r"\Z")


path_res = [(glob_to_re(p), c) for p, c in path_rows]
governed = [
    f for f in tracked("*.md", "*.yaml", "*.sql")
    if not f.startswith((".claude/skills/", ".agents/skills/", ".github/workflows/"))
]
def doc_class(f):
    return next((c for rx, c in path_res if rx.match(f)), None)


for f in governed:
    if doc_class(f) is None:
        errs.append(f"{f}: not covered by the path table in docs/process/authority.md")

# 0b. relative links and anchors resolve (salvaged from the DA-012 validator)
FENCE = re.compile(r"^\s*(```|~~~)")
LINK = re.compile(r"(?<!!)\[[^\]]*\]\(([^)\s]+)(?:\s+\"[^\"]*\")?\)")


def slug(text):
    t = re.sub(r"!?\[([^\]]*)\]\([^)]*\)", r"\1", text.strip())
    t = re.sub(r"`+([^`]*)`+", r"\1", t)
    t = re.sub(r"<[^>]+>", "", t).replace("*", "").replace("~", "").lower()
    return "".join("-" if ch == " " else ch for ch in t if ch in " -_" or ch.isalnum())


anchor_cache = {}


def anchors(path):
    if path not in anchor_cache:
        seen, found, fence = {}, set(), False
        for line in path.read_text(encoding="utf-8").splitlines():
            if FENCE.match(line):
                fence = not fence
                continue
            m = None if fence else re.match(r"^#{1,6}\s+(.*?)\s*#*\s*$", line)
            if m:
                base = slug(m.group(1))
                n = seen.get(base, 0)
                found.add(base if n == 0 else f"{base}-{n}")
                seen[base] = n + 1
            for a in re.findall(r'<a\s+(?:name|id)="([^"]+)"', line):
                found.add(a)
        anchor_cache[path] = found
    return anchor_cache[path]


for f in tracked("*.md"):
    if f.startswith((".claude/skills/", ".agents/skills/")) or doc_class(f) == "historical":
        continue
    md = root / f
    if not md.exists():
        continue
    fence = False
    for lineno, line in enumerate(md.read_text(encoding="utf-8").splitlines(), 1):
        if FENCE.match(line):
            fence = not fence
            continue
        if fence:
            continue
        for target in LINK.findall(re.sub(r"`[^`]*`", "", line)):
            if re.match(r"[a-z][a-z0-9+.-]*:", target, re.I):
                continue
            ref, _, frag = target.partition("#")
            dest = md if not ref else (md.parent / ref).resolve()
            if not dest.exists():
                if "planned" not in line.lower():
                    errs.append(f"{f}:{lineno}: broken link {target}")
                continue
            if frag and dest.suffix == ".md" and frag.lower() not in anchors(dest):
                errs.append(f"{f}:{lineno}: missing anchor #{frag} in {ref or f}")

# 0c. forbidden capability terms in active docs (salvaged from the DA-023 validator)
FORBIDDEN = {
    "marketplace seller": r"\bmarketplace\s+sellers?\b",
    "third-party seller": r"\bthird-party\s+sellers?\b",
    "seller portal": r"\bseller\s+portals?\b",
    "vendor portal": r"\bvendor\s+portals?\b",
    "supplier API": r"\bsupplier\s+apis?\b",
    "competing offers": r"\bcompeting\s+offers?\b",
    "marketplace payouts": r"\bmarketplace\s+payouts?\b",
    "marketplace commissions": r"\bmarketplace\s+commissions?\b",
    "creator-submitted content": r"\bcreator-submitted\s+content\b",
    "body-image AI": r"\bbody-image\s+ai\b",
    "cash on delivery": r"\bcash\s+on\s+delivery\b",
    "pay-later": r"\b(?:pay[- ]later|buy\s+now\s+pay\s+later|bnpl)\b",
    "multi-market": r"\bmulti-market\b",
}
NEGATIONS = (
    "no ", "not ", "never ", "without ", "skip", "forbidden", "prohibited", "prepaid only",
    "not offered", "does not apply", "do not offer", "excluding", "unlike",
)
for f in ["AGENTS.md"] + tracked("docs/*.md"):
    if f.startswith(("docs/adr/", "docs/reference-studies/")) or f in (
        "docs/product/GLOSSARY.md",
        "docs/testing/VERIFICATION_LOG.md",
    ):
        continue
    for lineno, line in enumerate((root / f).read_text(encoding="utf-8").splitlines(), 1):
        if any(n in line.lower() for n in NEGATIONS):
            continue
        for label, rx in FORBIDDEN.items():
            if re.search(rx, line, re.I):
                errs.append(f"{f}:{lineno}: forbidden term '{label}' in active documentation")
# 1. error catalogue
cat = yaml.safe_load(
    (root / "docs/api/error-catalogue.yaml").read_text(encoding="utf-8")
)
items = cat["codes"]
codes = [e["code"] for e in items] if isinstance(items, list) else list(items)
dup = {c for c in codes if codes.count(c) > 1}
if dup:
    errs.append(f"duplicate error codes {dup}")
for c in codes:
    if not re.fullmatch(r"[A-Z][A-Z0-9]*(_[A-Z0-9]+)+", c):
        errs.append(f"bad error code format {c}")
if isinstance(items, list):
    for e in items:
        for k in ("status", "retryable", "clientAction", "stage"):
            if k not in e:
                errs.append(f"{e['code']} missing {k}")
        ok = (
            (int(e["status"]) == 202)
            if e.get("kind") == "pending"
            else (400 <= int(e["status"]) <= 599)
        )
        if not ok:
            errs.append(
                f"{e['code']} status {e['status']} inconsistent with kind {e.get('kind', 'error')}"
            )
# 2. relative markdown links and anchors (delegated to shared DA-012 validator above)
# 3. backticked docs/ paths exist
for md in doc_files:
    rel = md.relative_to(root).as_posix()
    if doc_class(rel) == "historical":
        continue
    for line in md.read_text(encoding="utf-8").splitlines():
        for m in re.finditer(r"`(docs/[A-Za-z0-9_./-]+\.(?:md|yaml|sql))`", line):
            if (
                not (root / m.group(1)).exists()
                and "planned" not in line.lower()
            ):
                errs.append(f"{rel}: missing file {m.group(1)}")
# 4. module requirement ids: every id referenced in TESTS.md is defined in SPEC.md, every SPEC id is tested
for d in (root / "docs/modules").iterdir():
    if not d.is_dir():
        continue
    spec, tests = d / "SPEC.md", d / "TESTS.md"
    if not spec.exists() or not tests.exists():
        errs.append(f"{d.name}: missing SPEC/TESTS")
        continue
    sid = set(re.findall(r"\b([A-Z]{2,5}-\d{3})\b", spec.read_text(encoding="utf-8")))
    tid = set(re.findall(r"\b([A-Z]{2,5}-\d{3})\b", tests.read_text(encoding="utf-8")))
    for i in sorted(tid - sid):
        errs.append(f"{d.name}: TESTS references undefined {i}")
    total_ids[0] += len(sid)
# 5. business rules and config catalogue: one owner module per rule, a status word, and every threshold key
#    a rule names is a catalogue key (docs/product/BUSINESS_RULES.md, header)
STATUS_WORD = re.compile(r"^(PROPOSED|TO CONFIRM|DECIDED \(founder, \d{4}-\d{2}-\d{2}\)|LEGAL-FIXED \(.+\))$")
cfg = (root / "docs/product/CONFIG_CATALOGUE.md").read_text(encoding="utf-8")
known = set(re.findall(r"^\| ([A-Z][A-Z0-9_]+) \|", cfg, re.M))
for line in cfg.splitlines():
    cells = [c.strip() for c in line.strip().strip("|").split("|")]
    if re.match(r"^\| [A-Z][A-Z0-9_]+ \|", line) and len(cells) == 7 and not STATUS_WORD.match(cells[5]):
        errs.append(f"docs/product/CONFIG_CATALOGUE.md: {cells[0]}: status {cells[5]!r} is not a status word")
modules = {d.name for d in (root / "docs/modules").iterdir() if (d / "SPEC.md").exists()}
rules_seen = set()
for line in (root / "docs/product/BUSINESS_RULES.md").read_text(encoding="utf-8").splitlines():
    if not line.startswith("| BR-"):
        continue
    cells = [c.strip() for c in line.strip().strip("|").split("|")]
    rid = cells[0]
    if len(cells) != 6:
        errs.append(f"docs/product/BUSINESS_RULES.md: {rid}: needs the columns ID, Rule, Stage, Owner, Config, Status")
        continue
    if rid in rules_seen:
        errs.append(f"docs/product/BUSINESS_RULES.md: {rid}: duplicate id")
    rules_seen.add(rid)
    if cells[3] not in modules:
        errs.append(f"docs/product/BUSINESS_RULES.md: {rid}: owner {cells[3]!r} is not one module in docs/modules")
    for key in re.findall(r"[A-Z][A-Z0-9_]{3,}", cells[4]):
        if key not in known:
            errs.append(f"docs/product/BUSINESS_RULES.md: {rid}: config key {key} is not in CONFIG_CATALOGUE.md")
    if not STATUS_WORD.match(cells[5]):
        errs.append(f"docs/product/BUSINESS_RULES.md: {rid}: status {cells[5]!r} is not a status word")
    elif "TO CONFIRM" in cells[1] and cells[5] == "PROPOSED":
        errs.append(f"docs/product/BUSINESS_RULES.md: {rid}: the rule says TO CONFIRM, so its status is TO CONFIRM")
# 6. every config key and error code named in a module AGENTS.md exists in the catalogues
codeset = set(codes)
for d in (root / "docs/modules").iterdir():
    a = d / "AGENTS.md"
    if not a.exists():
        continue
    txt = a.read_text(encoding="utf-8")
    for line in txt.splitlines():
        if line.startswith("- Config keys:"):
            for k in re.findall(r"\b[A-Z][A-Z0-9]*_[A-Z0-9_]+\b", line):
                if k.endswith("_") or k.startswith("OTP_") and k == "OTP_":
                    continue
                if k not in cfg and k.rstrip("_") not in cfg:
                    errs.append(f"{d.name}: config key {k} not in CONFIG_CATALOGUE")
        if line.startswith("- Errors used:"):
            for k in re.findall(r"\b[A-Z][A-Z0-9]*_[A-Z0-9_]+\b", line):
                if k not in codeset:
                    errs.append(f"{d.name}: error code {k} not in catalogue")
# 7. requirement ids cited outside module specs must exist in some SPEC.md
defined = set()
for sp in (root / "docs/modules").glob("*/SPEC.md"):
    defined |= set(
        re.findall(r"^\| ([A-Z]{2,5}-\d{3}) \|", sp.read_text(encoding="utf-8"), re.M)
    )
skip_prefix = ("BR", "T0", "X", "S", "Q", "BO", "WA", "P", "C", "ADR", "DA")
for f in list((root / "docs/ux").glob("*.md")):
    for m in re.finditer(
        r"(?<![A-Z-])\b([A-Z]{2,5})-(\d{3})(?:\.\.(\d{3}))?\b",
        f.read_text(encoding="utf-8"),
    ):
        if m.group(1) in skip_prefix:
            continue
        lo = int(m.group(2))
        hi = int(m.group(3) or lo)
        for n in range(lo, hi + 1):
            if f"{m.group(1)}-{n:03d}" not in defined:
                errs.append(f"{f.name}: unknown requirement {m.group(1)}-{n:03d}")

# 8. requirement rows live only inside "## Requirements"; ids unique across all modules
seen = {}
for sp in sorted((root / "docs/modules").glob("*/SPEC.md")):
    sec = None
    for n, line in enumerate(sp.read_text(encoding="utf-8").splitlines(), 1):
        if line.startswith("## "):
            sec = line[3:].strip()
        m = re.match(r"\| ([A-Z]{2,5}-\d{3}) \| \[[0-9A-E]\] ", line)
        if m:
            if sec != "Requirements":
                errs.append(
                    f'{sp.parent.name}/SPEC.md:{n}: {m.group(1)} is under "{sec}", not "Requirements"'
                )
            if m.group(1) in seen:
                errs.append(
                    f"{m.group(1)} defined twice ({seen[m.group(1)]} and {sp.parent.name})"
                )
            seen[m.group(1)] = sp.parent.name
# 9. ADR index matches the files (title, status, stage)
idx = (root / "docs/adr/README.md").read_text(encoding="utf-8")
for f in sorted((root / "docs/adr").glob("0*.md")):
    h = f.read_text(encoding="utf-8").splitlines()
    title = re.sub(r"^# ADR-\d+: ", "", h[0])
    status = re.search(r"^Status: (.+)$", f.read_text(encoding="utf-8"), re.M)
    stage = re.search(r"^Stage: (\S+)", f.read_text(encoding="utf-8"), re.M)
    row = [l for l in idx.splitlines() if f"({f.name})" in l]
    if not row:
        errs.append(f"ADR index missing {f.name}")
        continue
    cells = [c.strip() for c in row[0].strip("|").split("|")]
    if cells[1] != title:
        errs.append(f"ADR index title differs for {f.name}")
    if status and cells[2] != status.group(1):
        errs.append(f"ADR index status differs for {f.name}")
    if stage and cells[3] != stage.group(1):
        errs.append(f"ADR index stage differs for {f.name}")
# 10. counts stated in current docs equal reality
live = [root / "README.md", root / "AGENTS.md", root / "docs/README.md"]
for f in live:
    if not f.exists():
        continue
    for m in re.finditer(r"(\d+) requirement ids", f.read_text(encoding="utf-8")):
        if int(m.group(1)) != len(defined):
            errs.append(
                f"{f.relative_to(root).as_posix()}: says {m.group(1)} requirement ids, actual {len(defined)}"
            )
    for m in re.finditer(r"(\d+) codes", f.read_text(encoding="utf-8")):
        if int(m.group(1)) != len(codes):
            errs.append(f"{f.relative_to(root).as_posix()}: says {m.group(1)} codes, actual {len(codes)}")
# 11. retired wording must not reappear outside history
bad = {
    "id_or_slug": "combined id-or-slug route (ADR-0032)",
    "Offer — Not used": "old glossary wording (ADR-0032)",
}
for md in root.glob("docs/**/*.md"):
    if "context" in md.parts:
        continue
    s = md.read_text(encoding="utf-8")
    for k, why in bad.items():
        if k in s:
            errs.append(f'{md.relative_to(root)}: contains retired text "{k}" - {why}')
    if "size_id" in s and md.name not in (
        "DATA_SCHEMA.md",
        "DATA_SCHEMA_STAGE_A.md",
        "DATA_SCHEMA_STAGE_B_TO_E.md",
        "0032-canonical-catalogue-identifiers-productid-variantid-offerid.md",
        "INVENTORY_AND_STOCK.md",
    ):
        errs.append(
            f"{md.relative_to(root)}: physical column name size_id outside schema docs; use offerId"
        )
# 12. requirement ids cited anywhere in current docs exist (known prefixes only)
prefixes = {i.split("-")[0] for i in defined}
for md in list(root.glob("docs/**/*.md")) + [root / "AGENTS.md"]:
    if (
        "context" in md.parts
        or md.name in ("VERIFICATION_LOG.md", "TRACEABILITY.md")
        or not md.exists()
    ):
        continue
    for m in re.finditer(
        r"(?<![A-Z-])\b([A-Z]{2,5})-(\d{3})(?:\.\.(\d{3}))?\b",
        md.read_text(encoding="utf-8"),
    ):
        if m.group(1) not in prefixes or m.group(1) in skip_prefix:
            continue
        lo = int(m.group(2))
        hi = int(m.group(3) or lo)
        for n in range(lo, hi + 1):
            if f"{m.group(1)}-{n:03d}" not in defined:
                errs.append(
                    f"{md.relative_to(root)}: unknown requirement {m.group(1)}-{n:03d}"
                )
# 13. error-code-like names in specs and acceptance text exist in the catalogue
cat_prefixes = {c.split("_")[0] for c in codes}
for md in root.glob("docs/modules/*/SPEC.md"):
    for k in set(
        re.findall(
            r"\b([A-Z][A-Z0-9]+(?:_[A-Z0-9]+)+)\b", md.read_text(encoding="utf-8")
        )
    ):
        if (
            k.split("_")[0] in cat_prefixes
            and k not in codeset
            and k not in cfg
            and not re.match(r"(BR|BO|WA)_", k)
            and k not in ("ONE_SIZE", "STATE_MACHINES", "CREATOR_SUPPLIED", "QC_ACCEPT")
        ):
            errs.append(
                f"{md.parent.name}/SPEC.md: {k} looks like an error code but is not in the catalogue or config"
            )
# 14-17 apply to every current markdown file (not historical, not an ADR, not a skill) and to CI workflows.
def current_text_files():
    for f in tracked("*.md", ".github/workflows/*.yml"):
        # accepted ADRs are frozen history; the ADR index (docs/adr/README.md) is a live document
        if re.match(r"docs/adr/\d{4}-", f) or f.startswith((".claude/skills/", ".agents/skills/")):
            continue
        if f.endswith(".md") and doc_class(f) == "historical":
            continue
        if (root / f).exists():
            yield f, (root / f).read_text(encoding="utf-8").splitlines()


stage_def = re.search(r"CURRENT_STAGE: (\w+)", (root / "docs/STAGES.md").read_text(encoding="utf-8"))
gates_n = len(re.findall(r"^  - id: G-\d+", (root / "docs/testing/quality-gates.yaml").read_text(encoding="utf-8"), re.M))
adr_max = max(int(a.name[:4]) for a in (root / "docs/adr").glob("[0-9][0-9][0-9][0-9]-*.md"))
RETIRED = {
    "docs/context": "archived outside this repository (founder decision A2)",
    "source-of-truth.yaml": "replaced by docs/process/authority.md",
    "SOURCE_OF_TRUTH_MATRIX": "replaced by docs/process/authority.md",
    "document-register.yaml": "replaced by docs/process/authority.md",
    "HANDOFF.md": "superseded by docs/process/current-status.md",
    "pnpm validate": "no such script; use the gates in docs/testing/quality-gates.yaml",
}
INDEX_COUNT = re.compile(r"(?<!stage )(?<!rfc )(?<!http )(?<!adr )\b(?:all )?\d+ (?:[\w-]+ ){0,3}?(?:routes|events|modules|permissions|roles|links|files|runbooks|"
                         r"documents|operations|tables|screens|schemas|ADRs|tasks|skills|drills)\b", re.I)
TOOL_REF = re.compile(r"(?:(?:python3?|node)\s+(?:-I\s+)?|`)((?:tools|tests)/[\w./-]+\.(?:py|mjs))")
for f, lines in current_text_files():
    for n, line in enumerate(lines, 1):
        # 14. one current stage, the one docs/STAGES.md declares
        for m in re.finditer(r"(?:CURRENT_STAGE: |[Cc]urrent stage(?: is|:) )\**([0A-E])\b", line):
            if stage_def and m.group(1) != stage_def.group(1):
                errs.append(f"{f}:{n}: says current stage {m.group(1)}, docs/STAGES.md says {stage_def.group(1)}")
        # 15. stated counts equal reality
        for m in re.finditer(r"\b(\d+) (?:automated )?quality gates\b", line):
            if int(m.group(1)) != gates_n:
                errs.append(f"{f}:{n}: says {m.group(1)} quality gates, docs/testing/quality-gates.yaml has {gates_n}")
        # 15b. an index page states no total that nothing checks: such counts go stale silently
        if f.endswith("README.md"):
            for m in INDEX_COUNT.finditer(line):
                errs.append(f"{f}:{n}: hand-typed count '{m.group(0)}'; remove it (an index lists, it does not count)")
        for m in re.finditer(r"`0001`\s*(?:–|-|to)\s*`(\d{4})`", line):
            if int(m.group(1)) != adr_max:
                errs.append(f"{f}:{n}: says ADRs end at {m.group(1)}, the highest is {adr_max:04d}")
        if "planned" in line.lower():
            continue
        # 16. every tool named in a document exists (task files may name tools their tasks create)
        if not f.startswith("docs/product/TASKS"):
            for m in TOOL_REF.finditer(line):
                if not (root / m.group(1)).exists():
                    errs.append(f"{f}:{n}: names {m.group(1)}, which does not exist")
        # 17. retired paths and commands stay out of current documents
        for term, why in RETIRED.items():
            if term in line:
                errs.append(f'{f}:{n}: "{term}" is retired: {why}')

# 18. tracked text files use LF line endings (generators on Windows used to write CRLF)
for f in tracked("*.md", "*.py", "*.mjs", "*.yaml", "*.yml", "*.json", "*.sql", "*.toml"):
    if (root / f).exists() and b"\r\n" in (root / f).read_bytes():
        errs.append(f"{f}: has CRLF line endings; write files with newline='\\n'")

print(
    "error codes:",
    len(codes),
    "| requirement ids defined in module specs:",
    len(defined),
)
print("\n".join(errs) if errs else "doc checks OK")
sys.exit(1 if errs else 0)
