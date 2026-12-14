# Local content (Article 41(4))

The proclamation requires operators to ensure local products and services make up at least 50% of their offer. It does not define "local" or the measure; applicability to a first-party seller is unconfirmed; no enforcement action or penalty tied to this duty was found. Platform strategy: measure everything, decide later.

## Data
`catalogue.product_colours.origin_class` ∈ `ETHIOPIA_MADE`, `ETHIOPIA_FINISHED`, `IMPORTED`, `UNKNOWN`; `originCountry`; evidence references (producer licence, label photo, purchase invoice) kept as media assets; supplier origin declarations on purchase lines. A product cannot become ACTIVE with `UNKNOWN` origin [A].

## Reports [A]
Daily and on demand: share of live colours, of live sizes, of units sold, and of net sales value by origin class; trend; list of UNKNOWN; evidence completeness. All three measures are reported so any reading can be answered.

## Guard
Setting `LOCAL_CONTENT_TARGET_PCT` (default unset). If set, activation of imported colours warns or blocks when the share would fall below target (`LOCAL_CONTENT_GUARD_MODE`: OFF, WARN, BLOCK).

## Scenarios (decided by written interpretation, X-007)
| Reading | Platform support |
|---|---|
| Strict: made in Ethiopia, by listings | Reports and guard; locally made lines added later |
| Loose: local seller counts as local | Reports only |
| Not applicable | Reports kept for transparency |

## Tests
Origin required for activation; report totals equal catalogue and order data; guard modes; evidence completeness report.
