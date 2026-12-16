---
name: naming-and-obviousness
description: Use when choosing a name for a new variable, function, type, file, field, event or flag (not a mechanical rename to a name already given), when a name is hard to choose, when code is confusing or needs explaining, or when deciding whether new code should follow or break an existing pattern in the module.
---

# Naming and obviousness

Write code for the reader, not the writer. If a reader who knows the module cannot understand a function on one reading, the code is wrong, even when it works. Source: Ousterhout chapters 14, 17 and 18.

## Names

A name is a small piece of documentation that appears everywhere the thing is used. (R-DESIGN-013)

1. **Precise.** Say what the thing holds. `count`, `data`, `result`, `info`, `item`, `flag` and `tmp` say almost nothing outside a three-line scope. Ask what this value would be mistaken for, and pick a name that rules that out: `reservedUnitCount`, not `count`; `paidOrderIds`, not `ids`.
2. **Consistent.** One word for one concept across the code base, and never the same word for two concepts. A `Variant` is one colour of a Product and an `Offer` is one purchasable size of it (ADR-0028). So never call a size a variant, and never reuse `variant` for an A/B test arm. Write `Saved items`, not its alias `wishlist`, in new code.
3. **The domain's words.** Use the glossary's terms exactly. A term that is not in the glossary is a sign to check the spec before inventing one.
4. **Length follows scope.** A loop index can be `i`. A module export needs the full name.
5. **Booleans state a fact** (`isDefault`, `hasStock`), never a negation.

**A name that is hard to choose is a design smell.** If no precise name fits, the thing probably does two jobs or has no clear job. Split or rethink it (`module-design`); do not settle for a vague name.

## Obvious code

Code is obvious when a reader's first guess about what it does is right. (R-DESIGN-014)

| Makes code less obvious | Do instead |
|---|---|
| Returning a tuple or generic pair (`[number, boolean]`) | A named result type: `{ reservedUnitCount, isPartial }` |
| One variable holding different things at different times | One variable per meaning |
| An event handler with no hint of when it runs | A comment naming the event and when it fires (`interface-comments`) |
| Declared type differs from the value you assign (a `Record` used as a list) | A type that matches the use |
| Doing an unusual thing where the module has a usual way | Follow the existing pattern |
| Clever compression: chained ternaries, dense one-liners | Plain statements with good names |
| A magic number or string | A named constant, or a config key from the spec |

## Consistency

- Before writing, look at how the module already does this (errors, ids, money, dates, repository calls) and do the same.
- Do not break a convention because you think a new one is better. To change a convention, change its owning document and every use, in one task.
- A convention a tool can check belongs in the tool, not in review comments.

## Red flags

Vague name · Hard to pick name · Same word, two meanings · Nonobvious code · A new pattern where the module already has one.

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | Glossary terms in code, docs and tests. |
| [A] | Storefront and back-office copy use the same glossary terms as the code. |
| [B] | The mobile apps use the same terms; do not introduce app-only names. |
| [C] | Stage C terms (follows, consents, fit, feed) come from the glossary or ADR-0029; add a missing term to the glossary first. |

## Project binding

- Identifier forms, type suffixes (`*At`, `*On`, `*Minor`, `*Id`, `*Count`), boolean style and value formats are fixed by [NAMING_CONVENTIONS.md](../../../docs/architecture/NAMING_CONVENTIONS.md) and ADR-0030, and the tools listed there enforce them. This skill adds precision and consistency on top; it never overrides them.
- Domain terms: [GLOSSARY.md](../../../docs/product/GLOSSARY.md). Product, Variant, Offer and Availability are accepted terms (ADR-0028); use them exactly.
- Error codes, event names and API fields are contracts. Never rename a shipped one; add a new one (AGENTS.md). A rename inside one module's internals is fine.
- Test names follow `unit-test-design`: the scenario and outcome in domain words.
