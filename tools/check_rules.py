"""Rule-register and agent-skill checker and generator. Run from the repository root:

    python3 -I tools/check_rules.py            # verify
    python3 -I tools/check_rules.py --write    # regenerate docs/process/rule-register.md

Checks on docs/process/rule-register.yaml and .claude/skills:
1. every rule has the required fields with valid values; ids match R-AREA-NNN and are unique;
2. a gate-enforced rule names a gate that exists in docs/testing/quality-gates.yaml; a check id must exist in
   tools/check-test-quality.mjs and every check in that file is claimed by exactly one rule;
3. a review-enforced rule carries a checklist question;
4. every skill a rule names exists, has a valid header, a project binding and names each of its rules;
5. every skill names only rules that exist and lists itself on each rule it names, and has at least one rule;
6. every skill has a '## By stage' table, rows tagged [0], [A] .. [E], with at least one row for the stage of
   each of its rules, so an agent applies the rows up to the task's stage and keeps later rows compatible only;
7. docs/process/rule-register.md equals the table generated from the register.
"""
import re
import subprocess
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent
REGISTER = Path("docs/process/rule-register.yaml")
OUTPUT = Path("docs/process/rule-register.md")
GATES = Path("docs/testing/quality-gates.yaml")
TQ_SOURCE = Path("tools/check-test-quality.mjs")
SKILLS = Path(".claude/skills")

REQUIRED = ("id", "rule", "source", "enforcement", "stage", "skills")
STAGES = ("0", "A", "B", "C", "D", "E")
RULE_ID = re.compile(r"^R-[A-Z]+-\d{3}$")
RULE_REF = re.compile(r"\bR-[A-Z]+-\d{3}\b")
CHECK_ID = re.compile(r"^TQ-\d{3}$")
MAX_DESCRIPTION = 600
MAX_BODY_LINES = 400
BY_STAGE = re.compile(r"^## By stage\s*$(.*?)(?=^## |\Z)", re.M | re.S)
STAGE_ROW = re.compile(r"^\|\s*\[(0|A|B|C|D|E)\]", re.M)
LINK = re.compile(r"\]\((references/[^)#\s]+)")


def load_register(root: Path) -> list[dict]:
    data = yaml.safe_load((root / REGISTER).read_text(encoding="utf-8"))
    if not isinstance(data, dict) or not isinstance(data.get("rules"), list):
        raise SystemExit("rule-register.yaml must contain a top-level list named rules")
    return data["rules"]


def gate_ids(root: Path) -> set[str]:
    data = yaml.safe_load((root / GATES).read_text(encoding="utf-8"))
    return {gate["id"] for gate in data["gates"]}


def implemented_checks(root: Path) -> set[str]:
    text = (root / TQ_SOURCE).read_text(encoding="utf-8")
    return set(re.findall(r"^\s*'(TQ-\d{3})':\s*\{", text, re.M))


def read_skill(path: Path) -> tuple[dict, str]:
    text = path.read_text(encoding="utf-8")
    match = re.match(r"^---\r?\n(.*?)\r?\n---\r?\n(.*)$", text, re.S)
    if not match:
        raise ValueError("missing frontmatter")
    header = yaml.safe_load(match.group(1))
    if not isinstance(header, dict):
        raise ValueError("frontmatter is not a mapping")
    return header, match.group(2)


def _is_link(path: Path) -> bool:
    is_junction = getattr(path, "is_junction", lambda: False)
    return path.is_symlink() or is_junction()


def tracked_files(root: Path) -> list[str] | None:
    """Files git tracks under root (POSIX paths), or None when root is not a git work tree. Checks read tracked
    files only, so a stray worktree, build output or scratch folder never changes their result."""
    try:
        out = subprocess.run(["git", "-C", str(root), "ls-files", "-z"], capture_output=True, check=True)
    except (OSError, subprocess.CalledProcessError):
        return None
    if subprocess.run(["git", "-C", str(root), "rev-parse", "--show-toplevel"], capture_output=True, text=True).stdout.strip() != root.resolve().as_posix():
        return None
    return sorted(p for p in out.stdout.decode("utf-8").split("\0") if p)


def skill_dirs(root: Path) -> list[Path]:
    base = root / SKILLS
    if not base.is_dir():
        return []
    files = tracked_files(root)
    if files is not None:
        prefix = Path(SKILLS).as_posix().rstrip("/") + "/"
        names = {f[len(prefix):].split("/")[0] for f in files if f.startswith(prefix) and f.count("/") > prefix.count("/")}
        return sorted(base / n for n in names if not n.startswith("_") and not _is_link(base / n))
    return sorted(
        p
        for p in base.iterdir()
        if p.is_dir() and not _is_link(p) and not p.name.startswith("_")
    )


def check_rules(rules: list[dict], root: Path) -> list[str]:
    problems: list[str] = []
    seen: set[str] = set()
    gates = gate_ids(root)
    checks = implemented_checks(root)
    claimed: dict[str, str] = {}
    skills_present = {p.name for p in skill_dirs(root)}

    for index, rule in enumerate(rules):
        rid = str(rule.get("id", f"#{index}"))
        for key in REQUIRED:
            if rule.get(key) in (None, "", []):
                problems.append(f"{rid}: missing {key}")
        if not RULE_ID.match(rid):
            problems.append(f"{rid}: id must look like R-AREA-NNN")
        if rid in seen:
            problems.append(f"{rid}: duplicate id")
        seen.add(rid)
        if str(rule.get("stage")) not in STAGES:
            problems.append(f"{rid}: stage must be one of {', '.join(STAGES)}")
        enforcement = rule.get("enforcement") or {}
        kind = enforcement.get("kind")
        if kind == "gate":
            gate = enforcement.get("gate")
            if gate not in gates:
                problems.append(f"{rid}: gate {gate} is not in the gate catalogue")
            check = enforcement.get("check")
            if check is not None:
                if not CHECK_ID.match(str(check)) or check not in checks:
                    problems.append(f"{rid}: check {check} is not implemented in {TQ_SOURCE}")
                elif check in claimed:
                    problems.append(f"{rid}: check {check} is already enforced by {claimed[check]}")
                else:
                    claimed[check] = rid
        elif kind == "review":
            if len(str(enforcement.get("checklist", ""))) < 20:
                problems.append(f"{rid}: a review rule needs a checklist question of at least 20 characters")
        else:
            problems.append(f"{rid}: enforcement kind must be gate or review")
        for skill in rule.get("skills") or []:
            if skill not in skills_present:
                problems.append(f"{rid}: skill {skill} does not exist under {SKILLS}")
    for check in sorted(checks - set(claimed)):
        problems.append(f"{check}: implemented in {TQ_SOURCE} but no rule claims it")
    return problems


# Top-level folders the architecture plans before they exist: apps/storefront and apps/server (ADR 0001,
# docs/architecture/NAMING_CONVENTIONS.md) and infra/ (ADR 0033), so creating one never fails an unrelated change.
PLANNED_TOP = {"apps", "infra"}


def repo_paths(text: str, root: Path) -> list[str]:
    """Tokens of `text` that are paths in the repository: their first segment, after any `./`, is a top-level file or
    folder, or one the architecture plans."""
    top = ({p.name for p in root.iterdir()} if root.is_dir() else set()) | PLANNED_TOP
    found = []
    for token in re.findall(r"[\w.-]+/[\w./-]*", text):
        first = token.removeprefix("./").split("/")[0]
        if first in top:
            found.append(token.rstrip(".,;"))
    return found


def check_skills(rules: list[dict], root: Path) -> list[str]:
    problems: list[str] = []
    by_id = {str(r.get("id")): r for r in rules}
    for directory in skill_dirs(root):
        name = directory.name
        skill_file = directory / "SKILL.md"
        if not skill_file.is_file():
            problems.append(f"{name}: SKILL.md is missing")
            continue
        try:
            header, body = read_skill(skill_file)
        except ValueError as error:
            problems.append(f"{name}: {error}")
            continue
        if header.get("name") != name:
            problems.append(f"{name}: frontmatter name must equal the directory name")
        description = str(header.get("description", ""))
        if not description.startswith("Use when"):
            problems.append(f"{name}: description must start with 'Use when' so it triggers on the situation")
        if len(description) > MAX_DESCRIPTION:
            problems.append(f"{name}: description is longer than {MAX_DESCRIPTION} characters")
        for path in repo_paths(description, root):
            problems.append(f"{name}: description names the repository path {path}; say the situation instead and keep "
                            "the path in the body, so moving a file never changes which skill a prompt picks (FD-011)")
        if len(body.splitlines()) > MAX_BODY_LINES:
            problems.append(f"{name}: SKILL.md is longer than {MAX_BODY_LINES} lines; move detail into references/")
        if not re.search(r"^## Project binding\s*$", body, re.M):
            problems.append(f"{name}: missing a '## Project binding' section that points at the repository documents")
        for ref in LINK.findall(body):
            if not (directory / ref).is_file():
                problems.append(f"{name}: linked file {ref} does not exist")
        named = set(RULE_REF.findall(body))
        for rid in sorted(named):
            if rid not in by_id:
                problems.append(f"{name}: names {rid}, which is not in the register")
            elif name not in (by_id[rid].get("skills") or []):
                problems.append(f"{name}: names {rid}, but the register does not list this skill on it")
        owned = {rid for rid, r in by_id.items() if name in (r.get("skills") or [])}
        if not owned:
            problems.append(f"{name}: no rule in the register lists this skill")
        for rid in sorted(owned - named):
            problems.append(f"{name}: the register lists this skill on {rid}, but SKILL.md never names it")
        section = BY_STAGE.search(body)
        if not section:
            problems.append(f"{name}: missing a '## By stage' table that says what applies at each stage")
            continue
        rows = set(STAGE_ROW.findall(section.group(1)))
        for rid in sorted(owned):
            stage = str(by_id[rid].get("stage"))
            if stage in STAGES and stage not in rows:
                problems.append(f"{name}: {rid} applies from stage {stage}, but the By stage table has no [{stage}] row")
    return problems


def render(rules: list[dict]) -> str:
    lines = [
        "# Rule register",
        "",
        "Generated from [rule-register.yaml](rule-register.yaml) by `python3 -I tools/check_rules.py --write`. Do not edit by hand: change the YAML, regenerate, and commit both files. `python3 -I tools/check_rules.py` fails when this file is out of date.",
        "",
        "Every rule an agent must follow, where it comes from, and what enforces it. **Gate** means a check in [QUALITY_GATES.md](../testing/QUALITY_GATES.md) fails the pull request. **Review** means no tool can decide, so the independent review agent must answer the checklist question and record the answer. A rule with no enforcement is not a rule, and a new book's rules are added here, never only in a skill.",
        "",
        "| ID | Rule | Source | Enforced by | Stage | Skills |",
        "|---|---|---|---|---|---|",
    ]
    for rule in rules:
        enforcement = rule["enforcement"]
        if enforcement["kind"] == "gate":
            by = f"gate {enforcement['gate']}" + (f" ({enforcement['check']})" if enforcement.get("check") else "")
        else:
            by = f"review: {enforcement['checklist']}"
        skills = ", ".join(f"`{s}`" for s in rule["skills"])
        lines.append(f"| {rule['id']} | {rule['rule']} | {rule['source']} | {by} | [{rule['stage']}] | {skills} |")
    gate_count = sum(1 for r in rules if r["enforcement"]["kind"] == "gate")
    lines += ["", f"{len(rules)} rules; {gate_count} enforced by a gate and {len(rules) - gate_count} by review.", ""]
    return "\n".join(lines)


def main(argv: list[str]) -> int:
    write = "--write" in argv
    rules = load_register(ROOT)
    problems = check_rules(rules, ROOT) + check_skills(rules, ROOT)
    expected = render(rules) if not problems or write else None
    if write:
        if problems:
            print("\n".join(problems), file=sys.stderr)
            return 1
        (ROOT / OUTPUT).write_text(expected, encoding="utf-8", newline="\n")
        print(f"wrote {OUTPUT}")
        return 0
    if not problems and (ROOT / OUTPUT).read_text(encoding="utf-8") != expected:
        problems.append(f"{OUTPUT} is out of date; run python3 -I tools/check_rules.py --write")
    if problems:
        print("\n".join(problems), file=sys.stderr)
        return 1
    print(f"rule register OK: {len(rules)} rules, {len(skill_dirs(ROOT))} skills")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
