# Agent operating manual

What the checks cannot do for you. Everything a tool enforces is in [gates/](../testing/gates/README.md); this page names the tool and does not repeat its rules.

## Roles
Each role is a separate session with fresh context. The founder runs them from T3 Code, which starts Claude Code, Codex and Antigravity threads side by side and chooses the model for each thread. The order of the work and each role's instructions are the software factory: the blueprint in [factory/factory.yaml](../../factory/factory.yaml) and one `worker.md` per role (factory/DECISIONS.md).

| Role | Does | Never |
|---|---|---|
| Founder | Decides; approves and merges every pull request that touches a path in `.github/CODEOWNERS` | — |
| Merge stage (code in GitHub's `factory-merge` workflow, not an agent) | Approves and squash-merges the reviewed commit with the founder's token, which only that workflow holds, when every check is green and no changed path is in `.github/CODEOWNERS`, a change to only the status of its own task file excepted (factory/DECISIONS.md) | Any agent merging, approving, dispatching a workflow, answering a founder gate, or reading or switching the GitHub login (the guard refuses it) |
| Builder | One task on one branch: tests first, then the smallest change (AGENTS.md) | Reviews its own work; merges |
| Reviewer | Reviews the diff against the task, the spec and [DEFINITION_OF_DONE.md](../testing/DEFINITION_OF_DONE.md); does not see the builder's reasoning | Edits the code under review |

Any harness may build or review. ENGINEERING_WORKFLOW.md section 4 says which changes get an agent review. Deep means a money, authentication, privacy or migration path, or five or more changed files outside `docs/`. The reviewer is a fresh session given nothing from the build, on any provider; the factory uses a panel (FD-004 item 2). A change without one merges on the gates, the test audit and its evidence, and the founder still merges every change to a CODEOWNERS path (founder decision, 2026-12-18; factory/DECISIONS.md item 5). Sonnet 5.5 runs the quick checks: the test audit, the graders, and sub-agent spec, lint and pre-push checks. The `test-auditor` sub-agent runs on Sonnet and the `reviewer` sub-agent on Opus (`.claude/agents/`). For money, authentication and security code the pull request declares the reviewer (below).

## Session: start, recover, hand off
1. **Start.** Run `python3 -I tools/tasks/next.py`, or take the task the founder names. Follow the read order in [context-routing-manifest.yaml](context-routing-manifest.yaml).
2. **Claim.** Work on a branch named `type/t0-041-slug` and open a draft pull request from the template at once; the task ID in the branch and the `Task:` line claim it (G-002).
3. **Hand off.** Before a session ends, update the draft pull request's "What and why" with what is done, what is next and any open question. That text, the branch and the task row are the only memory a later session gets.
4. **Recover.** A new session resumes from the branch and the draft pull request, never from a summary or recollection. If they disagree with the task row, the task row wins and the session stops to ask.
5. **Status.** A task's `status` in its file, `docs/product/tasks/<id>.yaml`, changes only in the pull request that does the task: the builder sets it to `done` there, next to the task's `VERIFICATION_LOG.md` entry, so the merge makes both true at once. `claimed` and `in_review` are not written; the open pull request shows them. Only the founder sets `retired` or changes another task's status. `tools/tasks/check.py` refuses a `done` task whose dependencies are not done.

## Money, authentication and security
For the modules in `SENSITIVE` in [`tools/check_pr_scope.py`](../../tools/check_pr_scope.py) (G-065):
- **Two pull requests.** The tests and the SPEC.md or TESTS.md changes merge first; the pull request that changes the code may not touch them. The implementation cannot move the goalposts it is checked against.
- **An independent reviewer.** The body says `Built-by:` and `Reviewed-by:` (`anthropic`, `openai`, `google` or `human`), and the two differ, or they match and the body also says `Review-context: none`: the review came from a fresh agent session given nothing from the build and no other review, such as a sub-agent on another model (founder decision, 2026-12-17). Declare it only when true. The founder also reviews, because CODEOWNERS covers these paths.

## Enforcement
Hooks are a guardrail; the vendors say so themselves. The boundary is on the server.
1. **Agent guard** (G-061): one policy, [`tools/agent-guard/`](../../tools/agent-guard/policy.mjs), wired into `.claude/settings.json`, `.codex/hooks.json` and `.agents/hooks.json`. In Claude Code it also checks every command a skill runs as it loads (the `PreSkillShellCommand` event, set to block if the hook fails; Claude Code 2.1.332 or later, which `pnpm factory doctor` checks); G-069 keeps such commands out of skills that merge without the founder. Before a `gh pr create` or `gh pr edit` sends a title or body, it runs CI's pull-request checks on them and refuses text that would fail (factory/DECISIONS.md FD-012). It fails closed: an event it cannot read is refused. Codex runs a project hook only after the founder trusts it in `/hooks`, again after every change to it.
2. **Git hooks** in `.githooks/`, for every contributor and harness (ENGINEERING_WORKFLOW.md section 8).
3. **CI and the ruleset on `main`** ([`.github/rulesets/main.json`](../../.github/rulesets/main.json)): the `gates` check, code-owner review, no force push. Nothing that passes locally merges without them.
4. **T3 Code thread settings.** Builder threads run Supervised or with auto-accepted edits, each on its own worktree and branch; never Full access, and never on the main checkout.
