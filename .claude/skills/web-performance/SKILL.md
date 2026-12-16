---
name: web-performance
description: Use when a change touches the storefront's home, product or bag page, hydration, a client component, data fetching for a page, images or fonts, or the performance budgets (pnpm check:budgets); when a page or endpoint feels slow; or when reporting a speedup, regression, budget result, benchmark or k6 load-test number.
---

# Web performance

Many of our customers shop on mid-range phones over uneven mobile networks. On those phones the cost is JavaScript: a tap made while the page is still hydrating waits for it, and that wait loses the sale. So the storefront sends as little client work as the interaction needs, and every performance number we act on is measured carefully enough to trust. Source: adapted from Addy Osmani's agent-skills (MIT), skill performance-optimization, and Lauren Tan's pstack (cursor/plugins, MIT), skills benchmark-checklist and principle-explain-the-number.

## The budgets

TESTING_GUIDE.md "Storefront performance" owns the requirements, and `pnpm check:budgets` (G-040) checks them on every pull request for the home, product and bag pages (R-PERF-001):
1. **Interaction.** A tap on a real control right after load is handled within 200 ms under 4× CPU throttling.
2. **Hydration.** Each page has a hydration-time budget, recorded when the check is first built and only ever tightened. Hydration adds no layout shift, and every navigation link is in the server HTML.
3. **Images.** The run loads real optimised images; an oversized image fails the transfer or LCP budget.

A change that fails a budget is fixed in the code. Raising a budget is never part of the change it would let through (R-EVO-004).

## Send less work to the phone

- **Render on the server by default.** With the App Router, components are Server Components unless marked `'use client'`. Add a client component only for an interaction, and make it the smallest piece that needs the interaction (the add-to-bag button, not the product page). (R-PERF-002)
- **No waterfalls.** Fetch a page's data in parallel on the server, not in a chain of client effects. (R-PERF-002)
- **Images through `next/image`** from our own origin (ADR-0044), with `width` and `height`, or `fill` with a `sizes` value that matches the layout; the main image loads first, the rest lazily. Reserve space for everything that loads late, so nothing shifts. (R-PERF-002)
- **Weigh every dependency** added to the client bundle; a date or utility library for one call is not worth its bytes.
- **Server side**: slow API responses are usually queries. Measure with the trace and `EXPLAIN ANALYZE` first (`query-design`, `instrumentation`).

## Trust a number only after vetting it

Before reporting or acting on a speedup, regression, budget or k6 result (R-PERF-003):
1. **Write the claim first**, in the words you would ship ("the product page hydrates 30% faster at the median on the demo catalogue").
2. **Name the limiter.** What stops it going twice as fast: main-thread JavaScript, network transfer, a query, the load generator itself? Profile in a run you do not report.
3. **Tune both sides like production**: production build, real images, the same data and versions. Comparing a debug build with a release build compares configurations.
4. **Check the arithmetic.** Removing something that takes 10% of the time can make the whole at most about 11% faster. A result past that measured something else.
5. **Count errors and check outputs.** Fast failures look like speedups.
6. **Repeat, alternating.** At least five runs per side, A then B then A, reporting the median and range. A gap smaller than the range is no difference.
7. **Prove the work happened** inside the timed region: the request reached the server, the rows were written, the image actually loaded.

Report the verdict (faster, slower, no measurable difference, inconclusive), the number with its unit, run count, range and limiter. Anything you could not check makes it inconclusive.

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | T0-059 builds the budgets on the imported storefront and records the first baselines, T0-058 measures real images, T0-056 reduces home-page hydration. Every change to the three pages keeps them (R-PERF-001 to R-PERF-003). |
| [A] | The k6 load test at 3× peak (G-038) runs at the A exit; its result is vetted the same way and recorded. Real low-end Android devices and throttled networks join the budget runs (TESTING_GUIDE.md). |
| [B] | Mobile start-up and screen budgets; campaign mode (SCALING.md) is load-tested before each campaign. |
| [C] | Search latency with the judged query set (SRC-009); personalisation never delays the first render. |
| [D] | Each extracted service gets its own latency budget and load test. |
| [E] | The offshore public tier is measured from Ethiopian networks, not from where it is hosted. |

## Project binding

- Requirements: [TESTING_GUIDE.md](../../../docs/testing/TESTING_GUIDE.md) "Storefront performance"; gates G-038 and G-040 in [quality-gates.yaml](../../../docs/testing/quality-gates.yaml). Images: ADR-0044. Capacity: [SCALING.md](../../../docs/architecture/SCALING.md).
- Screens and states: `storefront-ui`. Queries: `query-design`. Load and rollout: `production-readiness`.
