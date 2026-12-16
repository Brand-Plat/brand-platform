---
name: module-design
description: Use when adding or changing a module's index.ts facade, a package's exports, a port or adapter interface, or a function signature other code calls; when deciding where a piece of logic or knowledge should live; or when splitting, merging or layering modules, functions or files.
---

# Module design

The best module gives a lot of behaviour for a small interface, so callers know little and can change little by accident. Complexity a module absorbs is paid once; complexity it pushes out is paid by every caller. Source: Ousterhout chapters 4 to 9.

"Deep" here means *much functionality behind a small interface*. It is not Khorikov's "deep" (complex logic) in `testable-design`; the two agree: a deep module keeps its domain core inside and shows a small facade.

## Shape the interface

1. **Start from the callers.** Write the calls the current task needs, then the smallest facade that serves them. Every export is something the module can never quietly change. (R-DESIGN-001)
2. **Hide decisions.** Storage layout, provider, wire format, retry policy and algorithm stay inside. If a caller has to know one to use the module, the abstraction leaks. (R-DESIGN-001, R-DESIGN-002)
3. **Make the common call short.** Default what the module can decide; do not make every caller pass a flag, a setting or a "call `init` first" that only a few need. Expose a knob only when callers really need different values. (R-DESIGN-003)
4. **Somewhat general-purpose, never speculative.** Name operations for the module's concept (`reserve(stock, lines)`), not for one screen (`reserveForCheckoutButton`). Fewer, more general operations beat many special ones, as long as each stays simple. But add nothing (parameter, option, hook, branch) that no current task needs. (R-DESIGN-005)
5. **Pull complexity down, with judgement.** Absorb a case inside the module when it belongs to the module's job, simplifies many callers and keeps the interface small. Pulling in knowledge about one caller's screen is leakage, not depth.

Ask: what is the simplest interface that covers every current need? Is it easy to use for this task, or does the caller need loops and glue around it? If the caller needs glue, the interface is at the wrong level.

## Decide what goes where

| Situation | Do |
|---|---|
| Two pieces share knowledge (a format, a rule, an invariant) | Keep them together, or put the knowledge behind one function both call. (R-DESIGN-002, R-DESIGN-006) |
| Modules split by step order: read, then parse, then write, sharing one format | Regroup by knowledge. One module owns the format end to end. (R-DESIGN-002) |
| A general mechanism has one caller's special case inside it | Move the special case up to that caller. (R-DESIGN-006) |
| Two functions cannot be understood without reading each other | They are one design: join them, or redraw the line so each stands alone. (R-DESIGN-006) |
| A function only forwards to another with nearly the same signature | Remove it, or give the layer its own abstraction. (R-DESIGN-004) |
| A parameter passes through layers that ignore it | Put it in a context object the layers already carry, or reach it where it is used. (R-DESIGN-004) |
| Many tiny classes or files each doing almost nothing | Merge them. Shallow pieces add interfaces without hiding anything. |
| A long function that reads top to bottom as one job | Leave it. Length alone is not a reason to split; split only if a piece stands alone with a simple interface. |

## When the change does not fit the design

When the current structure cannot take the change cleanly, do not bolt on a flag or special case. Inside the plan's files, reshape the code as if it had been designed with this change in mind. If that needs files outside the plan, stop and say so, and propose a task. (R-DESIGN-015)

## Red flags

Shallow module · Information leakage · Temporal decomposition · Overexposure · Pass-through method · Special-general mixture · Conjoined methods · Repetition of non-trivial code.

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | Every module's facade, and every Stage 0 seam: `EventBus`/`JobQueue`, `ObjectStore`, `PaymentProvider`, `FiscalAdapter`, `DeliveryAdapter`, `Clock`/`Calendar`, `KeyManager`, `FeatureFlags`/`RemoteConfig`. |
| [A] | New seams: `SearchIndex`, `NotificationProvider`, `MapSource`, `PlaceSearch`, `AnalyticsSink`. Live adapters slot behind existing seams without changing a facade; if one must change, the seam leaked a vendor detail. |
| [B] | A second payment provider and `IdentityVerification` are second implementations of existing interfaces. Needing a facade change to add them is a red flag. |
| [C] | `OpenSearchIndex` is a second `SearchIndex`. The Stage C modules (reviews, social, fit, recommendations) start from the ownership in ADR-0029. |
| [D] | Extraction only where measured: a module's facade and events become its service API, so a deep facade makes extraction cheap. |
| [E] | Multi-site and the optional public tier stay behind configuration and seams, never as branches through module code. |

## Project binding

- Modules talk only through their `index.ts` facade or events; no cross-module table access. Facade design is where R-DESIGN-001 applies first: [ARCHITECTURE.md](../../../docs/architecture/ARCHITECTURE.md) "Principles" and "Modules".
- Seams (`PaymentProvider`, `FiscalAdapter`, `DeliveryAdapter`, `Clock`, `EventBus`) are deep interfaces by design: the module sees capabilities, never a vendor's API. Keep vendor fields inside the adapter. Same document, "Seams".
- A module's facade is specified in its `docs/modules/<module>/AGENTS.md` and SPEC.md ([MODULE_SPEC_TEMPLATE.md](../../../docs/modules/MODULE_SPEC_TEMPLATE.md)). If the code needs an export the spec does not list, add an open question; do not invent it.
- Money, VAT, time and ids have one home each: [DATA_CONVENTIONS.md](../../../docs/architecture/DATA_CONVENTIONS.md). VAT is computed only in `packages/domain-et`; that is R-DESIGN-002 applied.
- Building for a later stage is not "general-purpose" (AGENTS.md "Stage"). Read later stages only to keep the interface compatible.
- When you design a new interface, also load `design-it-twice`; when the module is hard to test, `testable-design`.
