# Engineering workflow

Stage: `[0]`. Applies to humans and agents. Owner of the rules: founder. Built by T0-018 (tooling) and T0-012 (CI); until they exist, this document is the procedure and the checks in section 9 are run by hand.

Evidence labels used here and in the other foundation documents: **Decided** (owner decision or an accepted ADR), **Verified** (tool documentation read on 2026-12-04; not executed in this repository), **Proposed** (this document; the named task confirms or changes it).

## Contents

- [1. The one rule: no ID, no change](#1-the-one-rule-no-id-no-change)
- [2. Branches and merging (Decided: trunk-based; Proposed: details)](#2-branches-and-merging-decided-trunk-based-proposed-details)
- [3. Commit and pull request format (Decided: Conventional Commits, already in `.gitmessage`)](#3-commit-and-pull-request-format-decided-conventional-commits-already-in-gitmessage)
- [4. Who writes, who reviews (Decided in TESTING_GUIDE.md and SECURITY_COMPLIANCE.md section 11; Proposed: mechanics)](#4-who-writes-who-reviews-decided-in-testing_guidemd-and-security_compliancemd-section-11-proposed-mechanics)
- [5. Versions and changelog](#5-versions-and-changelog)
- [6. CODEOWNERS](#6-codeowners)
- [7. Branch protection and repository settings](#7-branch-protection-and-repository-settings)
- [8. Local hooks (Proposed; scripts in `.githooks/`, enabled by `git config core.hooksPath .githooks`)](#8-local-hooks-proposed-scripts-in-githooks-enabled-by-git-config-corehookspath-githooks)
- [9. Procedure for one task](#9-procedure-for-one-task)
- [10. Open items](#10-open-items)
- [11. ADR and RFC proposal review and acceptance](#11-adr-and-rfc-proposal-review-and-acceptance)

## 1. The one rule: no ID, no change
Every change names a task ID from `docs/product/tasks/` (AGENTS.md, "How work is done"). Code under `apps/server/src/modules/` also names the requirement IDs it implements. The ID is checked in four places so a mistake is caught early and cannot be merged:

| Where | What is checked | Tool |
|---|---|---|
| `commit-msg` git hook | Subject format; `Task:` trailer; `Req:` trailer when module code is staged | `tools/check_commit.py --message` |
| `pre-push` git hook | Branch name; the task it names exists | `tools/check_commit.py --branch` |
| Pull request (CI) | PR title format; `Task:` and `Req:` trailers in the PR body; branch name; every task ID exists in the task files | `tools/check_commit.py --pr-title --pr-body --branch` |
| Source (CI and `pre-commit`) | A `TODO`, `FIXME`, `HACK` or `XXX` comment carries a task ID that exists | `tools/check-hygiene.mjs` |
| Source (CI, `pre-commit` and `pre-push`) | A comment the change adds links a URL or cites a task, requirement, rule, gate, decision or ADR id or a `docs/` path; doc comments on exports and tool directives are exempt (FD-006) | `tools/check-hygiene.mjs --staged`, `--since` |

A task ID is valid when a file of `docs/product/tasks/` is named by it (pattern and schema: `tools/tasks/load.py`). Factory work names a decision in `factory/DECISIONS.md` instead (FD-003). Standing tasks cover recurring work: dependency updates belong to T0-019, repository tooling and CI upkeep to T0-018 and T0-012, a documentation fix to the task of the document it fixes.

## 2. Branches and merging (Decided: trunk-based; Proposed: details)
- One long-lived branch: `main`. It is always releasable to staging.
- Work branches are short-lived and named `<type>/<task-id-lowercase>-<slug>`, for example `feat/t0-041-reservation-ttl`. `<type>` is a Conventional Commits type (section 3). A branch lives at most three working days; a longer task is split.
- **Squash merge only.** One pull request becomes one commit on `main`; merge commits and rebase merges are disabled in repository settings. The squash commit message is the PR title plus the PR body, so the trailers must be in the PR body.
- Linear history on `main`. No force pushes, no deletion, no direct pushes (section 7).
- Feature work that cannot ship complete is hidden behind a feature flag (T0-036), never a long branch.
- The storefront import (T0-017) is three ordered pull requests (copy, format, rename), each squash-merged with its own green checks; there is no exception to squash merging. A pull request that changes only format or names has its squash commit listed in `.git-blame-ignore-revs` by a follow-up; T0-017 made none.

## 3. Commit and pull request format (Decided: Conventional Commits, already in `.gitmessage`)
```
<type>(<scope>): <subject>

<body: why, not what; wrap at 100 columns>

Task: T0-041
Req: INV-001, INV-002
```
- `type`: `feat fix perf refactor style docs test build ci chore revert`.
- `scope`: a module (`inventory`), a package (`domain-et`, `db`, `contracts`), an app (`server`, `storefront`, `mobile`) or `repo`, `docs`, `deps`. Lowercase kebab-case.
- `subject`: imperative, lowercase first letter, no trailing period, at most 72 characters in total on the first line.
- `Task:` one task ID. `Req:` one or more requirement IDs, comma separated, required when the change touches `apps/server/src/modules/`.
- Breaking a shipped contract is not a commit type: it needs an ADR and a new API version (ADR-0013), and the commit says `Breaking:` in its body.
- A pull request carries the same title, trailers and the definition-of-done checklist (`.github/pull_request_template.md`). It also pastes the verification commands from the task and their output.
- Agents add the attribution trailer the harness gives them; the checker ignores trailers it does not know.

## 4. Who writes, who reviews (Decided in TESTING_GUIDE.md and SECURITY_COMPLIANCE.md section 11; Proposed: mechanics)
| Change | Author | Required review |
|---|---|---|
| A deep change (AGENT_OPERATING_MANUAL.md) | Agent or founder | An **independent agent review** by a different agent session that did not write the change, run against the spec and the definition of done. The result is recorded as the required status check `agent-review` (section 7). |
| Payment, ledger, stored value, permissions, authentication, privacy, migrations, fiscal | Agent or founder | The above plus **founder review** (a human). Enforced by CODEOWNERS on those paths (section 6). |
| Any other change except an ADR (section 11) | Agent or founder | None; the founder approves CODEOWNERS paths. |
| Dependency updates (Renovate) | Renovate | CI green. Runtime-dependency majors and anything in the strict zone also get `agent-review`; security updates for money, auth or crypto libraries get founder review. |

- Agent-authored pull requests are opened from a **machine identity** (a bot account or a GitHub App), never from the founder's account. Otherwise the founder cannot approve them, and GitHub does not let an author approve their own pull request (Verified: GitHub documentation).
- **External review:** [`.github/workflows/ocr-review.yml`](../../.github/workflows/ocr-review.yml) runs OpenCodeReview once on every pull request from this repository, when it opens or leaves draft, within a token budget, and posts one advisory summary comment. It uses a model the founder configures (secrets `OCR_LLM_URL`, `OCR_LLM_AUTH_TOKEN`; variables `OCR_LLM_MODEL`, `OCR_LLM_USE_ANTHROPIC`); a provider other than the builder's gives the independent view. It is not a required check and does not replace the agent review or the founder's approval. Pull requests from forks are skipped, so outside code never runs next to the key.
- The machine identity is the GitHub account `MakeMoneyOnly` (write access, not a code owner). Its commits use its GitHub no-reply address; no personal e-mail address is committed.
- The reviewing agent receives the diff, the task file, the requirement text and the definition of done. It does not receive the author's reasoning. Its findings are written to the PR as one comment; the status check passes only when no blocking finding is open.
- No agent merges. The agent account has write access, so the ruleset's required approval and the agent guard (which refuses `gh pr merge` and the merge API calls to every agent) keep it from merging. The factory's `merge` stage is code, not an agent (factory/DECISIONS.md): the `factory-merge` workflow in GitHub approves and squash-merges the exact reviewed commit with the founder's token, which only that workflow holds, when every check passed and no changed path is in `.github/CODEOWNERS` (a change to only the `status` of the pull request's own task file in `docs/product/tasks/` does not count); otherwise the founder approves and merges. The founder's account is not logged in to `gh` on the machine where agents run.

## 5. Versions and changelog
| Artifact | Identity | Where it comes from |
|---|---|---|
| Server and web (Proposed) | `YYYY.MM.DD.N` calendar release plus the short git SHA, for example `2026.12.04.1+3f9c2ab`. `N` counts releases that day. | Git tag `release/<id>` created by the release job; the image tag is the same id. |
| Mobile (Decided: ADR-0020; Proposed: numbering) | Semantic version `MAJOR.MINOR.PATCH` in the app config; build numbers are incremented by the build service. Minor or major only when native code, permissions or the minimum API version change. | Store release. The server's app-version gate (T0-036) holds the minimum supported version. |
| Packages inside the monorepo | Not versioned or published; they are workspace packages (`workspace:*`). | `pnpm-workspace.yaml` |
| API | No URL versioning (ADR-0013). Breaking changes go through a media-type version and an ADR. | `packages/contracts` |

`CHANGELOG.md` is generated from the squash commit subjects between two release tags, grouped by type, with task IDs linked. It is never edited by hand. A user-visible change that needs words for customers goes through the notification or policy documents, not the changelog.

## 6. CODEOWNERS
[`.github/CODEOWNERS`](../../.github/CODEOWNERS) lists the sensitive paths, whose changes need the founder's approval as code owner. Every other pull request needs one approval too (`required_approving_review_count: 1`), so nothing reaches `main` without an approval on the founder's account: the founder's own, or the factory's `factory-merge` workflow for a reviewed pull request that changes no path listed here (factory/DECISIONS.md). The agent account has write access and could otherwise merge its own pull requests; the agent guard refuses `gh pr merge` to every agent. The files that define the checks, the factory and the agents' instructions and configuration are listed here, so a change to them always waits for the founder. Skills are not, when their front matter holds only a name and a description and they hold no `` !`command` `` (G-069); they merge on the factory's checks, with a review when the change is deep (factory/DECISIONS.md item 8). `tools/test_check_pr_scope.py` fails if it misses a money, authentication or security module.

## 7. Branch protection and repository settings
The ruleset for `main` is [`.github/rulesets/main.json`](../../.github/rulesets/main.json), applied when the public repository is created (`gh api repos/<owner>/<repo>/rulesets --input .github/rulesets/main.json`). It requires a pull request, code-owner review, the `gates` check (G-057), the merge queue, so no branch needs updating first (T0-154), linear history, squash merges and signed commits (the rule checks a pull request's own commits as well as the squash commit GitHub signs, so every commit is signed where it is made, and the `pre-push` hook refuses an unsigned one; GitHub Docs, "Available rules for rulesets", Require signed commits), and it forbids force pushes and deletion. Nobody can bypass it, the founder included.

`agent-review` (G-003) becomes a required check once a runner posts it; requiring it before then would block every merge.

Repository settings outside the ruleset: secret scanning and push protection on, as a second layer behind gitleaks; Actions token read-only by default; third-party actions pinned by digest (SUPPLY_CHAIN.md); no `pull_request_target` workflow that checks out pull-request code.

The offshore remote is the place where review happens; the onshore mirror is read-only for humans except during a break-glass hotfix (HOSTING_AND_DEPLOYMENT.md). A hotfix built from the mirror is reconciled into `main` by a pull request within one working day, with the same checks.

## 8. Local hooks (Proposed; scripts in `.githooks/`, enabled by `git config core.hooksPath .githooks`)
Plain scripts, no hook framework, so the hooks run before any dependency is installed and nothing can be silently skipped.

| Hook | Runs | Fails when |
|---|---|---|
| `commit-msg` | `tools/check_commit.py --message "$1" --staged-paths` | format, trailers or unknown task ID |
| `pre-commit` | `tools/check-hygiene.mjs --staged`; `gitleaks git --pre-commit --staged --redact`; `biome check --staged` | a hygiene finding, a secret, a Biome error. A missing tool is an error, never a skip. |
| `pre-push` | the branch name rule of section 2 on every branch pushed; a signature on every pushed commit no remote branch has (section 7); hygiene and CI's documentation checks on the working tree (T0-144); then all of CI in a local container (`pnpm ci:local`), and a branch push that cannot run it, without Docker or for another commit than the checked-out one, is refused; only a person may set `CI_LOCAL_SKIP=1` to run typecheck and tests instead (factory/DECISIONS.md FD-012) | a failure, naming the check |

The hook files are committed executable (`git update-index --chmod=+x .githooks/*`), because Linux and macOS checkouts refuse to run a hook without the executable bit. `--no-verify` is not a workflow. CI repeats every hook check, so skipping a hook only moves the failure to the pull request. Hooks installed by `pnpm install` run a `prepare` script that sets `core.hooksPath` (T0-018).

## 9. Procedure for one task
1. Read the task file, requirement IDs and module `SPEC.md`; write acceptance tests first (AGENTS.md).
2. Branch `type/t0-xxx-slug` from an up-to-date `main`.
3. Implement the smallest change; run the verification commands from the task.
4. Open the pull request from the template; paste verification output; request `agent-review` if section 4 requires it.
5. Fix findings; push. The founder reviews and merges anything touching `.github/CODEOWNERS` paths; the factory's `factory-merge` workflow squash-merges the rest once the reviewed commit is green, a change to only the `status` of its own task file included (factory/DECISIONS.md).
6. The release job tags and deploys to staging (ENVIRONMENTS.md); promotion to production is a separate, human-triggered step.

## 10. Open items
- Until T0-018 specifies and T0-012 wires the posting of `agent-review`, the reviewer pastes the result into the PR and the founder confirms it before merging.

## 11. ADR and RFC proposal review and acceptance
Architecture decisions and RFCs follow the lifecycle and metadata rules in [`docs/adr/README.md`](../adr/README.md) and `adr_rfc_governance_policy` in [`docs/process/authority.md`](authority.md):
1. Propose a new decision as a sequentially numbered ADR (`docs/adr/NNNN-<slug>.md`) with `Status: Proposed`, `Stage:`, `Date:`, `Owner:`, `Supersedes:`, `Superseded by: None`, `RFC/Issue:`, and `## Revisit trigger`. Existing ADR numbers are never renumbered.
2. Submit the proposal in a PR with `agent-review`; decisions affecting contracts, privacy, compliance, payments, ledger, permissions, authentication, or migrations require founder review (`docs/adr/` is in CODEOWNERS).
3. Record the outcome as `Accepted`, `Rejected`, or `Withdrawn`. Accepted ADRs never change semantic meaning in place; later changes require a new superseding ADR that records `Supersedes: ADR-XXXX` and updates the prior ADR header to `Status: Superseded` and `Superseded by: ADR-YYYY`.
