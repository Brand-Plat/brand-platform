---
name: storefront-ui
description: Use when building or changing a storefront, back-office or warehouse screen, a React component, a form, a page layout, an empty, loading or error state, a price, date or time on screen, or keyboard, focus, labels and screen-reader behaviour; when wiring a screen to the API; or when fixing an accessibility check failure.
---

# Storefront UI

Our customers are fashion-conscious adults in Addis Ababa who read English, many on mid-range phones and uneven networks. A screen is done when it works for them: every state designed, every control reachable without a mouse, prices and times in their format, and nothing that breaks on an Ethiopic name. Source: adapted from Addy Osmani's agent-skills (MIT), skills frontend-ui-engineering and accessibility-engineering, bound to our docs. Speed belongs to `web-performance`.

## Accessible by construction

Semantic elements first: a `<button>` for actions, `<a href>` for navigation, `<label>` for every input, headings in order, lists as lists. Every control has an accessible name, every interaction works from the keyboard with visible focus, and a dialog traps and returns focus. ARIA only where no element fits; a wrong ARIA role is worse than none. The axe check (G-036) fails on any critical or serious violation (R-UI-001). An automated pass is a smoke test, not the whole check (R-UI-005).

## Every state, not only the happy one

A screen that shows server data has four states designed and tested: **loading** (space reserved, no layout jump), **empty** (says what to do next), **error** and **partial** (some items failed or are out of stock). (R-UI-002)
- Show errors by their problem `code` from the error catalogue, never by matching message text; the copy for each code lives in one place.
- A failed submit keeps what the user typed and says what to fix, next to the field.
- Stock and price can change between page load and checkout: the bag and checkout show the server's current answer, never a stale client value.

## Ethiopia-specific display

| What | How |
|---|---|
| Money | MONEY_AND_ROUNDING.md format: `ETB 2,355` when santim is zero, `ETB 2,355.50` otherwise; from one shared function, never formatted inside a component; amounts arrive as integer santim |
| Time | East Africa Time from `Africa/Addis_Ababa`, Gregorian dates on customer screens (CALENDAR_CLOCK_ET.md) |
| Language | English interface; every free-text input accepts Ethiopic script and round-trips it unchanged |
| Phone | `+251` numbers as ADDRESSING_ET.md defines; accept 09 and 07 forms |
| Long text | layouts survive long product, brand and Ethiopic names without clipping a price or a button |

(R-UI-003)

## One way to get data and build screens

Screens read and write only through the typed client generated from `packages/contracts`; a hand-written `fetch` with its own response shape drifts from the contract silently. Build from the storefront's existing components and tokens (recorded by the T0-001 baseline audit); a new colour, spacing value or component that duplicates one we have is not added. (R-UI-004) Use realistic synthetic content in development, not filler text, so length and wrapping problems show early.

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | The imported storefront (T0-017) is audited (T0-001) and its screens are wired to the API with their missing states filled (T0-049). Axe on every page (G-036), states, Ethiopia display and the generated client (R-UI-001 to R-UI-004). |
| [A] | Back office (BACKOFFICE_SCREENS.md) and warehouse app (WAREHOUSE_SCREENS.md) join: staff screens show only actions the user's permissions allow, and the warehouse app shows its offline queue state. Manual keyboard and screen-reader check of core journeys before the A exit (R-UI-005). |
| [B] | Mobile shares contracts and display rules with the web; gift-card and store-credit balances use the same money format. |
| [C] | Personalised and search-driven screens keep every state; recommendations never block the page. |
| [D] | Screens degrade per service: one failing service shows its partial state, not a blank page. |
| [E] | The offshore public tier serves the same screens; no state depends on the main site being reachable. |

## Project binding

- Display rules: [MONEY_AND_ROUNDING.md](../../../docs/ethiopia/MONEY_AND_ROUNDING.md), [CALENDAR_CLOCK_ET.md](../../../docs/ethiopia/CALENDAR_CLOCK_ET.md), [ADDRESSING_ET.md](../../../docs/ethiopia/ADDRESSING_ET.md), [content SPEC.md](../../../docs/modules/content/SPEC.md).
- Screens: [docs/ux](../../../docs/ux/README.md). Errors: [error-catalogue.yaml](../../../docs/api/error-catalogue.yaml). Stack: [TECH_STACK.md](../../../docs/architecture/TECH_STACK.md), ADR-0044 (images).
- Speed: `web-performance`. Driving the screens: `app-verification`. Imported code: `legacy-code`.
