---
name: skill-authoring
description: Use when creating, editing, splitting, merging or retiring a project skill, when writing a skill's description or By stage table, when adding or changing skill trigger cases, or when a skill fires on the wrong prompt or fails to fire.
---

# Skill authoring

A skill is an instruction an agent reads cold, mid-task, chosen by its description alone. If the description does not name the situation, the skill never loads; if it names too much, it loads instead of the right one. And a skill nobody has watched change an agent's behaviour may teach nothing. Source: adapted from Jesse Vincent's superpowers (MIT), skill writing-skills, Anthropic's skill-creator (Apache-2.0) and Matt Pocock's writing-for-agents (MIT).

## The format here

`tools/check_rules.py` enforces it (G-059): frontmatter with only `name` (the directory name) and `description`; a description that starts with "Use when", at most 600 characters, with no colon followed by a space; at most 400 body lines; a `## By stage` table with a row for the stage of every rule it teaches; a `## Project binding` section. Every rule the skill names is in [rule-register.yaml](../../../docs/process/rule-register.yaml) with this skill on it, and every rule listing the skill is named in it. After editing, run `node tools/sync-agent-skills.mjs` to mirror `.agents/skills`.

## Write the description for the trigger

Name the situations that should load the skill, one per distinct case, with the word an agent would see in its task first ("Use when writing a migration..."). Synonyms for one situation are one trigger. Leave identity and method to the body (R-SKILL-002), and say the situation, not where its files live: a description that names a repository path is refused, so moving a file never changes which skill a prompt picks (R-SKILL-004). When two skills could fire on the same prompt, narrow one description and say in each body which one owns what ("`design-review` judges design; this skill judges what it breaks").

## Teach rules, link facts

The body teaches rules that live in the register; a rule that exists only in a skill is not enforced (R-SKILL-002). Facts (numbers, ids, table names, timeouts) live in the doc that owns them; link to it and quote only what the reader needs on the spot. Before citing a path, id, column or config key, open the document and check it. Describe the target behaviour positively, with a project example, and drop sentences the model already follows without being told.

## Test it like code

Before relying on a new or changed skill (R-SKILL-001):
1. **Baseline.** Give an agent the realistic task without the skill and note the mistake it makes. If it makes none, the skill may not be needed.
2. **Trigger cases** in [cases.json](../../../tests/skill-triggers/cases.json): one per situation in the description, and one for the nearest neighbouring skill so the overlap is visible. A case may accept two skills when either is a right first choice.
3. **With the skill.** Run the same task and confirm the mistake is gone. Close new loopholes the agent finds, then rerun.

A changed description or case needs its eval: run `node tools/run-skill-triggers.mjs --record --for-change origin/main` and commit `tests/skill-triggers/results.json`. It runs each case three times, and every case when a description changed, because a description can take a prompt from another skill. A case that fails is run ten more times on the branch and ten on the base side by side, and G-078 fails the change only when the base did better by more than chance; one the base does no better on is the model's drift, listed for the weekly gardening run (R-SKILL-003). Record from a worktree with a neutral name: a folder named for skills, triggers or evals makes Claude reach for a skill, so the runner refuses it. If the run is stopped, run the same command again; it continues from the runs already saved, and writes the record only once it has them all. `--ids` reruns a few cases but never stands in for the full eval a description change needs. Fix a failing case by rewording the descriptions, never by editing the case to match.

## Retire what no longer earns its place

When a gate starts enforcing a rule, the skill points to the gate instead of restating it (`mistake-proofing`). A skill that never fires on its cases, or whose rules have all moved to gates, is merged or removed with its register rows updated.

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | Every skill has positive and neighbour cases and a stage row per rule (R-SKILL-001, R-SKILL-002). T0-112 routes skills to headless workers by path and stage; T0-119 checks that skill references are true. |
| [A] | Each stage gate reviews the later rows of every skill (STAGES.md refresh) and the trigger results since the last gate. |
| [B] | Mobile and second-provider skills are added as their own skills or rows, not as exceptions inside web skills. |
| [C] | Skills for data pipelines bind to the analytics and search docs as those are written. |
| [D] | Per-service skills, if any, live with the service and still use the register. |
| [E] | No skill content may hold data the offshore tier must not see; skills stay public-repository safe. |

## Project binding

- Checker and mirror: `tools/check_rules.py`, `tools/sync-agent-skills.mjs`; trigger runner: `tools/run-skill-triggers.mjs`; cases: [cases.json](../../../tests/skill-triggers/cases.json).
- Rules: [rule-register.yaml](../../../docs/process/rule-register.yaml). Stages: [STAGES.md](../../../docs/STAGES.md).
- When prose should become a check: `mistake-proofing`. Reporting test results: `completion-evidence`.
