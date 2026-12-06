# NutDeli MVP: approved acceptance requirements

Status: verified — all approved local acceptance requirements executed; independent review findings resolved. Latest87/87 API,84/84 compiled desktop/mobile browser, canonical4000 build/smoke and preservation pass. See [final evidence](../../docs/handover.md).
The owner confirmed the final interview and test boundaries. This document
defines required behavior; unchecked cases are not completed tests.
Confirmed scope is recorded in `spec.md` and `discovery.md`; domain terms are in the root
`GLOSSARY.md`, and the architecture decision is in
`docs/adr/0001-local-typescript-fullstack.md`.

## Confirmed additional behavior

- A repeated checkout submission for the same purchase attempt creates
  one order and deducts stock once. Retrying after a lost response returns
  the same result; changing the cart starts a new purchase attempt.
- Customers receive an order code and a private confirmation page. A
  predictable order code or database ID alone must not expose recipient
  details. Public order search and guest self-service cancellation are
  outside this MVP; admin handles order changes.
- Keep immutable order-line snapshots of product/option names, price,
  fulfillment mode and preparation estimate. Stock adjustments use the
  original order's stock-tracked quantities rather than current catalog
  mode. Repeating a cancellation/return cannot credit stock twice.

## UI and bounded list requirements

- Use Mantine Core/Hooks/Form with CSS Modules and one shared theme;
  add its compatible Carousel/Embla for the gallery. Use react-virtuoso
  for larger admin tables and ordinary small storefront grids initially.
- Search/filter/sort/pagination run on the backend over the full matching
  authorized dataset. FE sends criteria and renders only the returned page.
- Numbered pages use page and limit. Defaults are 24 storefront/50 admin;
  maximum limit is 100, enforced in every list request. Missing limit
  uses a finite default. Explicit limits must be integers from 1 to 100;
  reject zero, negative, fractional, excessive, nonnumeric or ambiguous
  values instead of performing an unbounded query.
- Return items, page, limit, total and totalPages from the same query.
  Limit is a ceiling: page 1/limit 20 with 10 matches succeeds with 10
  items, total 10 and totalPages 1. Do not require or pad 20 items.
- No matches succeed with items empty, total 0 and totalPages 0. A short
  final page or valid page beyond the end is handled normally. Pagination
  and virtualized views must tolerate empty/short data without crashes
  or repeated fetch loops.
- URL state, reset-to-page-one on criteria changes, deterministic order
  and ignoring stale responses preserve correct server results. Counts
  and projections respect public visibility and admin authorization.
- Virtualization reduces mounted rows without removing backend bounds;
  verify row actions, focus, hydration and short/empty-page behavior.

## Admin security requirements

### Authentication and sessions

- Provision the one admin through a local setup command with credentials
  supplied by the owner. Do not ship reusable default credentials or a
  public registration endpoint.
- Store a salted password hash using a dedicated password-hashing
  algorithm, with Argon2id as the default choice. Never store plaintext
  passwords or expose hashes in API responses.
- Use opaque cookie sessions stored server-side in MongoDB. Regenerate
  the session on login; do not use the development-only in-memory session
  store for production builds.
- Session policy: expire after 30 minutes idle or 8 hours total,
  enforced server-side. Logout destroys the server session. Password
  change requires the current password and revokes all admin sessions;
  the local reset command also revokes them.
- Use host-only HttpOnly cookies and SameSite=Lax or stricter. Use Secure
  cookies under HTTPS. A clearly documented loopback-only HTTP setting
  may support the local build milestone; deployed access requires HTTPS.
- Rate-limit login by account/IP failures and total IP attempts, with
  documented thresholds. Return generic login errors and avoid revealing
  whether an account exists.

### Authorization and request handling

- Enforce admin authorization on every protected API operation, including
  reads of orders, uploads, catalog changes and settings. Protecting or
  hiding a frontend page is not sufficient authorization.
- Protect state-changing admin requests with session-bound CSRF tokens
  and trusted-origin checks, including uploads and logout. Protect login
  against cross-origin submissions; GET requests must not mutate state.
- Where separate origins are needed locally, restrict credentialed CORS
  to explicitly configured frontend origins. CORS is not authorization.
- Validate request bodies, route/query parameters, IDs, allowed keys,
  numeric bounds and sizes at runtime. Construct MongoDB queries and
  updates from validated values; never forward arbitrary client query
  objects or update operators.
- Explicitly allow writable fields. Clients cannot set internal order
  state, admin privileges or authoritative prices/totals through generic
  object updates. Sensitive admin responses must not be publicly cached.

### Images, output and operational data

- Uploads require admin authorization and CSRF protection. Allow only
  decodable JPEG/PNG/WebP images, 5 MB each, with bounded file counts and
  decoded dimensions. The five-image product limit is also enforced by
  the backend; published products retain at least one image.
- Check image signatures/decoding rather than trusting extensions or
  browser MIME types. Re-encode accepted images, strip unnecessary
  metadata, generate storage names and prevent user-controlled paths.
- Keep uploads outside generated build output and the application
  webroot; serve processed images through controlled retrieval. Reject
  malformed or oversized content and clean up temporary uploads.
- Treat product names and multiline descriptions as text. Verify that
  submitted HTML/script content is not executed in storefront or admin.
- Keep credentials, session secrets and database connection secrets out
  of Git, browser bundles and logs. Supply a placeholder-only environment
  example and validate required configuration on startup.
- Record authentication events and important admin mutations without
  passwords, session cookies/tokens, connection secrets or full recipient
  addresses. Return safe production errors and use appropriate security
  headers.
- Use an isolated NutDeli database and appropriate application database
  permissions. Verify local MongoDB connectivity, authentication and
  replica-set support before relying on transactions. Prefer a separate
  project instance when setup would otherwise alter a shared service.

## Approved test boundaries

| Boundary                                                                          | What it verifies                                                                                                                                                                              | What it does not establish                                         |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| HTTP API with a dedicated real MongoDB test database and temporary upload storage | Validation, authentication/authorization, session revocation, CSRF, price calculation, transaction behavior, concurrent stock updates, idempotency, upload restrictions and order transitions | Visual layout, touch interaction, production hosting configuration |
| Browser flows against the real frontend and API                                   | Guest shopping and checkout, admin operations, rendered feedback, gallery navigation, cart persistence and desktop/mobile layouts                                                             | Exhaustive browser/device compatibility or a full security audit   |
| Production-build smoke run with persistent local data                             | Frontend/API build and startup, real database connectivity, admin login, an order flow and uploaded images surviving rebuild/restart                                                          | Public HTTPS deployment, carrier behavior or real COD collection   |

Use public behavior at these boundaries. Do not add tests of private
functions merely to mirror implementation. Security verification is scoped
to the controls and abuse cases above, not a claim of complete protection.

## Acceptance cases

- [x] Server paging never returns more than the effective limit or 100
      records. Missing limit uses a finite default; invalid limit values
      are rejected and cannot invoke an unbounded database query.
- [x] Page 1/limit 20 with 10 matching Products succeeds with 10 items;
      totals are correct. Zero matches, a short last page and a valid
      page beyond the end have working API and UI empty/short states.
- [x] Search/filter/sort are correct across several server pages, including
      equal-sort-value ties; changing criteria resets the page and a stale
      response cannot overwrite the latest result.
- [x] Mantine and virtualized admin tables work in the production build
      without hydration/style errors, including larger fixtures and short/
      empty pages, correct row actions and keyboard focus.
- [x] Browse/search/filter/sort visible products; display correct variant
      options, from-prices, stock availability and pre-order estimates.
- [x] Select among up to five gallery images, swipe on mobile and verify
      the admin-selected thumbnail on product lists.
- [x] Persist cart contents across reloads, change quantities and calculate
      immediate estimates; show backend-confirmed totals at checkout.
- [x] Place guest COD orders for in-stock, pre-order and mixed carts;
      mixed orders have one shipping fee and a complete-delivery promise.
- [x] Detect changed prices and require confirmation of the updated quote.
      Reject unavailable/hidden options and malformed customer input.
- [x] Concurrent buyers cannot oversell the last in-stock units. A failed
      order transaction leaves neither a partial order nor deducted stock.
- [x] Duplicate submissions/retries create one order and one stock change.
- [x] Admin updates only valid order transitions. Eligible cancellation
      or received returns restore tracked stock exactly once; pre-order
      lines never change numeric stock. Catalog edits preserve old orders.
- [x] Anonymous direct admin API calls fail. Missing/invalid CSRF and
      untrusted-origin mutations fail. Revoked/expired sessions fail,
      and excessive login attempts trigger the configured limits.
- [x] Reject spoofed, malformed, oversized and excessive image uploads;
      accept valid images and preserve the selected-thumbnail invariant.
- [x] Admin can manage categories/products/options, hide referenced
      catalog entries, change password, and change shop name/logo/ship fee.
- [x] Desktop/mobile shopping and admin layouts remain usable with
      loading, empty, error and success states.
- [x] Typecheck, appropriate linting and required behavior tests pass;
      build both applications and run the resulting production build.
- [x] Rebuilding/restarting preserves MongoDB data and uploaded images.
- [x] README explains setup, environment values, safe seed/reset commands,
      tests, production build/start and the frontend-to-database request
      flow. Demo data is repeatable and kept separate from real orders.

## First delivery milestone

Run the full application and its production build locally with about ten
demo products and one privately provisioned admin. Online hosting, payment
gateways, carrier integrations, automatic email/SMS and customer accounts
remain outside this milestone. Deployment-specific HTTPS configuration
must be completed and checked before public exposure.

## Security references

- [Express production security](https://expressjs.com/en/advanced/best-practice-security/)
- [Express session configuration](https://expressjs.com/en/resources/middleware/session/)
- [OWASP password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- [OWASP session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- [OWASP CSRF prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)
- [OWASP file uploads](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html)
- [OWASP NoSQL security](https://cheatsheetseries.owasp.org/cheatsheets/NoSQL_Security_Cheat_Sheet.html)

## Integration evidence / final gate verified

The checked cases above correspond to actual API/browser scenarios and executed commands in [docs/handover.md](../../docs/handover.md). Initial isolated acceptance at4014/3014 and post-review verification at4015/3015 are retained separately. Independent Standards/Spec review and all findings are resolved; final canonical4000build/3000smoke, data/media/credential preservation and worktree cleanup passed. Ticket14 is resolved with every criterion checked.


## Final delivery — 2026-12-06

Final verification 2026-12-06: source fixes f2497f3 integrated by c3bea2c; actual API87/87 and compiled production Chrome84/84 (42 desktop/42 mobile), typecheck/lint and both builds pass. Canonical production build explicitly targets API4000; npm.cmd run test:production passes real Express/Next SSR, proxy, Mantine styles and Chrome hydration at3000/4000. Actual private-value scan passes188 source files/43 browser assets. Read-only delivered HTTP verifies8 published Products at limit20/total8/totalPages1,16 WebP responses and anonymous admin401. Exact original record/media/owner-credential digests remain unchanged:10Products,0Orders,settings1,Admin1,20media files. All 15 temporary feature worktrees are deregistered and their source/dependencies removed. Windows retains 1 empty locked directories (01-project-foundation); they contain no files or Git metadata. No unrelated process was terminated.
