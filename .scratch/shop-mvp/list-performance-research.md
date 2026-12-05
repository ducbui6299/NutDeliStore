# NutDeli list performance research

Researched: 2026-12-05. Documentation research only; no packages installed, application code written, or spec/tickets changed. Sources below are official documentation or owner-maintained source. Moving documentation and repository branches were inspected; this note does not select package versions or claim measured speedups.

## Project context

The [MVP spec](spec.md) chooses Next.js App Router/React, a separate Express REST API and local MongoDB with the official Node driver. It starts with roughly ten demo Products and no required hosted-service fees. [Ticket 07](issues/07-publish-and-browse.md) covers published product lists; [ticket 08](issues/08-catalog-discovery.md) already requires real API/MongoDB queries for name search, Category/price filtering and newest/price sorting. From-price must mean the minimum active variant price everywhere. [Ticket 11](issues/11-admin-order-progress.md) covers protected admin Order lists/details. The owner additionally requests react-window or react-virtuoso and backend paging. These are constraints; the proposals below are recommendations awaiting incorporation into implementation planning.

## Findings from primary sources

### Virtualization libraries

| Choice | Verified capabilities and limitations | License/cost | NutDeli fit (assessment) |
| --- | --- | --- | --- |
| react-window | Current `List` supports fixed, computed and dynamically measured heights through `useDynamicRowHeight`. `Grid` supports rows/columns but cell sizes must be known without rendering. Dynamic measurement costs more than predetermined sizes. Render-range callbacks support connecting a loader. [Official README](https://github.com/bvaughn/react-window#readme) | MIT; no mandatory license fee; retain required notices. [License](https://github.com/bvaughn/react-window/blob/master/LICENSE.md) | Good for deliberately fixed card/row dimensions. More application work for table markup and responsive grid sizing than the ready-made Virtuoso components. |
| react-virtuoso core | `Virtuoso` handles changing/unknown list heights; `VirtuosoGrid` is for same-sized responsive grid items; `TableVirtuoso` virtualizes table rows. [Overview](https://virtuoso.dev/react-virtuoso/) Grid sizing/columns are controlled with CSS. [Maintainer README](https://github.com/petyosi/react-virtuoso#grid) `TableVirtuoso` renders an HTML table with unknown row sizes and sticky headers; avoid changing the table's display/overflow and use separate borders for fixed header borders. [Table guide](https://virtuoso.dev/react-virtuoso/table-virtuoso/basic-table/) | Core components are MIT and $0. The commercial Message List is a separate product; NutDeli does not need it. [Official pricing](https://virtuoso.dev/pricing/) | Preferred shared library: ready-made responsive cards plus semantic admin tables, with variable row height support. Same-sized grid cards still need a deliberate design. |
| TanStack Virtual (alternative only) | Headless: supplies virtualization logic without markup/styles; axes can be combined for grids. [Introduction](https://tanstack.com/virtual/latest/docs/introduction) | MIT. [License](https://github.com/TanStack/virtual/blob/main/LICENSE) | Useful if bespoke table/layout control later outweighs integration work; unnecessary alongside the owner's requested libraries for this MVP. |

Do not repeat the older claim that react-window cannot measure dynamic List heights. Both projects' inspected peer dependency declarations include React 18 and 19; this establishes declared compatibility, not that every future Next.js/library combination has been tested. Recheck the selected stable release during setup. [react-window package manifest](https://github.com/bvaughn/react-window/blob/master/package.json), [react-virtuoso package manifest](https://github.com/petyosi/react-virtuoso/blob/master/packages/react-virtuoso/package.json).

### Next.js, SSR and hydration

Next.js supports wrapping third-party interactive components in a Client Component. Client Components can still contribute to initial server-prerendered HTML, then hydrate in the browser. Therefore a small `use client` boundary around the list is appropriate; it does not require turning the entire page into a Client Component. [Next.js documentation](https://nextjs.org/docs/app/getting-started/server-and-client-components).

react-window accepts `defaultHeight` (and Grid `defaultWidth`) to determine the initial server-rendered window because server rendering cannot measure the viewport. [README SSR props](https://github.com/bvaughn/react-window#readme). Virtuoso's `initialItemCount` explicitly renders a chosen number of items for SSR, including its [Grid API](https://virtuoso.dev/react-virtuoso/api-reference/virtuoso-grid/) and [Table API](https://virtuoso.dev/react-virtuoso/api-reference/table-virtuoso/).

Integration recommendation: fetch the initial bounded page through Express, pass serializable rows and the same initial rendering settings to the client, and measure after hydration. Reserve thumbnail aspect ratio/card space and provide a nonzero list area. Check initial HTML, hydration messages, image loading, resize and browser Back behavior in the selected production build. SSR support is not proof that a particular responsive layout has no shifts.

### Server paging and rendering solve separate problems

MongoDB's Node driver supports database-side sorting, limiting and skipping. [Driver documentation](https://www.mongodb.com/docs/drivers/node/current/crud/query/specify-documents-to-return/). Virtualization bounds mounted DOM elements; server paging bounds each response's records. Neither automatically implements the other. Inference: fetching all Products and virtualizing ten visible cards still transfers and retains the full dataset, while a bounded page might already be small enough that virtualization adds little benefit. Do not claim a performance gain for NutDeli's ten seed Products without measurement.

Virtuoso exposes `endReached` to load more and `increaseViewportBy` to render ahead. These are UI hooks, not a MongoDB query/cache layer. [Endless scrolling guide](https://virtuoso.dev/react-virtuoso/virtuoso/endless-scrolling/). The application must call Express, prevent duplicate requests, preserve loading/error/end states, and decide how much previously loaded data to retain.

| Strategy | Behavior and tradeoffs (design assessment) | Recommended use |
| --- | --- | --- |
| Numbered pages with offset/limit | Direct page navigation, URL sharing and bounded client memory are straightforward. Exact page totals require a matching count query. Inserts/deletes between requests can shift later page boundaries. Deep offsets become expensive. | Default MVP storefront and admin tables; an easily reviewable browsing/workflow model for this small shop. |
| Cursor/keyset paging with Next/Previous or Load more | Uses last-seen sort values instead of a deep skip. Natural for sequential browsing; arbitrary page-number jumps and exact totals require extra design. A cursor API does not require automatic infinite scrolling. | Growth path for deep Order history or an owner-selected storefront Load more experience. |
| Automatic infinite scroll with cursor pages | Convenient continuous browsing; must restore position, expose loading/retry/end feedback and consider reaching the footer. Virtualizing DOM does not bound accumulated row data/cache by itself. | Optional later UX choice; use virtualization for the growing loaded collection and a bounded retention policy where needed. |

MongoDB explicitly documents that `skip` scans earlier results and slows as offsets grow, whereas indexed range queries can avoid scanning skipped documents. Include a unique tie-breaker such as `_id` for repeatable ordering. ObjectId alone is not an exact creation-time ordering guarantee. [MongoDB pagination guidance](https://www.mongodb.com/docs/manual/reference/method/cursor.skip/).

Recommendation: newest sorting should use `(createdAt, _id)` and price sorting `(fromPrice, _id)`. Cursor tokens should bind the chosen sort, direction, filter identity and last sort values; validate them on the API. Implement lexicographic continuation over both fields, not `_id` alone for a price sort. Deterministic ties prevent ambiguous equal-value ordering, but neither cursors nor offsets provide a snapshot across live updates. If an item's price/status changes during browsing, refresh the result set rather than promising an immutable multi-page view.

### Query and index considerations

MongoDB recommends equality fields first in compound indexes, then choosing sort/range order according to the actual query and selectivity. A sort on later keys requires equality on preceding index keys. Inspect query plans rather than assuming one index serves every filter combination. [ESR guidance](https://www.mongodb.com/docs/manual/tutorial/equality-sort-range-guideline/).

NutDeli recommendation: evaluate separate indexed query shapes for published/newest, published/price, Category variants of those queries, and admin Order creation-time/status queries. A Category-first index will not automatically optimize an all-Categories sort. Consider a backend-maintained scalar `fromPrice` for indexed price discovery; ensure variant edits keep it correct. Computing the minimum only after fetching a page would violate global filtering/sorting. Treat indexes and materialization as implementation decisions to verify against the eventual schema, not an approved schema change here.

Name-search semantics need a decision: substring or prefix, case handling, and Vietnamese accent handling. MongoDB can optimize a case-sensitive anchored prefix regex with a suitable index; case-insensitive indexes do not accelerate `$regex` because it is not collation-aware. [Official regex documentation](https://www.mongodb.com/docs/manual/reference/operator/query/regex/). Recommendation: preserve the intended customer search behavior; do not quietly replace substring search with prefix search for an index. Escape any literal input before constructing a server-owned regex and enforce query length/bounds. Evaluate query plans for the chosen semantics on local MongoDB; no hosted search subscription is needed merely to satisfy the list-library choice.

## Recommended integration decisions

1. Prefer **react-virtuoso core** as the one virtualization dependency. Use `VirtuosoGrid` for same-sized product cards and `TableVirtuoso` for admin Product/Order tables. Keep long details in the detail page/drawer; keep row focus/selection/edit state keyed by Product/Order ID outside rows that may unmount. If a short bounded page performs well, an ordinary SSR grid/table is reasonable; keep the requested virtualized path for genuinely larger rendered windows and verify it with realistic data.
2. Perform **all search, filtering, sorting and pagination in Express/MongoDB** for storefront and admin lists. The frontend sends validated parameters and displays returned records in returned order. No full-catalog/order download and no frontend filtering of only a page as though it were the whole result set. Public visibility and protected admin scope remain API responsibilities.
3. Use numbered pages as the initial UX unless the owner selects Load more. Candidate bounded defaults to validate: 24 storefront cards, 50 admin rows, maximum 100 records per request. These are design proposals, not official tuning thresholds. Return items plus page metadata (and a matching filtered total only when needed). For cursor mode, return an opaque next cursor/has-more signal instead.
4. Put search/filter/sort/page state in the URL. Reset to the first page and clear old cursor state when criteria change; cancel or disregard stale requests so an older response cannot replace newer criteria. A debounce may reduce search traffic but must not replace backend validation. Use ID-based keys and reset list measurement/scroll position appropriately when query identity changes.
5. Keep response projections small: list thumbnail, name, from-price and relevant summary/status fields; load galleries, long descriptions and Order lines/details on demand. Admin summaries expose only fields needed for the workflow and retain protected/private cache policy.
6. Validate through the spec's existing API/browser/production boundaries: global ordering/filtering across several server pages, ties, hidden data, page bounds, changing criteria, stale responses, keyboard/focus after row unmount, responsive heights and hydration. Separately record production-build network payload, mounted DOM size and query plans with representative data. No benchmark or application tests were run for this research note.

## Pending decisions

- Adopt react-virtuoso as the shared library, or prefer react-window for deliberately fixed dimensions.
- Numbered pages versus Load more/cursor UX for each surface; exact totals and allowed deep page navigation.
- Whether virtualization is always enabled to exercise the requested library or enabled only for larger rendered windows; choose based on representative browser evidence.
- Initial/max page size, cache retention and scroll restoration behavior.
- Name matching and Vietnamese accent behavior; resulting index/query strategy.
- How the eventual Product schema maintains an indexable, correct from-price; concrete indexes after schema/query-plan review.

These decisions do not block the core architectural recommendation: bounded backend queries plus a separate frontend rendering strategy.
