# Public catalog discovery uses bounded server queries and URL criteria

Ticket 08 extends the published-only public catalog. GET /api/products accepts scalar page, limit, q, categoryId, minPrice, maxPrice and sort. Search is a literal case-insensitive substring, at most 160 characters; regex syntax is escaped. Category IDs are validated ObjectIds. Price bounds are integer VND 0..1,000,000,000 with min <= max. Sort is newest, price-asc or price-desc. Unknown keys, operators, arrays/repeated scalar values and invalid numeric inputs return 400.

The public default is page 1/limit 24, explicit limit 1..100, and offset at most 1,000,000. MongoDB applies published visibility, name, category and the materialized priceFrom range before deterministic sort, skip and limit. Both price directions tie on _id in the same direction; newest ties on _id descending. The items and count queries share the identical server-owned predicate. They are separate reads and can observe concurrent mutations between them; this does not promise a snapshot across concurrent catalog writes.

priceFrom retains the ticket 05 definition: minimum of all active variants, including active zero-stock in-stock variants. It is written atomically by the existing guarded variant/publication operations. Filtering a Product with active prices 20 and 100 by 80..120 does not match it. A numeric lower bound (zero when only maxPrice is supplied) excludes null from range filters. Summaries positively project ID, name, categoryId, priceFrom and only the selected thumbnail; descriptions, other images, variants and administrative fields are excluded.

Global indexes are status/createdAt/_id and status/priceFrom/_id. Category-prefixed equivalents support category-constrained ordering; a category-prefixed index alone cannot replace the global sort indexes. Arbitrary literal substring matching still requires residual name checks and is not claimed to be index-efficient at large scale. Offset paging examines more keys on later pages.

GET /api/categories is independently searched/paged with public default 24/cap 100 and returns only id/name. The picker asks for 20 at a time and requests one selected Category by ID when needed, preserving a selection outside the current option page. It never requests a whole collection.

The Server Component fetches the initial filtered page using the incoming URL and passes only its public Page DTO to the client discovery component. Mantine controls update URL criteria through Next-supported native history integration; changes reset page 1. A keyed resource aborts previous fetches and ignores late results. Pending criteria show a skeleton instead of an earlier page. Numbered Next links retain criteria and fetch server-rendered pages; reload/back/forward restore URL criteria. Errors allow retry at the same criteria and all filters can be cleared. Homepage ShopBrand and dynamic configured metadata from ticket 13 remain intact.

## Observed query plans

Measured on 2026-12-05 with the isolated discovery database after tests/api/discovery.test.ts: 107 fixture documents, 106 published, two Categories; equal price and creation-time fixtures intentionally exercise deterministic ties. The range is nonselective in this tied-price fixture, so it does not establish the winning plan for selective range/newest combinations. These are small test-fixture observations, not throughput or production-scale benchmarks. The read-only scripts/explain-catalog.mjs uses executionStats without hints and reports only winning-plan/execution indexes. Reproduce with:

```powershell
node --env-file=.env.test --import tsx --test tests/api/discovery.test.ts
node --env-file=.env.test scripts/explain-catalog.mjs
```

Every measured item plan used IXSCAN/FETCH/PROJECTION_DEFAULT/LIMIT; none used COLLSCAN or blocking SORT. The deeper page additionally used SKIP.

| Shape (limit20)                          | Winning item index                        | Keys examined | Documents examined | Items returned |
| ---------------------------------------- | ----------------------------------------- | ------------: | -----------------: | -------------: |
| Global newest                            | status_1_createdAt_-1__id_-1              |            20 |                 20 |             20 |
| Category newest                          | status_1_categoryId_1_createdAt_-1__id_-1 |            20 |                 20 |             20 |
| Global price ascending                   | status_1_priceFrom_1__id_1                |            20 |                 20 |             20 |
| Global price descending                  | status_1_priceFrom_1__id_1                |            20 |                 20 |             20 |
| Category price descending                | status_1_categoryId_1_priceFrom_1__id_1   |            20 |                 20 |             20 |
| Price 15000..25000, newest               | status_1_createdAt_-1__id_-1              |            20 |                 20 |             20 |
| Literal name Hạt, newest                 | status_1_createdAt_-1__id_-1              |            95 |                 95 |             20 |
| Category+name+price range, descending    | status_1_categoryId_1_priceFrom_1__id_1   |            20 |                 20 |             20 |
| Global price ascending, page 5 (skip 80) | status_1_priceFrom_1__id_1                |           100 |                 20 |             20 |

Counts were also explained as match/count aggregates using identical filters. Unsearched global counts used status/createdAt/_id COUNT_SCAN (106 keys, 0 documents); category counts used status/categoryId/priceFrom/_id COUNT_SCAN (30 keys, 0 documents); price-range count used status/priceFrom/_id COUNT_SCAN (106 keys, 0 documents). Literal-name count used status/createdAt/_id IXSCAN/FETCH (106 keys, 106 documents); combined count used status/categoryId/priceFrom/_id IXSCAN/FETCH (30 keys, 30 documents). Each count execution returned one grouped count document, rather than that many Products. The observed substring and skip costs make the remaining limitations explicit.

Behavior evidence: tests/api/discovery.test.ts observes combined criteria across pages, the multi-variant trap, zero-stock minimum, literal metacharacters, safe DTOs, strict validation, default/cap, ten-at-twenty, zero/partial/beyond-end pages and stable ties. tests/browser/discovery.test.ts observes real frontend/API controls, delayed real API replies, error retry, selected Category outside the first page, bounded category paging, URL reload/history and mobile usability. Final exact command results are recorded in ticket 08.
