---
name: interface-comments
description: Use when writing or changing a TSDoc or code comment, documenting an exported function, type or facade, deciding whether code needs a comment, or reviewing comments in a diff; also when a function is hard to describe in a sentence or two.
---

# Interface comments

Code shows how; only comments can say what an abstraction promises and why it is built this way. Without those, every caller has to read the implementation, which defeats the module. Source: Ousterhout chapters 12, 13, 15 and 16.

## Write the interface comment first

Before the body, write the TSDoc on each new export of a facade or shared package. (R-DESIGN-011) If it is hard to write briefly, the design is wrong: fix the interface, not the comment. Writing it first is design work, not paperwork.

An interface comment states what a caller needs and nothing else:

- what the function does, in one or two sentences of domain words;
- each input's meaning, unit and allowed range: santim not birr, inclusive or exclusive, UTC or Addis Ababa local date, what `undefined` means;
- the result, including the empty case;
- side effects: rows written, events published, provider calls made, idempotency;
- the errors and pending states it can return, by catalogue code;
- any precondition the caller must meet.

It says nothing about how: no table names, loops, caching or helper names. A caller who needs those to use the function is facing a leaky interface (`module-design`).

```ts
/**
 * Reserves stock for every line of a checkout, all or nothing.
 * Quantities are units; a repeated call with the same idempotency key returns the first result.
 * Publishes `stock.changed` once per variant whose available quantity moved.
 * Fails with STOCK_INSUFFICIENT naming the short lines; reserves nothing in that case.
 */
```

The example shows the shape only; the module's SPEC.md decides the real behaviour.

## Comments inside the code

A comment inside the code links a URL or cites the document that decides it: a task, requirement, rule, gate, decision or ADR id, or a `docs/` path. G-005 fails any other comment a change adds. (R-DESIGN-017)

- About to explain why a workaround is fine? Fix the cause instead.
- About to tell the next agent never to do something? Make it a check: a lint rule, a type or a test (`mistake-proofing`).
- A bug in a dependency that you work around links its upstream issue.

A sourced comment still has to say something the code cannot (R-DESIGN-012): why this approach, a unit or invariant a reader would get wrong, the reason for an order of steps. Delete a comment that repeats the code, commented-out code and history ("changed for T0-012"), which belongs in the commit. For example: "on login the anonymous cart merges into the customer's cart, summing quantities up to the maximum (CHK-001)".

## Keep them true

- Change the comment in the same commit as the behaviour. A reviewer reads the comment diff with the code diff.
- A decision that spans modules is written once, in the document that owns it, and linked from the code. Never copy it into each module. (R-DESIGN-012)
- An event handler's comment says which event triggers it and when; the call site cannot show that.

## Red flags

Comment repeats code · A comment that cites nothing · A comment justifying a shortcut · Implementation detail in an interface comment · Hard to describe · An export with no interface comment.

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | Interface comments on every facade and seam export; every other comment cites its source (R-DESIGN-017). |
| [A] | An adapter documents its vendor's quirks inside the adapter, never on the seam interface. |
| [D] | When a module is extracted, its interface comments become the service's API documentation; keep them complete before then. |

## Project binding

- A module's purpose, facade and rules are owned by `docs/modules/<module>/SPEC.md` and AGENTS.md ([MODULE_SPEC_TEMPLATE.md](../../../docs/modules/MODULE_SPEC_TEMPLATE.md)). An interface comment summarises and cites the requirement IDs (`CAT-001`); it never adds a rule the spec lacks. When they disagree, [authority.md](../../../docs/process/authority.md) decides, and you fix the spec first.
- Field and type suffixes (`*Minor`, `*At`, `*On`, `*LocalDate`) already carry units, so do not repeat them in prose: [NAMING_CONVENTIONS.md](../../../docs/architecture/NAMING_CONVENTIONS.md).
- Error codes in comments are the catalogue's: [ERROR_CODES.md](../../../docs/api/ERROR_CODES.md).
- Comments, like logs and fixtures, never contain personal data or real customer examples (AGENTS.md).
