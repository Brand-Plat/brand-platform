# Software supply chain

Stage: `[0]` rules and configuration, `[A]` signing and SBOM in the release pipeline. Decision record: ADR-0042. Built by T0-019 (with T0-010, which sets the package-manager settings in `pnpm-workspace.yaml`, and T0-012 for CI). Extends TECH_STACK.md "Dependency policy" and SECURITY_COMPLIANCE.md section 4; it does not replace them.

Evidence labels: **Decided**, **Verified** (documentation read 2026-12-04, not executed here), **Proposed**. Every setting below that a tool reads is written from documentation; T0-019 runs each one against a deliberately bad fixture and records the result in VERIFICATION_LOG.md.

## 1. Threats this addresses
A malicious or hijacked version of a package we depend on; a typo-squatted or invented package name added by an agent; an install script that runs code on a build machine; a dependency whose licence forbids our use; a build artefact that is not the one that passed review; a secret leaked in history. The money, identity and fiscal code is the reason to be strict, not the size of the codebase.

## 2. Package manager rules (pnpm)
| Rule | Setting or procedure | Evidence |
|---|---|---|
| Frozen installs | CI and the release job run `pnpm install --frozen-lockfile`; a lockfile that would change fails the job | Decided (TECH_STACK.md) |
| Exact versions | `save-exact=true`; no `^` or `~` in any `package.json` under `apps/` or `packages/`; ranges only in `engines` and peer ranges | Proposed; checked by `tools/check-hygiene.mjs` |
| Cooling-off period | `minimumReleaseAge` in `pnpm-workspace.yaml`, in minutes: 4320 (three days) for everything; the same value in Renovate so the two agree | Verified: pnpm setting exists since v10.16.0 and is in minutes (pnpm 12 documentation, read 2026-12-15); it covers transitive dependencies and the `devEngines` runtime. Set to 4320 in `pnpm-workspace.yaml` (T0-010); the value is Proposed |
| No trust downgrade | `trustPolicy: no-downgrade` (set by T0-010); an exception goes in `trustPolicyExclude` with a comment naming the package, version and the reason it was investigated | Verified: since pnpm v10.21.0 |
| No exotic transitive sources | `blockExoticSubdeps: true` (no git or tarball URLs below the top level; set by T0-010) | Verified: since v10.26.0 |
| Install scripts off by default | `strictDepBuilds: true` and an explicit allow-list of packages whose build scripts may run, each with a reason in `pnpm-workspace.yaml` comments | Verified that the settings exist; for the pinned pnpm 12 the allow-list is the `allowBuilds` map (`onlyBuiltDependencies` was removed in pnpm 11; checked 2026-12-15). T0-010 sets an empty map: no dependency needs an install script |
| No install hooks | `pnpmfile: []`, so pnpm loads no `.pnpmfile.cjs` or `.pnpmfile.mjs`: a hook can change any dependency, and the lockfile records the hook file but not the files it loads | Verified in a scratch project on pnpm 12.29.0, 2026-12-25; setting: https://pnpm.io/pnpmfile; checked by `tests/factory/dependencies.test.mjs` |
| Direct dependencies from the registry only | A direct dependency whose version is a git URL, a tarball URL or a `file:` path outside the workspace fails the hygiene check | Proposed |
| One registry | `.npmrc` points to the onshore mirror (Verdaccio, ADR-0041) once it exists, and to the public registry before that; no per-package registry overrides | Proposed |
| Signature check | `pnpm audit signatures` verifies registry signatures against the lockfile integrity; it needs pnpm 11.1.0 or later (Verified). The repository pins pnpm 12.29.0 (ADR-0045), which has the command. A mirror that does not publish signing keys is skipped by the command, so the nightly job also runs it against the upstream registry. | Verified (command); Proposed (use) |

## 3. Adding a dependency (agents and humans)
An agent never adds a package from memory. Before `pnpm add`:
1. Confirm the package exists and is the one intended: `pnpm view <name> name version time.modified license repository maintainers dist-tags`. A name that does not resolve, or that resolves to a different project than the one the agent meant, is a hallucination or a typo-squat: stop.
2. Check the licence against TECH_STACK.md item 6 (MIT, BSD, Apache-2.0, ISC, MPL-2.0 allowed for runtime; GPL, AGPL, SSPL, BUSL, FSL and unknown not allowed).
3. Record the row in [DEPENDENCY_REGISTER.md](../architecture/DEPENDENCY_REGISTER.md): tier, licence, maintainer count and last release date, size, why not a few lines of our own code, task ID. A single-maintainer runtime dependency needs a written fallback plan.
4. Check whether it declares install scripts; if it does, justify the allow-list entry or choose another package.
5. Add it with the exact version, in the package that uses it (not the workspace root unless it is a repository tool).
6. The pull request shows the lockfile diff; the reviewing agent, or the author when the change gets no agent review, confirms in the pull request that the diff contains only the package and its expected transitive dependencies. The founder approves every lockfile change (CODEOWNERS).

`tools/check-hygiene.mjs` fails a pull request if a package under `apps/` or `packages/` declares a runtime dependency with no row in the register, if source imports a package that its `package.json` does not declare, or if the register has a row for a package nobody declares.

## 4. Updating dependencies
| Policy | Value |
|---|---|
| Tool | Renovate, self-hosted as a scheduled GitHub Action with a token held as a repository secret (Verified: Renovate is AGPL-3.0-only, which is allowed for a build tool that is not linked into the product; a self-hosted action exists). It runs offshore against the offshore remote. Dependabot is not used, to keep one tool and one set of rules. |
| Schedule | One run per week, early Monday (East Africa Time); security updates are raised as soon as they are known |
| Age gate | `minimumReleaseAge` equal to pnpm's, and `internalChecksFilter: "strict"` so no branch is created for an update that has not passed the age check (Verified: both options exist) |
| Grouping | One runtime dependency per pull request ("scheduled one-at-a-time upgrades", TECH_STACK.md). Repository tooling (Biome, Vitest, Playwright, types) may be grouped weekly. |
| Merging | No automerge. Every update goes through the full gate set; runtime-dependency majors and anything in the strict zone also get `agent-review` ([ENGINEERING_WORKFLOW.md](../process/ENGINEERING_WORKFLOW.md) section 4; how the factory tells: factory/decisions/FD-001.md item 5); updates to money, authentication, cryptography, database drivers and framework majors also get founder review |
| Actions and images | `helpers:pinGitHubActionDigests` pins every GitHub Action to a commit digest (Verified); base images are pinned by digest and updated by Renovate the same way |
| Commit format | Branch prefix `deps/`; commit type `build(deps)`; body carries `Task: T0-019`. Renovate's `commitBody` option supplies the trailer (an option of that name exists; the exact template is confirmed in T0-019) |
| Majors | A major version is an upgrade task with its own task ID, a changelog reading and a rollback note, never a bot pull request merged unread |
| Runtime and package manager | Node.js and pnpm versions are bumped by hand through the single pin per artefact (ENVIRONMENTS.md section 7) |

## 5. Scanning
| Scan | Tool | Runs | Evidence |
|---|---|---|---|
| Known vulnerabilities in the lockfile | OSV-Scanner, with its vulnerability database downloaded in advance so the scan works without an outbound call from the runner (`--offline --download-offline-databases`); `pnpm-lock.yaml` is a supported input | pull request (changed lockfile), nightly (always), release | Verified |
| Same, from the registry | `pnpm audit` as a second opinion, at level `high` | nightly | Verified command; Proposed use |
| Licences | `pnpm licenses list --json --prod --recursive` compared with the allow-list in `tools/licences.allow.json`; unknown and not-listed licences fail | pull request (changed lockfile), release | Verified: command exists with `--json` and `--prod`; the comparison script is Proposed (T0-019) |
| Secrets in the working tree and history | gitleaks (MIT): `gitleaks git --pre-commit --staged --redact` in `pre-commit` (the older `protect` and `detect` commands are deprecated since v8.19.0), a full-history scan nightly and at release. TruffleHog is not used: it is AGPL-3.0 and its verification step calls the services the secret belongs to over the network. | hook, pull request, nightly | Verified |
| Images | OSV-Scanner on the SBOM or the image | release | Proposed (confirm in T0-019) |

A finding is handled by the rules in SECURITY_TESTING.md section 6 (severity, time to fix, accepted-risk record).

## 6. SBOM, signing, provenance
| Item | Decision | Evidence |
|---|---|---|
| SBOM | Syft (Apache-2.0) generates a CycloneDX JSON SBOM per container image at release; the SBOM for each release is stored with the release record in the onshore registry or artefact store (SECURITY_COMPLIANCE.md: SBOM per release) | Verified: Syft emits CycloneDX and SPDX |
| Signing | cosign signs each image digest and attaches the SBOM as an attestation. The key never leaves OpenBao: cosign addresses it as an `openbao://` key (a `hashivault://` URI is also accepted by cosign's KMS support) | Verified that the URI schemes exist; Proposed that OpenBao's transit engine satisfies cosign's key requirements, to be proven in S-008 |
| No public transparency log | Signing runs with `--tlog-upload=false` so no signature or image name goes to a public service; the trade-off is that verification relies on our own key and not on a public log | Verified: the flag exists; Decided in ADR-0042 |
| Verification | The pull-based deploy agent verifies the signature and the SBOM attestation before it starts any image, in staging and in production; an unsigned or mismatched image is refused and an alert fires | Proposed (T0-050 proves it) |
| Build provenance | The build runs on the onshore runner from the merged commit; the release record lists commit SHA, lockfile hash, runner id and the image digest. A formal SLSA attestation is not claimed. | Proposed |
| Private npm packages | We publish nothing to npm. Workspace packages are private and linked by `workspace:*`, so npm provenance for our own packages does not apply. For packages we consume, `trustPolicy` and `pnpm audit signatures` are the equivalent checks. | Decided |
| Mobile | Store signing keys are held by the company, not on one person's laptop (SECURITY_COMPLIANCE.md section 4); the CI build service holds them as encrypted secrets or the stores' managed signing is used | Decided (SECURITY_COMPLIANCE.md); Proposed (mechanism, S-009) |

## 7. Build environment
- Builds run on the onshore runner as an unprivileged user in a fresh container; the runner has no credential for staging or production and no network path to them except the registry push credential and the mirror.
- The runner's network allowlist is the mirror, the registry and the Git mirror; an install that needs another host fails and is investigated, not allowed.
- Third-party GitHub Actions run only on the offshore side with a read-only token. The external review (`.github/workflows/ocr-review.yml`) follows the same rule: the pinned OpenCodeReview CLI runs with a read-only token, and our own step, holding no model key, posts its findings; the onshore release job uses scripts committed in `infra/` and tools installed from pinned, checksum-verified downloads.
- Base images are minimal, pinned by digest and rebuilt weekly from the mirror.
- A cache poisoned by a pull request is not used by the release job: the release build starts from an empty cache.

## 8. If a dependency is found compromised
1. Freeze merges. Identify the affected versions from the lockfile history and the SBOMs of recent releases (that is what the per-release SBOM is for).
2. Pin or override to a safe version in the lockfile; rebuild; promote through staging to production under the normal signing path.
3. Treat any secret that was readable by a build or runtime that included the bad version as exposed; rotate it in OpenBao; review the audit device for use during the window.
4. Record an incident entry and the lesson in the dependency register.

## 9. Open items
- Q-016: the pnpm line (12.29.0, decided in ADR-0045; every setting in section 2 exists in it).
- Whether Verdaccio serves registry signing keys; otherwise signature verification runs against the upstream registry in a nightly offshore job with synthetic data only.
- Whether cosign accepts an OpenBao transit key directly (S-008).
- The legacy storefront dependencies marked "review" in the register (the licence of `gsap`; the offshore image service behind `next-cloudinary` was removed by ADR-0044) need a founder decision at T0-017 before the storefront joins the strict checks.
