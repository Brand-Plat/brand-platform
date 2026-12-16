---
name: evolutionary-change
description: Use when adding a feature flag or release toggle, choosing or integrating a framework, SaaS product or library, sharing code between modules, deciding how far ahead a design should reach, or judging how two modules depend on each other (shared magic values, call order, timing); also when planning how the system grows from one stage to the next.
---

# Evolutionary change

The plan runs from a Stage 0 skeleton to a multi-site Stage E. An architecture that survives that journey isn't designed for Stage E today. It is built so each next step is cheap: coupling stays local, vendors stay behind seams, flags come and go, and decisions wait for the moment they are needed. Source: Ford, Parsons, Kua and Sadalage, Building Evolutionary Architectures (2nd edition), chapters 3 and 5 to 8.

## Keep strong coupling local

Connascence describes what two pieces of code must agree on. (R-EVO-006)

| Weaker (fine across modules) | Stronger (keep inside one module) |
|---|---|
| Name: call `inventory.reserve` | Meaning: both sides know `-1` means "unlimited" |
| Type: both use the `Money` contract type | Position: argument order that a swap breaks silently |
| | Algorithm: both compute the same hash or rounding |
| | Execution order: "call A before B or it breaks" |
| | Timing: "the event arrives within 2 s" |
| | Shared values: two modules hard-code the same threshold |

Across modules, share only names and types through facades, contracts and events. A shared algorithm such as VAT or rounding lives once, in an owned package (`packages/domain-et`). A shared value lives once in config. An ordering rule becomes a saga state, not an assumption.

## Flags come and go

(R-EVO-007)
- **Stage flags** (`stored_value.enabled`, `creators.commissions`) and **kill switches** (`campaign.protect_checkout`, `mobile.enabled`) are declared in CONFIG_CATALOGUE.md and live on.
- **Release flags** that land code dark (`production-readiness`) are kind `RELEASE` in CONFIG_CATALOGUE.md and name an owner and a removal task when created (CFG-010). A daily report names any that stay fully on past `RELEASE_FLAG_REMOVAL_DAYS` (CFG-011, Stage A). They are deleted once the rollout is complete: the flag, its checks and its dead branch.
- Each flag state is tested (`security-tests`). A flag that nobody can remove is a branch in the code forever.

## Vendors stay behind seams

(R-EVO-008)
- **Vendor king:** when a product's model becomes our domain model, we can never leave it. Payments, SMS, fiscal, delivery, maps, search and object storage sit behind our seams (`PaymentProvider`, `SearchIndex`, …), and their models are translated in adapters (`context-integration`).
- **Last 10% trap:** a framework or product that does 90% of a core capability easily can make the last 10% impossible. Creator looks, trust features and stock are core (`business-logic-patterns`). Don't adopt a generic product for them because it demos well.
- New runtime dependencies go through the dependency register and TECH_STACK.md's policy.

## Decide at the last responsible moment

(R-EVO-009)
- Decide what the current stage needs. Keep the interfaces that later stages need compatible: the documented seams, and the routes and tables specified for later stages. Build nothing for a later stage (STAGES.md).
- Record a "Revisit trigger" in each ADR: the measurement or event that reopens it, such as measured queue throughput for ADR-0038. HOSTING_AND_DEPLOYMENT.md uses the same idea for HA: Patroni arrives at about 300 orders a day, not before.
- One-way doors (ARCHITECTURE.md) get extra care now. Two-way doors can be cheap and quick.

## Reuse versus coupling

Reusing code couples the modules that share it. Share code across modules only through what `packages/` owns. Prefer a small duplication over coupling two modules that change for different reasons. That's the opposite of "never repeat yourself", and it is right at module boundaries (`domain-primitives` on DRY). (R-EVO-010)

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | Seams for every generic capability, shared kernel limited to owned packages, stage flags with the CFG-001 refusal, ADRs with revisit triggers, and no Stage A+ code. |
| [A] | Release flags for dark launches, each with an owner and a removal task. Campaign kill switch. The first live vendors behind their seams. Revisit triggers checked at the A gate. |
| [B] | The second payment provider proves the payment seam: no domain change, only an adapter. The mobile apps make published contracts long-lived, and new behaviour arrives through additive fields and flags. |
| [C] | Moving search to OpenSearch proves the `SearchIndex` seam and its flag (`search.engine_opensearch`). Remove the old path once the flag is fully on. |
| [D] | Extract services only where a revisit trigger fired with a measurement (SCALING.md). Strong coupling must already be local to the module being extracted. |
| [E] | Second site and public tier: new deployment shapes, the same contexts and seams. |

## Project binding

- Stage rules, and building only up to the current stage: [STAGES.md](../../../docs/STAGES.md). Seams and one-way doors: [ARCHITECTURE.md](../../../docs/architecture/ARCHITECTURE.md). ADRs and their revisit triggers: `docs/adr/`.
- Flags and kill switches: [CONFIG_CATALOGUE.md](../../../docs/product/CONFIG_CATALOGUE.md) and the `config` module spec. Dependency policy: [TECH_STACK.md](../../../docs/architecture/TECH_STACK.md) and [DEPENDENCY_REGISTER.md](../../../docs/architecture/DEPENDENCY_REGISTER.md).
- Checking these properties automatically: `fitness-functions`. Module shape: `module-design`. Contract and schema change: `schema-evolution`.
