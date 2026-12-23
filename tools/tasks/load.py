"""Shared loader for docs/product/tasks.yaml, the only backlog. Every tool that needs task data imports this.

Schema (one entry per task under `tasks:`):
  id            required  T0-001, TA-001..TE-xxx, S-001 (spike), X-001 (external)
  kind          required  task | spike | external
  stage         required  0 | A | B | C | D | E
  title         required  one line
  status        required  planned | ready | claimed | in_review | done | retired
  depends       required  list of task ids (may be empty)
  requirements  optional  requirement ids or ranges as written (PAY-001..006; see expand_requirements()), or, for
                          foundation work that no module spec owns, a document section: docs/<file>.md#<heading-slug>
  description, depends_note, size_note, needed_by, ui_status, acceptance, verification, owner, approver: optional text
  size_note: why a task keeps more than six requirements (tools/tasks/check.py, size rule)

Top level: `schema: 1`, `tasks:` and optional `defaults:` with `owner` and `approver`, which apply to every
task that does not name its own. load() fills them in, so every caller sees resolved roles.
"""

import pathlib, re

BACKLOG = "docs/product/tasks.yaml"
KINDS = ("task", "spike", "external")
STAGES = ("0", "A", "B", "C", "D", "E")
STATUSES = ("planned", "ready", "claimed", "in_review", "done", "retired")
ID_RE = re.compile(r"^(?:T[0-9A-E]-\d{3}|S-\d{3}|X-\d{3})$")
REQUIRED = ("id", "kind", "stage", "title", "status", "depends")
OPTIONAL = ("requirements", "description", "depends_note", "size_note", "needed_by", "ui_status", "acceptance",
            "verification", "owner", "approver")


def require_yaml():
    """PyYAML, or an error that says how to install it (python3 -I does not see a user-site install)."""
    try:
        import yaml
    except ImportError:
        raise SystemExit("PyYAML is not installed for this Python. Set up the tools environment once (README.md, Documentation and conformance checks): uv venv && uv pip install -r tools/requirements.txt, then activate .venv") from None
    return yaml


def load(root="."):
    """Return the task list in file order. Raises ValueError when the file is not a valid backlog."""
    yaml = require_yaml()

    path = pathlib.Path(root) / BACKLOG
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict) or data.get("schema") != 1 or not isinstance(data.get("tasks"), list):
        raise ValueError(f"{BACKLOG}: expected 'schema: 1' and a 'tasks' list")
    defaults = data.get("defaults") or {}
    if not isinstance(defaults, dict) or set(defaults) - {"owner", "approver"}:
        raise ValueError(f"{BACKLOG}: 'defaults' may hold only owner and approver")
    for t in data["tasks"]:
        if isinstance(t, dict):
            for role, who in defaults.items():
                t.setdefault(role, who)
    return data["tasks"]


def by_id(tasks):
    return {t["id"]: t for t in tasks}


def task_ids(root="."):
    """Every task id in the backlog (used by check_commit and check_gates)."""
    return {t["id"] for t in load(root)}


# every task in docs/product/tasks.yaml opens with a top-level `- id:` line (render.py writes TASKS.md from the same list)
ID_LINE = re.compile(r"^- id: ((?:T[0-9A-E]|S|X)-\d{3})\s*$", re.M)


def plain_task_ids(root="."):
    """Task ids read from docs/product/tasks.yaml with the standard library only, for the commit hook, which runs on a
    bare python3. test_tasks.py proves they equal the ids the YAML parser reads."""
    path = pathlib.Path(root) / BACKLOG
    return set(ID_LINE.findall(path.read_text(encoding="utf-8"))) if path.is_file() else set()


# a file under docs/, or the factory's decision record, which lives beside the factory rather than in docs/adr
DOC_REF = re.compile(r"^(docs/[\w./-]+\.\w+|factory/DECISIONS\.md|factory/decisions/FD-\d{3}\.md)(?:#([\w-]+))?$")
REQ_ID = re.compile(r"^[A-Z]{2,5}-\d{3}(?:\.\.\d{3})?(?: \([^()]+\))?$")


def slug(text):
    """GitHub heading anchor, the same rule as tools/check_docs.py."""
    t = re.sub(r"!?\[([^\]]*)\]\([^)]*\)", r"\1", text.strip())
    t = re.sub(r"`+([^`]*)`+", r"\1", t)
    t = re.sub(r"<[^>]+>", "", t).replace("*", "").replace("~", "").lower()
    return "".join("-" if ch == " " else ch for ch in t if ch in " -_" or ch.isalnum())


def doc_ref_errors(root, tasks):
    """Every requirement is a requirement ID or a file (and heading) under docs/, factory/DECISIONS.md or factory/decisions/, that exists."""
    errs, cache = [], {}
    for t in tasks:
        for item in t.get("requirements") or []:
            m = DOC_REF.match(str(item))
            if not m:
                if not REQ_ID.match(str(item)):
                    errs.append(f"{t['id']}: requirement {item!r} is neither a requirement ID nor a path under docs/")
                continue
            path = pathlib.Path(root) / m.group(1)
            if not path.is_file():
                errs.append(f"{t['id']}: requirement {item}: no such file")
                continue
            if m.group(2):
                if path not in cache:
                    cache[path] = {slug(l.lstrip("#")) for l in path.read_text(encoding="utf-8").splitlines() if l.startswith("#")}
                if m.group(2) not in cache[path]:
                    errs.append(f"{t['id']}: requirement {item}: no such heading")
    return errs


def expand_requirements(items):
    """['PAY-001..006', 'PAY-008', 'LED-003 (refund posting)'] -> ['PAY-001', ..., 'PAY-006', 'PAY-008', 'LED-003']."""
    out = []
    for item in items or []:
        for m in re.finditer(r"\b([A-Z]{2,4})-(\d{3})(?:\s*\.\.\s*(?:[A-Z]{2,4}-)?(\d{3}))?", item):
            lo = int(m.group(2))
            hi = int(m.group(3)) if m.group(3) else lo
            out += [f"{m.group(1)}-{n:03d}" for n in range(lo, hi + 1)]
    return out


def validate(tasks):
    """Schema and graph errors, as a list of strings. Empty means the backlog is valid."""
    errs, seen = [], {}
    for i, t in enumerate(tasks):
        where = t.get("id", f"entry {i + 1}") if isinstance(t, dict) else f"entry {i + 1}"
        if not isinstance(t, dict):
            errs.append(f"{where}: not a mapping")
            continue
        for k in REQUIRED:
            if k not in t:
                errs.append(f"{where}: missing '{k}'")
        for k in t:
            if k not in REQUIRED + OPTIONAL:
                errs.append(f"{where}: unknown field '{k}'")
        if "id" in t:
            if not ID_RE.match(str(t["id"])):
                errs.append(f"{where}: id does not match the id pattern")
            if t["id"] in seen:
                errs.append(f"{where}: duplicate id")
            seen[t["id"]] = t
        if t.get("kind") not in KINDS:
            errs.append(f"{where}: kind must be one of {', '.join(KINDS)}")
        if str(t.get("stage")) not in STAGES:
            errs.append(f"{where}: stage must be one of {', '.join(STAGES)}")
        if t.get("status") not in STATUSES:
            errs.append(f"{where}: status must be one of {', '.join(STATUSES)}")
        if not isinstance(t.get("depends", []), list):
            errs.append(f"{where}: depends must be a list")
    for t in seen.values():
        for d in t.get("depends") or []:
            if d not in seen:
                errs.append(f"{t['id']}: depends on unknown task {d}")
            elif d == t["id"]:
                errs.append(f"{t['id']}: depends on itself")
            elif t.get("status") == "done" and seen[d].get("status") not in ("done", "retired"):
                errs.append(f"{t['id']}: is done but its dependency {d} is {seen[d].get('status')}")
    errs += [f"dependency cycle: {' -> '.join(c)}" for c in cycles(seen)]
    return errs


def cycles(index):
    """Dependency cycles, each as a list of ids that starts and ends with the same id."""
    state, found, stack = {}, [], []

    def visit(i):
        state[i] = 1
        stack.append(i)
        for d in index[i].get("depends") or []:
            if d not in index:
                continue
            if state.get(d) == 1:
                found.append(stack[stack.index(d):] + [d])
            elif d not in state:
                visit(d)
        stack.pop()
        state[i] = 2

    for i in index:
        if i not in state:
            visit(i)
    return found
