---
name: schema-evolution
description: Use when adding, changing or removing a field, enum value or type in a Zod contract, an API response or request, an event payload, a job payload, stored JSON or a table column; when writing a parser for data another version of the code wrote; or when a change must survive a deploy, queued jobs, old mobile app versions or a rollback.
---

# Schema evolution

Old and new code always run side by side. During a deploy, in jobs queued before the deploy, in events replayed from the outbox, after a rollback, and in mobile apps people stop updating. Every shape we write must be readable by the code before it and the code after it. Source: Kleppmann chapter 4.

## Two directions of compatibility

- **Backward:** new code reads what old code wrote: rows, events, queued jobs, stored JSON.
- **Forward:** old code reads what new code writes. The previous release is still running mid-deploy, an old app gets a new response, and a rollback meets data the new version wrote.

Both are required for everything that crosses a process or survives a deploy. (R-DATA-011)

## Safe and unsafe changes

| Safe | Unsafe: do it another way |
|---|---|
| Add an optional field, with a default readers can assume | Make a field required. Instead: add it optional, backfill, then require it in a later release. |
| Add an enum value, if every reader tolerates unknown values | Remove or rename a field or enum value. Instead: add the new one, move readers and writers, contract later. |
| Add a new event type or a new endpoint | Change a field's type, unit or meaning. Instead: add a new field with a new name. |
| Bump `schemaVersion` and keep reading the old one | Reuse a retired field name or error code for something else. Never do this. |

## In code

- **Readers are tolerant.** In Zod 4, `z.object` drops unknown keys and `z.strictObject` rejects them. A consumer of events, webhooks or responses must not use `z.strictObject`. Requests to our own API are the exception: contracts/README.md says unknown fields are rejected on requests, so request schemas are strict, and adding a request field means the server ships first, the clients after.
- **Unknown enum values are expected.** A client parsing a server enum maps an unknown value to a safe fallback (show "processing", hide an unknown badge) instead of failing the whole response. (R-DATA-011)
- **Do not drop what you do not know.** Code that reads a stored JSON record or job payload and writes it back must keep fields it does not recognise, for example with `z.looseObject`. Otherwise a mid-deploy old worker erases what new code added. (R-DATA-012)
- **Queued work outlives the deploy.** A job or outbox row written by the previous release will be handled by the next one. Handlers accept every payload version still in the queue or the outbox. (R-DATA-012)
- **Schema and code move in the expand/contract order.** Expand first, ship code that tolerates both shapes, backfill, ship code that uses only the new shape, and contract no sooner than 7 days later. Never ship code and a destructive migration together.

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | Event payloads are additive-only with `schemaVersion`; contracts follow API_GUIDELINES.md; migrations follow expand/contract with Squawk. Jobs and outbox rows survive deploys, so handlers read old payloads. The deploy-and-rollback drill must pass with the previous release's data. |
| [A] | Two app instances deploy one after the other, so both versions serve traffic at once: every response and write must work for both. The storefront and back office are clients that may lag the API by a page load: tolerate unknown fields and enum values. |
| [B] | Android and iOS apps stay installed for months. A field or value an app reads or sends is retired only after the version gate blocks every app that uses it (R-DATA-013). Platform headers say which version is calling. The second payment provider's webhooks get their own parsers, which tolerate unknown fields. |
| [C] | Change data capture and the columnar store read table shapes directly. A column change is a contract change for them too: add before remove, and keep the CDC consumers in the compatibility check. |
| [D] | An extracted service's API is a public contract between deployables, with the same rules, and both sides deploy independently. |
| [E] | Archived data is read years later: store it with its `schemaVersion` and keep a reader for every version archived. |

## Project binding

- API evolution rules and tolerant clients: [API_GUIDELINES.md](../../../docs/api/API_GUIDELINES.md). Contract conventions: [contracts/README.md](../../../docs/api/contracts/README.md). Contracts are Zod 4 in `packages/contracts` (ADR-0055).
- Event envelope, `schemaVersion` and additive-only payloads: [EVENTS.md](../../../docs/architecture/EVENTS.md) and [EVENT_SCHEMAS.md](../../../docs/architecture/EVENT_SCHEMAS.md).
- Expand/contract, the 7-day contract gate and deploy order: [MIGRATIONS.md](../../../docs/architecture/MIGRATIONS.md).
- Mobile versioning and the version gate: ADR-0034 and the `config` module.
- Shipped error codes, event names and API fields never change meaning (AGENTS.md). A breaking change needs an ADR.
