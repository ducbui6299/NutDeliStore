# NutDeli MVP

Status: claimed — tickets01–13 resolved; independent review/fixes verified; canonical final delivery pending

The owner confirmed the interview, security requirements and test boundaries.
This spec describes the agreed first delivery milestone. Tickets 01–13 are implemented.
Integrated ticket14 API/production browser/build/restart/seed verification has executed;
independent Standards/Spec review and findings fixes are implemented; final normal-port production delivery remains pending. See [original reports and resolutions](../../docs/final-review.md).
Post-review verification 2026-12-06 passed 87/87 actual API and 84/84 compiled production desktop/mobile browser, typecheck/lint and both builds at API4015. Root still owns normal 4000 delivery/preservation/cleanup.
See [executed handover evidence](../../docs/handover.md).

## Problem Statement

The owner needs a small Vietnamese shop for nuts and related foods such as
granola, with a working storefront, backend, database and production build.
Customers must be able to buy without registering, while one Admin manages
the catalog and COD orders through a properly secured admin area.

The owner specializes in frontend development and also wants to understand
the complete fullstack development flow. The project should build on
TypeScript/React knowledge, make backend responsibilities visible and use
existing local tools with no hosted-service fees for the first milestone.

## Solution

Build NutDeli as a responsive Next.js/React storefront and admin interface,
with a separate Express REST API and local MongoDB, using TypeScript across
both applications. Use Mantine for a shared green/cream visual direction
and Vietnamese UI, with bounded backend pagination for growing lists.
The shop name starts as NutDeli; Admin can change the name, logo and flat
shipping fee through settings.

Customers browse Products, select an admin-configured Product variant,
maintain a Cart and place guest COD Orders. Each variant is either In-stock
or Pre-order. Admin manages categories, Products, variants, images, stock,
Orders and settings. Persistent images and database data survive rebuilds.

Deliver the complete local application, roughly ten demo Products, privately
provisioned admin credentials, behavior tests, a verified production build
and documentation explaining setup and the frontend-to-database flow.

## User Stories

1. As a Customer, I want Vietnamese pages that work on my phone, so that I
   can browse and buy comfortably.
2. As a Customer, I want to see the shop name and logo, so that I recognize
   the shop I am buying from.
3. As a Customer, I want a Product list with thumbnails and from-prices, so
   that I can compare Products before opening their details.
4. As a Customer, I want to search Products by name, so that I can find an
   item I have in mind.
5. As a Customer, I want to filter by Category and price range, so that I
   can narrow the selection.
6. As a Customer, I want newest-first and ascending/descending price sorts,
   so that I can browse in a useful order.
7. As a Customer, I want to view a Product's description in one place, so
   that I can read ingredients, weight, storage and related information.
8. As a Customer, I want to browse up to five Product images and swipe
   between them on mobile, so that I can inspect the Product.
9. As a Customer, I want to choose only the variants Admin offers, so that
   the packaging and price of my purchase are unambiguous.
10. As a Customer, I want each variant's price and availability to be clear,
    so that I know what I can buy.
11. As a Customer, I want to see a Pre-order preparation estimate before
    purchase, so that I understand the expected wait.
12. As a Customer, I want to add a variant and quantity to my Cart, so that
    I can collect the items I intend to purchase.
13. As a Customer, I want to change quantities or remove Cart lines, so
    that I can correct my selection.
14. As a Customer, I want my Cart to survive a page reload in the same
    browser, so that I do not lose my selection.
15. As a Customer, I want immediate estimated subtotals and backend-confirmed
    totals, so that the Cart feels responsive and checkout is accurate.
16. As a Customer, I want to confirm an updated quote when prices change,
    so that I do not place an Order for an unexpected amount.
17. As a Customer, I want to place an Order using recipient name, phone,
    full address and an optional note, so that I can buy without an account.
18. As a Customer, I want to pay by COD, so that I can pay when goods arrive.
19. As a Customer, I want to combine In-stock and Pre-order variants in an
    Order, so that I can receive everything together with one shipping fee.
20. As a Customer, I want an Order code and private confirmation page, so
    that I can check what I submitted without exposing recipient details.
21. As a Customer, I want a retried submission to return the same Order,
    so that a double-click or network retry does not order twice.
22. As a Customer, I want unavailable or hidden variants to be rejected
    with clear feedback, so that I can correct my Cart.
23. As an Admin, I want to sign in with my privately provisioned account,
    so that only I can operate the shop.
24. As an Admin, I want unauthorized direct API calls to fail, so that
    page visibility is not the only protection for shop data.
25. As an Admin, I want to sign out and have sessions expire, so that old
    sessions cannot remain useful indefinitely.
26. As an Admin, I want to change my password and revoke existing sessions,
    so that previous access cannot continue after the change.
27. As the owner, I want a documented local password reset command, so that
    I can recover admin access without an email service.
28. As an Admin, I want repeated login attempts to be limited, so that
    guessing passwords is constrained.
29. As an Admin, I want to manage Categories and assign one to each Product,
    so that Customers can browse a maintained catalog.
30. As an Admin, I want to create, edit and hide Products, so that I control
    which Products Customers can see.
31. As an Admin, I want to write one multiline Product description, so that
    I can maintain food information without many separate fields.
32. As an Admin, I want to configure a variant's label, price and sale mode,
    so that Customers can select the options I actually sell.
33. As an Admin, I want to manage numeric stock for In-stock variants, so
    that availability reflects goods I have on hand.
34. As an Admin, I want to configure Pre-order variants without numeric
    stock and provide a preparation estimate, so that I can source goods
    after an Order is placed.
35. As an Admin, I want to upload, remove and reorder Product images, so
    that I can present the Product accurately.
36. As an Admin, I want radio controls to select exactly one thumbnail from
    the gallery, defaulting to the first image, so that I choose the image
    Customers see in lists.
37. As an Admin, I want unsafe or excessive uploads to be rejected, so that
    image management does not expose the application to arbitrary files.
38. As an Admin, I want to view Order details and recipient information,
    so that I can confirm and fulfill an Order manually.
39. As an Admin, I want to move an Order through valid fulfillment states,
    so that its recorded progress matches my work.
40. As an Admin, I want to cancel an Order before shipping and restore
    eligible stock once, so that inventory remains accurate.
41. As an Admin, I want to mark physically returned goods after failed
    delivery and restore eligible stock once, so that I can handle returns
    from the carrier.
42. As an Admin, I want old Orders to preserve purchased names, options,
    amounts, sale modes and preparation estimates, so that catalog edits
    do not rewrite what Customers ordered.
43. As an Admin, I want simultaneous purchases not to oversell stock, so
    that I can fulfill accepted Orders.
44. As an Admin, I want to change the shop name, logo and shipping fee, so
    that branding and delivery settings are not fixed in application code.
45. As the owner, I want credentials and session secrets kept out of source,
    browser bundles and logs, so that normal development does not expose
    private access data.
46. As the owner, I want catalog data and uploaded images to survive a
    rebuild or restart, so that building the application does not reset it.
47. As a learner, I want a clear route from UI action to API, business logic
    and database response, so that I understand fullstack responsibilities.
48. As a learner, I want repeatable demo data and setup instructions, so
    that I can run and study the shop on my Windows machine.
49. As the owner, I want meaningful API and browser tests, so that core
    shopping, admin and security behavior can be verified after changes.
50. As the owner, I want both applications to build and run in production
    mode locally, so that delivery includes a working build.
51. As a Customer, I want search, filtering, sorting and paging to run on
    the backend, so that results cover the full matching catalog while
    each request transfers only a bounded page.
52. As a Customer, I want a page with fewer matches than my requested limit
    or no matches to display normally, so that a small catalog or a final
    page does not cause an error.
53. As an Admin, I want bounded server pages and efficient rendering of
    larger tables, so that Product and Order lists remain usable as data grows.
54. As a learner, I want a consistent ready-made UI component system across
    storefront and admin, so that development takes less repetitive UI work.

## Implementation Decisions

### Architecture and modules

- Keep frontend and API in one repository, with separate development,
  build and production-start entry points.
- Frontend: Next.js App Router, React and TypeScript. Backend: Express
  REST API with TypeScript. Database: local MongoDB Community using the
  official MongoDB Node.js driver.
- Use Mantine Core, Hooks and Form with CSS Modules and a shared theme
  for storefront and admin. Add Mantine Carousel and its compatible Embla
  dependencies for the Product gallery. Use narrowly scoped client
  components and verify initial SSR, styles and hydration with App Router.
- Use react-virtuoso for larger admin tables; retain ordinary bounded
  storefront grids initially. UI components and virtualization do not
  replace backend validation, authorization or query pagination.
- Organize backend responsibilities into HTTP handling, application
  services and database access. Domain areas cover catalog, media,
  shopping/checkout, order fulfillment, admin access and shop settings.
- Expose public catalog and checkout operations separately from protected
  admin operations. The frontend uses the API for authoritative shop data;
  business authorization and calculations are enforced by the backend.
- Select compatible supported stable dependency releases during setup.
  The local milestone uses existing tools and requires no paid hosting,
  database or authentication service.

### Catalog, variants and presentation

- Each Product belongs to one admin-managed Category and has one list of
  admin-defined variants. Each variant has a label, price, active state
  and one fulfillment mode: In-stock or Pre-order.
- In-stock variants have nonnegative integer stock. Zero stock prevents
  purchase and does not automatically enable Pre-order. Pre-order variants
  have no numeric stock and require an estimated preparation-time text.
- Customers choose an offered variant; custom weights/packaging, shared
  variant templates and multi-axis combinations are outside the MVP.
- The Product from-price is the lowest active variant price. Use that same
  value for price-range filtering and sorting. Public lists exclude hidden
  Products; checkout also rejects hidden or inactive selections.
- Use one multiline plain-text description for ingredients, weight,
  storage and other food information. Render it as text rather than HTML.
- A published Product has one to five gallery images, with one selected
  thumbnail. Admin uses radio controls to choose it; default to the first
  image and select the first remaining image if the thumbnail is deleted.
- Gallery supports mobile swiping and desktop image selection. Public
  layouts are Vietnamese, responsive, green/cream, and include loading,
  empty, failure and success feedback. Admin uses a separate sidebar.
- Store shop name, optional logo and flat shipping fee as editable settings.
  Seed the initial name as NutDeli. When no logo exists, display the
  configured name so the owner can upload a logo later.

### Backend list queries and rendering

- Execute search, Category/price filtering, sorting and pagination in
  Express/MongoDB. Apply criteria to the full authorized dataset before
  selecting the requested page. FE sends criteria and renders returned
  items in their returned order; it does not fetch the full dataset or
  filter/sort one downloaded page as if it were the full result set.
- Use numbered pages and the query parameters page and limit. Page starts
  at one. Default limit is 24 for storefront lists and 50 for admin lists;
  every request is capped at 100 records, enforced by the backend.
- An omitted limit uses the finite default. Explicit limit must be an
  integer from 1 through 100. Reject zero, negatives, fractions, values
  above 100, nonnumeric/overflowing or repeated ambiguous values with a
  validation error; never map zero, an omitted parameter or an "all"
  sentinel to an unbounded database query. Validate page and offset bounds.
- Return items, page, limit, total and totalPages for the same filtered
  and authorized query. Limit is a maximum, not a required item count.
  For page 1, limit 20 and 10 matching Products, return success with all
  10 items, total 10 and totalPages 1; limit remains 20.
- Zero matches return success with an empty items list, total 0 and
  totalPages 0. A partially filled last page or a valid page beyond the
  last result returns success with the available items or an empty list,
  not a server error. FE handles empty states and hides/disables page
  controls appropriately without retry loops or virtualization errors.
- Keep criteria and page state in the URL; criteria changes reset page
  to one. Cancel or disregard stale responses so older queries do not
  replace newer results. Use stable IDs and deterministic sort tie-breakers.
- Select indexes and bounded list projections for the actual MongoDB
  queries. Counts/metadata must not leak hidden Products or admin-only
  data. Do not claim unlimited scale from offset pagination; evaluate
  query plans and consider cursor paging if deep offsets later require it.
- Virtualization limits mounted rows for larger admin Product/Order
  tables; it does not lift the request cap or fetch the entire database.
  Keep actions, selection and focus tied to record IDs across row reuse,
  page changes and empty/short result sets.

### Cart, quotes and checkout

- Preserve the Cart across reloads in the same browser. Adding to a Cart
  does not reserve stock. Each Cart line identifies a selected variant
  and a positive integer quantity.
- FE updates estimated subtotals immediately from backend-provided prices.
  BE returns an authoritative quote and recalculates from current catalog
  and shipping settings when creating an Order. Client-supplied totals
  never become authoritative stored amounts.
- Use integer VND amounts and explicit bounds for prices, quantities and
  totals. The Order total equals its accepted line subtotal plus one flat
  shipping fee. Preserve accepted line prices and fee on the Order.
- If a quote changes, require the Customer to confirm the revised amount
  before placing the Order. Report unavailable selections with actionable
  feedback rather than silently substituting variants.
- Checkout collects recipient name, phone, full address and optional note.
  Validate these fields on the backend as well as providing FE feedback.
- COD is the sole payment mode. Mixed In-stock/Pre-order Orders are
  delivered together once all goods are ready and incur one shipping fee.
- Preserve the preparation estimate shown for each Pre-order line.
- Treat a double-click or retry of one purchase attempt as the same
  submission: create one Order and deduct stock once. Enforce uniqueness
  in persistent storage so concurrent requests cannot bypass deduplication.
- Return an Order code and a private confirmation capability. Knowledge
  of a predictable code or database ID alone must not reveal recipient
  details. Confirmation access does not authorize admin changes.

### Order consistency and fulfillment

- Create the Order and deduct all stock-tracked quantities atomically.
  Conditional inventory updates must prevent negative stock under
  concurrent purchases. Any failure rolls back the whole operation.
- Store immutable line snapshots of Product/variant names, accepted price,
  fulfillment mode, quantity and preparation estimate. Inventory changes
  follow the Order's original stock-tracked lines, not a later catalog mode.
- Pre-order lines never deduct or restore numeric stock. Catalog edits
  must not lose inventory accounting for outstanding In-stock Orders.
- The normal lifecycle is Chờ xác nhận -> Đã xác nhận -> Đang giao ->
  Hoàn tất. Hủy is allowed before shipping. From Đang giao, Admin may mark
  Đã hoàn hàng only when goods physically return after failed delivery.
- Hoàn tất means successful delivery and COD collection. Admin confirms
  real-world events manually; no carrier integration verifies them.
- Enforce valid transitions on the backend. Terminal outcomes cannot be
  replayed to duplicate stock credits. Restore eligible In-stock quantities
  exactly once on cancellation or receipt of returned goods.
- Preserve referenced catalog records/history when hiding Products or
  variants. Editing catalog content does not rewrite old Orders.

### Admin authentication and security

- Provision one Admin through a local setup/seed command with privately
  supplied credentials. Provide password change and a documented local
  reset command, without public registration or email recovery.
- Store salted Argon2id password hashes with appropriate maintained
  parameters. Never return passwords or hashes in responses.
- Store opaque sessions server-side in MongoDB. Regenerate the session
  on login and enforce a 30-minute idle limit and 8-hour absolute limit.
  Logout destroys the session; password change requires the current
  password and revokes all sessions, as does the local reset command.
- Use host-only HttpOnly cookies and SameSite=Lax or stricter. Use Secure
  cookies with HTTPS; support explicitly configured loopback HTTP only
  for local runs. Public deployment requires HTTPS.
- Enforce Admin authorization on every management API, including Order
  reads, image uploads, settings and catalog mutations. Frontend route
  protection is an additional user experience, not the access boundary.
- Require session-bound CSRF protection and trusted-origin checks for
  admin mutations, uploads and logout, and prevent cross-origin login
  submissions. GET requests must not change application state.
- Configure credentialed CORS only for explicitly trusted frontend origins
  when origins differ. Do not treat CORS as authorization.
- Limit login attempts by account/IP failures and aggregate IP attempts.
  Document thresholds and use generic login errors.
- Validate body/query/route values and allowed keys at runtime, including
  types, identifiers, lengths, sizes and numeric bounds. Construct MongoDB
  queries from validated values rather than forwarding client objects or
  operators. Explicitly allow writable fields to prevent mass assignment.
- Apply appropriate security headers, safe production errors and private
  cache policy for sensitive admin responses. Keep credentials, session
  secrets and database secrets out of Git, browser bundles and logs.
- Record authentication events and important admin mutations without
  session/receipt tokens, passwords, connection secrets or full addresses.

### Media and local data

- Admin may upload JPEG, PNG or WebP images up to 5 MB each. Backend limits
  file count and decoded dimensions, verifies actual decodability and
  rejects malformed, spoofed or excessive input.
- Re-encode accepted images, strip unnecessary metadata, generate storage
  names and prevent caller-controlled paths. Apply equivalent protection
  to logos. Clean up temporary files after rejected uploads.
- Persist processed images outside generated build output and the
  application webroot, and serve them through controlled retrieval.
- Verify MongoDB application connectivity, authentication and replica-set
  support before relying on multi-document transactions. Use an isolated
  NutDeli database and appropriate application database permissions.
- Reuse the installed MongoDB binary. If transaction/authentication setup
  would alter an existing shared service, prefer an isolated project
  instance. Do not overwrite other projects' databases or service config.
- Keep dedicated test data and temporary media separate from the local
  demo/application data. Make demo seeding repeatable without wiping
  real Orders or overwriting an existing admin password.

## Testing Decisions

The owner explicitly approved these three public boundaries. Reuse them
during implementation; do not add a new test boundary without a concrete
need. There is no existing application or test suite to use as prior art.

| Boundary                                                                 | Covers                                                                                                                                              | Does not establish                                                 |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| HTTP API with a dedicated real MongoDB test database and temporary media | Input validation, quotes, Orders, transactions, concurrent stock, deduplication, valid transitions, admin authorization, sessions, CSRF and uploads | Visual behavior, touch usability or hosting configuration          |
| Browser against the real frontend and API                                | Guest/admin journeys, Cart persistence, gallery navigation, visible feedback and desktop/mobile usability                                           | Every device/browser combination or a comprehensive security audit |
| Local production-build smoke run with persistent data                    | Both builds start, real DB connects, login and an Order flow work, media/data survive rebuild/restart                                               | Public HTTPS hosting, carrier operation or real COD collection     |

Tests assert observable behavior through those interfaces, using fixed
expected amounts/scenarios derived from this spec. Avoid private-function
tests or assertions that reproduce the implementation's calculations.
Use deterministic setup and isolated data; do not use real customer Orders
or shared databases as disposable fixtures.

Required behavior evidence includes:

- Catalog visibility, variants, from-price filtering/sorting and mobile
  gallery behavior with the selected thumbnail.
- Backend search/filter/sort across multiple pages, bounded responses and
  consistent totals. Cover omitted/default limits; limit 20 with 10 items;
  zero matches, partial last pages and valid pages beyond the end. Invalid
  limits/page values must not become unbounded queries or server errors.
- URL state, reset-on-criteria-change and stale-response handling; table
  virtualization with representative larger data, short/empty pages,
  ID-correct row actions, keyboard focus and SSR/hydration behavior.
- Persisted Cart, backend-confirmed totals, changed-price confirmation,
  malformed input and hidden/unavailable variant feedback.
- In-stock, Pre-order and mixed COD Orders, correct line snapshots, one
  shipping fee, private receipt access and duplicate-request handling.
- Concurrent purchases of the last units without overselling; failed
  transactions leave neither partial Orders nor deducted stock.
- Valid/invalid Order transitions, exactly-once stock restoration and
  historical data remaining unchanged after catalog edits.
- Anonymous direct admin API denial, invalid/missing CSRF denial,
  untrusted-origin denial, expired/revoked-session denial, password-reset
  revocation and configured login throttling.
- Valid uploads and rejection of spoofed, malformed, oversized or excessive
  files; thumbnail and published-gallery invariants remain valid.
- Admin catalog/settings/password operations and text content that does
  not execute submitted scripts in storefront or admin.
- Typechecking, appropriate linting and behavior tests pass before both
  applications are built and the resulting production build is exercised.

Review and fix implementation findings against both this spec and the
repository's coding standards. Report any checks not executed as such;
requirements approval does not mean the tests have passed.

## Out of Scope

- Public hosting/deployment during this first local milestone, paid
  database/authentication services and real carrier/COD integrations.
- Customer accounts, public registration, email recovery and automatic
  email/SMS notifications.
- Online payment gateways, guest self-service cancellation and public
  Order lookup by a guessable code.
- Split shipments for mixed Orders, post-completion customer exchanges/
  returns, shared variant templates and multi-axis variant combinations.
- Separate structured ingredient/weight/storage fields, rich HTML editing
  and lot-by-lot expiry management.
- A comprehensive external penetration test or a guarantee of complete
  protection; security acceptance concerns the specified tested controls.

## Further Notes

- Canonical vocabulary: [GLOSSARY.md](../../GLOSSARY.md).
- Interview record: [discovery.md](discovery.md).
- Approved detailed acceptance cases: [acceptance.md](acceptance.md).
- Architectural rationale: [local TypeScript fullstack ADR](../../docs/adr/0001-local-typescript-fullstack.md).
- UI and list strategy: [Mantine and bounded-list ADR](../../docs/adr/0002-mantine-and-bounded-lists.md).
- Supporting research: [UI libraries](ui-library-research.md) and
  [list performance](list-performance-research.md). Research is evidence
  for decisions, not proof that application checks have passed.
- Initial environment inspection found Node.js 24.11.0, npm 11.6.1, Git
  and MongoDB 8.2.2 installed, with MongoDB listening locally. Database
  authentication, application connectivity and replica-set configuration
  still require verification during setup. Those observations do not
  establish compatibility of dependency versions not yet selected.
- Use approximately ten demo Products and an owner-supplied Admin password.
  The logo can be uploaded later; the configured name remains usable.
- README must document prerequisites, environment configuration, seed and
  password-reset commands, development, tests, both production builds/start
  commands, persistent media and safe local-data handling. Explain one
  concrete UI-to-API-to-database request flow for the owner's learning.
- This spec is ready for dependency-ordered vertical-slice tickets using
  the configured Local Markdown tracker. Publishing the spec does not
  itself mark any implementation or test complete.
