# Draft catalog with bounded admin lists

Products start as `draft`; hiding changes status to `hidden` without deleting the document. Both states remain private. This ticket exposes only authenticated admin catalog routes; public catalog endpoints and publication checks belong to ticket 07. Returning a hidden Product to draft does not publish it.

Categories use ObjectId identities, a plain-text name and timestamps. Products use ObjectId identities, a string Category ID, plain-text name, one multiline description, status and timestamps. Category deletion is intentionally absent, so the validated reference remains valid through supported mutations. New Product requests cannot set status, identity or timestamps. Updates allow only the explicitly listed fields.

Both list families return `Page<T>`, default to 50 items, reject invalid explicit page/limit values and cap limit at 100. The maximum supported offset is 1,000,000; larger offsets return 400 instead of expensive or unsafe skip values. Counts and pages use the same validated filter. Name sorting has an ID tie-breaker; newest sorting uses creation time and ID descending. Name search is escaped literal, case-insensitive matching, not a caller-supplied regular expression. Unanchored substring search does not claim efficient index use at arbitrary scale.

Product summaries use an explicit positive projection and exclude description. Indexes support newest/name ordering and status/Category/newest queries. Numbered offset pages are appropriate to this admin milestone; later large-catalog requirements should evaluate query plans before changing the paging model.

The browser stores list criteria in the URL, resets page on criteria/limit changes, and aborts or ignores superseded requests. Product pages over 20 rows use react-virtuoso; shorter/empty pages use ordinary rendering. Row keys, detail fetches, mutations and focus restoration use Product IDs. Category options are independently searched/paged at limit 20, with a single detail request to retain a selected Category outside the current page.

## Extension points for subsequent tickets

- Ticket 05 should add its own variant contracts, validation, service operations and repository updates under the same catalog area. Preserve Product identity, Category reference and plain-text description. Do not replace whole Product documents when updating variants: later images and prior content must survive. Keep admin route registration after the shared authentication/CSRF middleware.
- Ticket 06 should add media storage/services and per-Product gallery operations, preserving all current Product fields and the positive summary projection. Media persistence belongs under canonical runtime storage, not this worktree or build output. Validate publication/gallery invariants when publication is introduced; ticket 04 does not authorize publishing a draft with no images/variants.
- Ticket 07 should add a `published` status and an explicit publication operation with required active variants and gallery validation. Its public repository queries must filter published visibility before counting/paging and use their own positive public projections. Do not make the admin GET handlers public or return drafts through a public fallback.

Behavior evidence lives at `tests/api/catalog.test.ts` and `tests/browser/catalog.test.ts`, using isolated real MongoDB, HTTP and Chrome. Fixture writes set up tests; assertions observe the public API/browser boundaries.
