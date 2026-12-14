# Search — specification

## Purpose
Catalogue search, filters, facets, sorting and suggestions behind the `SearchIndex` seam, implemented on PostgreSQL full-text and trigram search first, with OpenSearch only when measured triggers are hit (Stage C).

## Source of knowledge and reference study
Medusa and Saleor search/filter behaviour as a comparison point for facets only; OpenSearch is permitted as a dependency but deferred.

## Ethiopia notes
English-only interface; queries may contain Ethiopic script and transliterated names, so the index normalises Unicode and supports trigram matching. Latency budget SEARCH_P95_BUDGET_MS on mobile networks. The query log holds no user ids.

## Data, events, permissions
Tables: search.search_documents, synonyms, query_log.
Publishes: index.updated. Consumes: catalogue.changed, price.changed, stock.changed, media.ready, look.published, look.unpublished.
Permissions: search.synonyms.edit, search.reindex. Configuration: SEARCH_P95_BUDGET_MS, SEARCH_ZERO_RESULT_ALERT_PCT. Errors: VALIDATION_FAILED.
Business rules: BR-PRC-002 (../../product/BUSINESS_RULES.md).

## Requirements
Requirement IDs are `SRC-NNN`. Stage tag shows when to implement. Acceptance criteria are Given/When/Then and become tests first. First drafts: refine at the start of the stage that implements them.

| ID | Stage | Requirement | Acceptance |
|---|---|---|---|
| SRC-001 | [A] | `SearchIndex` interface: upsert, delete, search(query, filters, sort, cursor), suggest, facets; the PostgreSQL implementation and a test double both pass the same conformance suite. | Given the SearchIndex conformance suite, when run against both PostgreSQL and the test double, then both implementations pass. |
| SRC-002 | [A] | Documents are built from the catalogue read model: title, brand, category path, colour, sizes in stock, price, compare-at flag, audience, attributes, image, availability, sort scores. | Given a colour with sizes S and M in stock, when the search document is built, then the document lists S and M. |
| SRC-003 | [A] | Index updates are driven by events and are idempotent by (entity id, version); a nightly full rebuild compares and repairs drift. | Given a search index missing a catalogue event, when the nightly rebuild job runs, then the job repairs the document. |
| SRC-004 | [A] | Query processing: normalisation, tokenisation, prefix matching, typo tolerance by trigram similarity, synonyms from the synonyms table; filters for category, brand, size, colour, price range, availability. | Given indexed sneaker products, when a user searches 'sneekers', then results for 'sneakers' appear. |
| SRC-005 | [A] | Facet counts reflect the current filter selection and in-stock availability; a size facet counts only colours with that size in stock. | Given active search results, when filtered by size M, then facet counts show only colours with M in stock. |
| SRC-006 | [A] | Sorting: relevance, newest, price low to high and high to low, with stable cursor pagination (no offset) and deterministic tie-breaks. | Given two items with equal price, when paged with cursor pagination, then order is stable across pages. |
| SRC-007 | [A] | Suggestions: prefix suggestions for products, brands and categories within SEARCH_P95_BUDGET_MS. | Given indexed catalogue brands, when prefix 'ad' is requested, then matching brand prefixes are suggested from the catalogue within SEARCH_P95_BUDGET_MS. |
| SRC-008 | [A] | Zero-result queries are logged (normalised text, count, time) and surfaced to staff; a spike above SEARCH_ZERO_RESULT_ALERT_PCT raises an alert. | Given an hour of search traffic, when zero-result queries reach 30% above SEARCH_ZERO_RESULT_ALERT_PCT, then an alert fires. |
| SRC-009 | [A] | Relevance is judged on a fixed query set with expected top results; the judged set runs in CI and its score must not regress. | Given the fixed judged query set, when a ranking change drops the judged score, then CI fails. |
| SRC-010 | [C] | OpenSearch implementation behind the same seam when triggers (catalogue size, latency, feature need) are met; dual-run comparison before cutover. | Given the shared conformance suite and the judged query set, then the OpenSearch implementation passes both and a dual-run comparison shows no judged regression before cutover. |
| SRC-011 | [C] | Personalised ranking and visual similarity. | Given a customer without PERSONALISATION consent, then ranking is non-personalised; given visual-similarity results are shown, then each result is an ACTIVE, available product. |

## State machines
See ../../architecture/STATE_MACHINES.md for this module's machines. Transitions not listed are illegal.

## Out of scope for the current stage
Everything tagged with a later stage. Keep the interfaces compatible; do not build it.
