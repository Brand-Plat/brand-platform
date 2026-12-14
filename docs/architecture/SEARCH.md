# Search and discovery

## Interface (seam) [A]
```ts
interface SearchIndex {
  upsert(doc: SearchDocument): Promise<void>;
  remove(variantId: string): Promise<void>;
  search(q: SearchQuery): Promise<SearchResult>;       // text, filters, sort, cursor, size_filter, limit
  suggest(prefix: string, limit: number): Promise<string[]>;
  facets(q: SearchQuery): Promise<Facets>;
  rebuild(): Promise<void>;                            // from catalogue + stock; idempotent
}
```
Implementations: `PostgresSearchIndex` [A]; `OpenSearchIndex` [C, only when triggers hit].

## Document (one per colour)
`variantId, productId, slug, title, brand, categoryPath[], genderAudience, shopColour, seasonCode, priceMinor, compareAtMinor, discountPct, offers[{offerId, label, available}], anyAvailable, originClass, tags[], lookIds[], activatedAt, popularityScore, returnRateBucket, textTsv`.
Public data only; no personal data; no user ids.

## Postgres implementation [A]
- Table `search.search_documents` with `tsvector` over title, brand, category, colour, tags using a simple English configuration, `pg_trgm` GIN index for fuzzy matching and prefix suggestions, our own normalisation function (lowercase, strip punctuation, transliterate common Ethiopic-script input to Latin tokens via a maintained mapping table when present), and a `search.synonyms` table (for example `trousers`/`pants`, `sneakers`/`trainers`).
- Ranking v1: text score + boosts: availability (in stock in the filtered size), recency, popularity, discount; **down-rank** colours in the high-return bucket and those with low size availability (signals large fashion retailers describe publicly).
- Filters: category, brand, colour, size (availability-aware), price band, discount, gender audience, origin class, creator look. Facets are computed with grouped queries on the filtered set; facet queries have a timeout and a cache.
- Sorting: relevance, newest, price ascending and descending, discount.
- Zero results: relax filters in a fixed order, spell-correct with trigram nearest terms, fall back to category.
- Performance budget: p95 under 300 ms at the API in-country; if exceeded for a week, evaluate triggers.
- Index updates: events `catalogue.changed`, `price.changed`, `stock.changed` enqueue upserts; a nightly reconciliation compares row counts and checksums and repairs drift; `rebuild()` can run online into a shadow table then swap.
- Query logging: normalised query text, result count, no user id; used for synonyms and zero-result review.

## Triggers to move to OpenSearch [C]
More than about 10,000 colours; p95 search above 300 ms for a week; facet queries dominating database load; need for better typo tolerance, language analysis or vector search. Migration: dual-write, shadow compare on the judged set, flip by config.

## Relevance evaluation [A]
A judged query set (start with 100 queries from real orders and staff, three relevance grades) stored in `tests/search-judged/`; metrics: NDCG@10 and zero-result rate; a regression check runs in CI on synthetic data and manually before releases.

## Discovery surfaces [A]
Category and brand pages, search, "new in", sale, creator looks and closet pages, "recently viewed" (client-side), related items by attribute similarity. Personalisation, follow feeds and recommendations are [C].

## Tests
Query normalisation vectors; synonyms; size-aware availability filtering; ranking down-rank rules; zero-result relaxation order; index drift repair; rebuild without downtime; facet counts match filtered results; interface contract tests run against both implementations when the second exists.
