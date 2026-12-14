# ADR-0037: Software supply chain: pinning, release-age gate, Renovate, OSV-Scanner, Syft and cosign with an OpenBao key

Status: Proposed (depends on ADR-0031; confirmed by T0-019)
Stage: 0
Date: 2026-12-04
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: T0-019

## Context
TECH_STACK.md requires a lockfile, frozen installs, scans, an SBOM per release and scheduled one-at-a-time upgrades, but names no tool for updates, SBOM or signing. ADR-0031 (Proposed) puts builds on an onshore runner that pushes signed images, which needs a signing tool whose key stays in OpenBao and that sends nothing to a public service. Agents add dependencies, which creates a risk of invented or look-alike package names. Evidence: documentation read on 2026-12-04, not executed; T0-019 runs each setting on a bad fixture.

## Decision
1. **Package manager settings** (details in docs/security/SUPPLY_CHAIN.md section 2): frozen installs, exact versions, `minimumReleaseAge` of three days, `trustPolicy: no-downgrade`, `blockExoticSubdeps`, `strictDepBuilds` with an explicit build-script allow-list.
2. **Dependency register:** every runtime dependency under `apps/` and `packages/` has a row in `docs/architecture/DEPENDENCY_REGISTER.md`; `tools/check-hygiene.mjs` compares the register with the manifests and with the imports in source.
3. **Updates:** self-hosted Renovate, weekly, one runtime dependency per pull request, no automerge, `minimumReleaseAge` equal to pnpm's, actions pinned by digest. Dependabot is not used. Renovate is AGPL-3.0-only (verified); it is a build tool and is not linked into the product, so the runtime licence rule does not apply.
4. **Scanning:** OSV-Scanner with a pre-downloaded database (works without outbound calls from the runner), `pnpm audit` as a second source, a licence check against an allow-list built on `pnpm licenses list --json`, gitleaks for secrets. TruffleHog is not used (AGPL and live verification calls).
5. **SBOM and signing:** Syft produces a CycloneDX SBOM per image; cosign signs the image digest and attaches the SBOM as an attestation, using an `openbao://` key and `--tlog-upload=false`, so no signature or image name reaches a public transparency log. The deploy agent verifies both before starting an image.
6. **Provenance:** the release record lists commit, lockfile hash, runner and digest. A SLSA level is not claimed. We publish nothing to npm, so npm provenance for our own packages does not apply; for packages we consume, the trust policy and `pnpm audit signatures` are the checks.

## Consequences
- A new package is a deliberate act with a recorded reason; an invented name fails before it reaches `main`.
- A three-day delay on new versions means a very fresh security fix needs a manual bypass; SUPPLY_CHAIN.md section 4 says security updates are reviewed by hand.
- Verification relies on our own key, not a public log. If the OpenBao transit key cannot satisfy cosign (S-008), the fallback is a cosign key pair whose private half is stored in OpenBao KV, with a recorded custody drill.
- The pnpm line may need to move to 11 for `pnpm audit signatures` (Q-016).

## Revisit trigger
ADR-0031 is rejected or changes the runner or registry: redo points 5 and 6. A supply-chain incident: tighten the age gate and review point 3. Renovate's licence or hosting model changes: compare with Dependabot.
