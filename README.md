# NutDeli

Vietnamese shop foundation: Next.js App Router → Express REST API → authenticated local MongoDB replica set. Tickets 01–02 deliver the database-backed homepage and secure admin access; catalog and checkout follow in the dependency-ordered tickets under .scratch/shop-mvp/issues/.

## Windows prerequisites and setup

Use Node.js 24.11+ (24.x), npm 11, Git and MongoDB Community 8.2. The installed executable defaults to C:/Program Files/MongoDB/Server/8.2/bin/mongod.exe; set MONGOD_PATH privately if it lives elsewhere. Chrome is used for browser checks (Playwright channel chrome).

Run from the repository/worktree root in PowerShell:

```powershell
npm.cmd ci
npm.cmd run db:setup
npm.cmd run db:verify
npm.cmd run seed:settings
```

Use npm.cmd because this machine's PowerShell policy blocks npm.ps1. db:setup creates the project's own loopback MongoDB process on port 27018, replica set nutdeli-local, and separate nutdeli/nutdeli_test databases. It never changes the shared MongoDB service on 27017. An occupied project port causes a failure rather than terminating an unknown process.

Persistent database files, the replica-set keyfile and private owner credentials live under the canonical Git repository's .runtime/mongo/ (D:/DannyStore/.runtime/mongo here), outside temporary worktrees. Uploaded media is reserved under canonical .runtime/uploads/, outside build output and the webroot. db:stop stops only the project instance; db:start restarts it with existing data. Never delete the runtime directory to resolve an ordinary build or test problem. Back up database data and media together before deliberate data maintenance. Do not copy private runtime files into Git or share them in logs.

The first setup creates ignored .env, .env.test and apps/web/.env.local files with random private credentials. Repeating setup preserves both data and existing environment files; another worktree can run setup to create its missing environment files using the same isolated project instance. The application has readWrite permission only on nutdeli; its test identity has readWrite only on its designated test database. The owner identity is used exclusively by local setup/stop/test-provisioning commands. db:verify checks authentication, denied anonymous/cross-database access, and real transaction commit/rollback.

seed:settings inserts the initial shop configuration only if absent. It never resets an existing shop name, shipping fee, orders or other data. There are no reusable default admin credentials. Use the private admin provisioning command below. Password changes and deliberate local reset are documented below; catalog/demo seed commands belong to later tickets.

## Environment

The committed .env.example files contain placeholders only. Never expose database credentials or SESSION_SECRET through NEXT_PUBLIC_ variables. API startup validates required values and prints field names rather than invalid secret values.

| Variable         | Purpose                                                                               |
| ---------------- | ------------------------------------------------------------------------------------- |
| MONGODB_URI      | Authenticated replica-set connection, kept on the API side                            |
| MONGODB_DB       | Isolated database named nutdeli or nutdeli_*                                          |
| API_PORT         | Loopback Express port; local application default 4000                                 |
| WEB_ORIGIN       | Exact trusted frontend origin; default http://127.0.0.1:3000                          |
| SESSION_SECRET   | Random private value of at least 32 characters; keys opaque session/rate-limit hashes |
| COOKIE_SECURE    | true under HTTPS; false allowed only with a loopback frontend origin                  |
| UPLOAD_DIR       | Absolute persistent media directory outside build output                              |
| API_INTERNAL_URL | In apps/web/.env.local: loopback API origin; server-only, also used by the /api proxy |
| TEST_WEB_PORT    | Optional .env.test browser frontend port, default 3001                                |

The HTTP/cookie exception supports this local milestone only. Public access requires HTTPS, secure cookies and deployment-specific checks. CORS is restricted to WEB_ORIGIN; it does not authorize admin operations. Admin requests use the session/CSRF/authorization middleware described below.

## Run and build

Use two terminals at the repository root:

```powershell
npm.cmd run dev:api
```

```powershell
npm.cmd run dev:web
```

Open http://127.0.0.1:3000. The homepage uses the MongoDB shop name and shipping fee; missing/unavailable API data produces Vietnamese retry feedback. Its loading boundary renders a skeleton while the server fetch is pending.

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
```

Both production builds are separate workspaces. Start each in a terminal:

```powershell
npm.cmd run start:api
```

```powershell
npm.cmd run start:web
```

Build and start with the same API_INTERNAL_URL: Next's /api rewrite destination is selected during its build. Database data/media remain outside .next/ and dist/ and survive these commands.

## Verification and isolated feature worktrees

Tests use the approved real HTTP API/MongoDB and browser boundaries. They never drop the development database. Foundation fixtures touch only the test database settings document. API files run sequentially; run API and browser suites sequentially when they share the same suite name. Playwright refuses to reuse a process already on its ports.

```powershell
npm.cmd run db:test-env -- foundation 4001 3001
npm.cmd run test:api
npm.cmd run test:browser
npm.cmd run test:production
```

The last command expects both production builds, seeded development settings, and free ports 3000/4000. It starts and stops its own built servers, exercises real HTTP and Chrome, checks the /api proxy, SSR branding, Mantine styles and hydration. Feature-specific HTTP/browser suites also exercise admin login and logout; this foundation smoke does not yet exercise checkout or uploads.

To exercise the same browser scenarios against production builds with an isolated suite, build using that suite's API origin, then enable production mode. For the auth suite:

```powershell
$env:API_INTERNAL_URL = 'http://127.0.0.1:4002'
npm.cmd run build
$env:TEST_PRODUCTION = 'true'
npm.cmd run test:browser -- tests/browser/auth.test.ts
Remove-Item Env:TEST_PRODUCTION
Remove-Item Env:API_INTERNAL_URL
```

Production mode starts `apps/api/dist/server.js` and `next start`; development mode uses source and `next dev`. Both refuse occupied suite ports and use only the configured suite database.

For parallel feature worktrees, provision a distinct lowercase suite name and pair of ports in each worktree:

```powershell
npm.cmd run db:test-env -- catalog 4103 3103
```

This writes that worktree's ignored .env.test, with a separate scoped database/user named nutdeli_test_catalog, test media at canonical .runtime/test-uploads/catalog, API_PORT=4103, TEST_WEB_PORT=3103 and the corresponding WEB_ORIGIN. Test commands and Playwright consume this configuration automatically. Reuse a suite name only for the same feature; separate worktrees must not share a fixture database. Creating a suite changes no development data. Keep local owner state private; tests use only the suite credentials.

## Private admin setup and authentication

Open `/admin/login` after provisioning. There is no public registration route and no reusable default password.
Create a private UTF-8 JSON file with `username` and `password` fields. Usernames use 3–80 lowercase letters, digits, `.`, `_`, `@`, or `-` (first character alphanumeric); passwords use 12–128 characters. Do not put either a password or session cookie in shell arguments, source files, screenshots, logs or Git. Keep this file under canonical ignored `.runtime/` with private filesystem access.

```powershell
npm.cmd run admin:provision -- --file D:\DannyStore\.runtime\admin-credentials.json
```

Provisioning hashes the password with Argon2id (64 MiB, three iterations, parallelism one), creates the sole owner only once and refuses to overwrite an existing owner. It prints no credentials. The local owner has been provisioned using fresh random credentials in the private file above; open that file locally to retrieve them. Other installations must supply their own private file. Demo/settings seed commands never replace this password. Password changes and deliberate local reset are documented below.

### Change or recover the admin password

After signing in, open **Đổi mật khẩu** at `/admin/password`. Supply the current password and a new password of 12–128 characters, then confirm it. Backend validation rejects wrong current passwords and unexpected fields. Success signs out every session and returns to login with Vietnamese feedback; sign in with the new password.

For deliberate recovery when you cannot sign in, create a separate private UTF-8 JSON file under canonical ignored `.runtime/`, containing the **existing** `username` and a fresh `password` (12–128 characters). Keep private filesystem permissions and never pass the password on the command line. Do not overwrite the original provisioning file as part of an automated test or seed.

```powershell
npm.cmd run admin:reset-password -- --file D:\DannyStore\.runtime\admin-reset.json
```

The reset command uses the current worktree's `.env` database. Confirm that environment targets the intended local shop before running it. It replaces only the existing owner's password, refuses a missing/mismatched owner, revokes all sessions and prints no credentials. It never creates an account or changes its username. If credentials changed concurrently, the command fails safely; rerun it deliberately after checking the result. Delete the recovery file when you no longer need it; the original private provisioning file retains its original contents and may no longer contain the active password.

Both operations atomically replace the Argon2id hash and increment `authVersion`, then remove sessions. An in-flight password change must still match the version whose password it verified; an older change cannot overwrite a concurrent reset. A late login keeps its captured version and fails authorization after revocation. Provisioning and normal seeds remain separate from reset and preserve existing credentials.

`POST /api/admin/login` requires the exact configured Origin (or a trusted Referer when Origin is absent), JSON Content-Type and `X-CSRF-Token: login`. This custom-header plus trusted-origin protocol prevents login CSRF without creating anonymous sessions. Successful login rotates any presented session, returns `{admin:{username},csrfToken}` and sets an opaque random cookie. `GET /api/admin/session` validates the current Admin and returns the same browser-safe session shape. `POST /api/admin/logout` requires the returned session-bound `X-CSRF-Token` and trusted Origin/Referer, revokes every session for the single owner, and clears the cookie.

MongoDB stores only keyed hashes of session cookie values, with Admin identity, captured `authVersion`, random CSRF token and timestamps. Every protected request enforces 30-minute idle and eight-hour absolute expiry and checks the current Admin version; Mongo TTL indexes only clean up expired rows. Session touches update existing rows only, so concurrent requests cannot recreate a logged-out session. Logout increments `authVersion` before deleting sessions; a late login retains the version of the password it verified and cannot bypass revocation. Password reset/change implementations must increment that same version atomically with the new hash.

The host-only `nutdeli_admin_<database>` cookie has Path `/`, HttpOnly and SameSite=Lax; HTTPS requires Secure. HTTP cookies are allowed only with an HTTP loopback frontend origin. Database-specific names keep development and isolated test cookies separate despite cookies having no port isolation. All `/api/admin/*` responses use `Cache-Control: no-store`, including errors. CORS permits only the configured frontend origin with credentials; authorization still runs on the API. Forwarding headers are untrusted: the local API intentionally does not enable Express `trust proxy`.

Login limits are persistent atomic MongoDB counters in fixed 15-minute windows: five failed attempts per normalized account/IP pair, and 30 aggregate attempts per actual connection IP across all usernames. The next attempt receives HTTP429 and Retry-After900. Successful logins release their account reservation but still count toward the aggregate IP cap. Failures use the same response for unknown usernames and wrong passwords; absent accounts still perform Argon2 verification. Audit output contains event names only, never submitted identities, passwords, cookies, session/CSRF values or request bodies.

For subsequent admin features, mount business routes after `app.use("/api/admin", auth.requireAdmin)` and before the final404 handler in `apps/api/src/app.ts`. The middleware authenticates and checks CSRF for mutations before route-specific parsing (including future multipart upload parsing). `response.locals.admin` exposes trusted `{id,username,authVersion}`. Protected frontend routes belong under `app/admin/(protected)/`; the SSR layout checks the real API and provides `useAdminSession()` from `app/admin/admin-frame.tsx` for mutation headers. Sensitive data must still be authorized by the API. Avoid background polling that would keep idle sessions alive.

## A request from UI to database

1. The browser requests /. The async Server Component in apps/web/app/page.tsx calls getPublicSettings in apps/web/lib/settings.ts with no cache and a five-second timeout.
2. That server-only helper sends GET /api/settings to the separate Express process. Browser client requests can use the same-origin /api/* rewrite; browser code never receives a MongoDB connection string.
3. apps/api/src/app.ts handles HTTP, settings/service.ts selects public shop data, and settings/repository.ts queries the shop settings document with the official MongoDB driver.
4. Express returns only shopName, logoUrl and shippingFee. Next renders the returned name in the initial HTML; Mantine hydrates with the shared green/cream theme. Database/API failures return safe feedback without a stack trace.

Keep HTTP handling, domain/application services and database access separate within apps/api/src/<domain>/. Shared browser-safe DTOs live in packages/contracts; private configuration and secrets stay in the API. App construction is createApp(database, {webOrigin, sessionSecret, cookieSecure}); createAdminAuth supplies shared authentication/CSRF middleware for admin routes. MongoDB transactions use the connected MongoClient supplied by database.ts.

## UI and HTTP contracts for subsequent tickets

Use Mantine Core/Hooks/Form 9.9 with the single theme/provider in apps/web/app/. Import global Mantine styles in the root layout, use CSS Modules for page-specific layout, and keep browser interactivity in small client components. The generated apps/web/AGENTS.md points to the installed Next guides; follow those for the actual installed Next release.

The gallery uses @mantine/carousel 9.9 with embla-carousel and embla-carousel-react 8.6 (compatible peer versions), importing its styles once when the gallery is added. Larger admin tables use react-virtuoso 4.18 with bounded server pages; ordinary storefront grids do not need virtualization. Check focus, row actions, short/empty data, styles and hydration when those screens arrive. None of these libraries justify fetching a whole collection.

Every list endpoint must validate page/limit before building a MongoDB query. page is a positive safe integer starting at 1. Missing limit selects 24 storefront/50 admin; explicit limit is an unambiguous integer from 1 through 100. Reject zero, negative, fractional, excessive, nonnumeric, repeated or array/object values with HTTP400 and an ApiError. Never pass limit0 to MongoDB. Bound/validate skip as well. List implementations and their behavior tests belong to their respective feature tickets.

The shared Page<T> contract is {items,page,limit,total,totalPages}. Apply authorization, visibility, search and filters before counting/paging; use deterministic sort plus an ID tie-breaker. A limit is a ceiling: ten matches at page1/limit20 return ten items, total10,totalPages1. No matches return items[],total0,totalPages0. A short final page or positive page beyond the end succeeds, with the requested page and an empty/short items array. Frontend criteria changes reset page1, use URL state and ignore stale responses. Virtualization never replaces these server bounds.

HTTP failures use {error:{code,message}}. Business routes validate allowed keys and input at runtime, never accept raw MongoDB operators, and never return internal exception text. Sensitive admin responses must use no-store. Public settings already use no-store so owner changes appear on reload.

## Versions and sources

Dependencies are pinned exactly in workspace manifests and package-lock.json. Node24 is compatible with [Next's installation requirements](https://nextjs.org/docs/app/getting-started/installation), [Express5](https://expressjs.com/en/starter/installing/) and the [official MongoDB7 driver requirements](https://www.mongodb.com/docs/drivers/node/current/reference/release-notes/). Selected releases: Next16.5.0, React19.3.1, Mantine9.9.0, Express5.3.0 and MongoDB driver7.10.0. Mantine's React peer range accepts this React version; its [App Router guide](https://mantine.dev/guides/next/) informed provider/styles/ColorSchemeScript setup. The [MongoDB keyfile guide](https://www.mongodb.com/docs/manual/tutorial/enforce-keyfile-access-control-in-existing-replica-set/) informed isolated replica-set authentication. ESLint10 uses compatible TypeScript and React Hooks checks directly; Node types are pinned to24.x to match runtime.

## Admin draft catalog

Open `/admin/categories` to create/edit Categories and `/admin/products` to create/edit/hide draft Products. The navigation is available after admin sign-in. Names and the single multiline description are plain text. Saving does not publish a Product. Hiding preserves its identity/content; “Chuyển sang nháp” keeps it private. Public catalog/publication arrives in ticket 07.

Protected routes: `GET/POST /api/admin/categories`, `GET/PATCH /api/admin/categories/:id`, and equivalent `products` routes. Product creation accepts `name,description,categoryId`; patch also accepts draft/hidden `status`. IDs, references, types, lengths and writable keys are checked at runtime. List parameters are `page,limit,q`; Products additionally accept `categoryId,status,sort` (newest/name-asc/name-desc). Both return `items,page,limit,total,totalPages`, default50/cap100, and reject malformed/ambiguous values. Maximum offset is 1,000,000. A limit is a ceiling, including short, empty and beyond-end success pages.

A Product save travels from the Mantine editor through the same-origin API proxy to `catalog/http.ts`, after shared Admin authorization/CSRF checks. The HTTP adapter validates inputs, `catalog/service.ts` verifies the Category reference and selects DTOs, and `catalog/repository.ts` writes MongoDB. Reload retrieves the same persisted ID/content. Larger bounded pages use react-virtuoso; Category form options also use bounded server pages. See [draft catalog decision and extension points](docs/adr/0004-draft-catalog.md) before implementing variants, gallery or public catalog.

Catalog checks use their own provisioned suite (API4004/web3004 in this worktree):

```powershell
npm.cmd run db:test-env -- catalog 4004 3004
node --import tsx --env-file=.env.test --test tests/api/catalog.test.ts
npm.cmd run test:browser -- tests/browser/catalog.test.ts
```

Run API and browser checks sequentially when they share a suite database. These tests never use the development catalog as a disposable fixture.

## Admin sale options

In an existing Product editor, use **Thêm quy cách** to add the shop's label, integer VND price and sale mode. **Hàng có sẵn** has nonnegative integer stock; zero displays **Hết hàng** and remains in-stock. **Hàng đặt trước** requires a preparation estimate and exposes no stock input or numeric stock in its API DTO. **Ẩn** preserves the option identity and history. Switching back to in-stock with blank stock restores its retained inventory balance; enter a value only to deliberately replace it.

Configuration routes are protected POST /api/admin/products/:id/variants and PATCH /api/admin/products/:id/variants/:variantId. Bodies require the current Product revision, label, price, active and mode, with stock for a new in-stock option or preparationEstimate for pre-order. POST returns201 and PATCH200 with the complete updated AdminProduct. A stale revision returns409; **Tải lại quy cách** refreshes before retry. The nullable priceFrom is the lowest price of all active options, including zero-stock options. See ADR0004 for bounds and the mandatory shared revision protocol for future stock/gallery/publication changes.

Feature checks: npx.cmd tsx --env-file=.env.test --test tests/api/variants.test.ts, followed by npm.cmd run test:browser -- tests/browser/variants.test.ts against the isolated suite. Run API and browser sequentially.

## Product gallery administration

Save a draft, then reopen it under `/admin/products` to manage its gallery beside its variants. Choose up to five JPEG, PNG or WebP images, review previews and select **Tải ảnh lên**. Each input is at most 5 MiB, each dimension at most 8192 pixels, total at most 25 million pixels. The server validates signatures and actual decoding, rejects animated/multiple-frame inputs, then stores metadata-free WebP images using generated names. Radio controls select one thumbnail; Lên/Xuống reorder, and deleting the thumbnail chooses the first remaining image. Empty galleries remain valid for drafts. Processing and safe error states retain the selection so you can retry; a concurrent edit asks you to reload the Product.

Gallery uploads use `POST /api/admin/products/:id/gallery` with multipart `revision` and `images`; reorder/removal/thumbnail use `PATCH` with JSON `{revision,imageIds,thumbnailId?}`. Both inherit session, trusted-origin and CSRF checks before multipart parsing. Every constrained edit uses the shared Product revision and returns409 on a stale revision. Retrieval uses the current Product reference at `GET /api/admin/products/:id/gallery/:imageId`; it remains private until ticket07 adds published visibility.

Keep absolute `UPLOAD_DIR` at canonical `.runtime/uploads/` (or the helper-created suite media directory), outside worktrees, build output and webroot. Rebuilds and API restarts preserve these files and MongoDB references. Back up database and media together. Handled processing/CAS failures remove staged files; removed references commit before unlink. An abrupt system failure can leave an unreferenced file because files and MongoDB cannot commit atomically. Never delete runtime media to fix a build. See [controlled media ADR](docs/adr/0006-controlled-product-media.md) for ticket07 publication and ticket13 logo extension points.

Targeted checks: `node --import tsx --env-file=.env.test --test --test-concurrency=1 tests/api/gallery.test.ts` and `npm.cmd run test:browser -- tests/browser/gallery.test.ts`.

## Published storefront

In an existing Product editor, finish the gallery and sale options, then choose **Công khai sản phẩm**. The API requires an existing Category, one to five gallery images with a member thumbnail, and an active valid sale option. A zero-stock active option remains a valid published option and contributes to the from-price while displaying **Hết hàng**. Hiding a Product removes it from public lists, direct detail URLs and image retrieval. Published Products reject removal of their final image or deactivation of their last active option; racing edits use the shared Product revision and ask the admin to reload.

The homepage renders published Products using bounded server pages (default24, maximum100) with numbered URL navigation and safe loading/empty/error feedback. Opening a Product shows its multiline plain-text description, ordered Mantine Carousel gallery and offered sale options. Choose an available option explicitly; **Cập nhật tình trạng** refreshes availability and clears a selected option that is no longer offered. Mobile supports touch swiping and desktop has image-selection controls.

Public routes are GET /api/products?page=1&limit=24, GET /api/products/:id and GET /api/products/:id/gallery/:imageId. Public DTOs include no internal inventory or management fields. Publication is protected POST /api/admin/products/:id/publish with {revision}. The UI action passes through the same-origin proxy to catalog/http.ts, catalogService validates the current Product, and catalogRepository commits the guarded status transition in MongoDB. Gallery retrieval separately checks current visibility and ownership before serving persistent media.

Targeted checks use tests/api/storefront.test.ts and tests/browser/storefront.test.ts with an isolated storefront suite (API4007/web3007). Run API and browser suites sequentially.

## Shop configuration

Open **Cấu hình cửa hàng** at /admin/settings after signing in. Save a name (1–100 characters) and a flat integer VND shipping fee from 0 through 1,000,000,000; zero means free shipping. Upload one JPEG/PNG/WebP logo up to 5 MiB. The API applies the same full decoding, dimension limits, generated filenames and metadata stripping as Product galleries. Failed uploads show safe feedback and preserve the saved logo. Replacing a logo cleans up only the displaced settings-owned asset, preserving Product images. Reload to read the saved values.

GET /api/settings remains public and returns only shopName, logoUrl and shippingFee. The storefront's shared ShopBrand component displays the configured name, with a logo when present. Public logo retrieval checks the current settings reference; replaced/unknown IDs are unavailable. Settings live in MongoDB and processed logos in persistent UPLOAD_DIR, so builds and ordinary server restarts preserve both. Keep database and media together in backups.

For the later Cart/checkout slices, backend quotes read the current flat fee once per complete Order; accepted Orders must copy the name and fee into immutable snapshots. Changing shop configuration never rewrites old Orders. See docs/adr/0013-shop-settings.md for the API and concurrency contract and ticket14's remaining checkout integration checks.

## Public catalog discovery

The storefront controls send URL criteria to GET /api/products: q (literal name substring, maximum 160 characters), categoryId, integer VND minPrice/maxPrice (0..1,000,000,000), and sort (newest/price-asc/price-desc). Filtering and sorting cover all published Products before bounded paging. The minimum active variant price includes zero-stock options. Numbered pages retain criteria; changing criteria resets page 1, cancels superseded requests, and supports retry and clearing filters.

GET /api/categories uses independent bounded search/pages (public default 24, cap 100); the picker requests 20 options per page and a single selected Category when needed. Public Category DTOs contain only id/name. Product summaries keep their existing positive public projection. See [ADR0008](docs/adr/0008-public-catalog-discovery.md) for validation, query indexes, measured executionStats and offset/substring limitations. After preparing isolated discovery fixtures, run node --env-file=.env.test scripts/explain-catalog.mjs for read-only plan observations; never use fixture setup against the development database.

## Guest cart and current quotes

Customers select an offered variant on `/products/<id>` before adding it, then edit `/cart`. The browser preserves selection IDs/quantities and display snapshots in its own localStorage; it shows immediate provisional subtotals while asking `POST /api/cart/quote` for current server amounts. The request contains identities and quantities only. The API route calls `cart/service.ts`, which reads published active variants through `cart/repository.ts` and current settings through the settings service, then returns line snapshots, one fee and integer VND totals. Quoting never reserves stock. See [ADR0009](docs/adr/0009-cart-and-quote.md) for limits, unavailable-line feedback and the transactional quote/fingerprint contract reused by checkout ticket10.

## Guest COD checkout and private confirmation

From `/cart`, choose **Tiến hành đặt hàng** and enter recipient name, Vietnamese mobile number, full address and optional note. Checkout recomputes the accepted server quote in the same MongoDB transaction that deducts all in-stock lines and inserts the pending COD Order. Pre-order lines never deduct inventory; mixed orders are delivered together with one fee. Changed prices, fee, mode or preparation time require explicit acceptance of the updated quote, including offsetting changes with the same grand total.

The browser saves the complete purchase attempt before sending it. If the response is lost, keep the pending purchase and use its retry action, including after reload; it reuses the same request and returns the original Order even after later catalog/fee changes. Cart lines remain until a persisted receipt is confirmed. Avoid clearing browser storage during an unresolved submission. A private confirmation link carries its secret only after `#`; anyone holding that full link can view the receipt. Order code alone cannot read recipient information. There is no public order search or guest cancellation; fulfillment belongs to the admin.

The request travels through `orders/http.ts` validation, `orders/service.ts` quote/idempotency/snapshot rules and `orders/repository.ts` MongoDB session writes. Shared browser-safe DTOs are in packages/contracts. See [ADR0010](docs/adr/0010-guest-cod-checkout.md) for retry/receipt security and ticket11/12 handoff. Variant IDs accept existing24hex and32hex identities consistently; Product/Category IDs remain strict24hex.

Targeted checks use `node --import tsx --env-file=.env.test --test --test-concurrency=1 tests/api/checkout.test.ts` and `npm.cmd run test:browser -- tests/browser/checkout.test.ts` in an isolated checkout suite. Run API and browser tests sequentially when they share that suite. Checkout browser artifacts are disabled so private receipt capabilities are not captured.

## Admin COD fulfillment

Open **Đơn hàng** at `/admin/orders` to view newest Orders in bounded pages (default50, maximum100). Open **Xem** for recipient name, phone, full address/note and the purchased shop/line/price/fee/mode/preparation snapshots. Catalog edits do not rewrite these snapshots. Follow **Xác nhận đơn → Bắt đầu giao hàng → Hoàn tất và đã thu COD**. Completion records successful delivery and collected COD. A repeated or stale command conflicts and offers **Tải lại đơn hàng**.

Authenticated `GET /api/admin/orders?page=1&limit=50` returns only summary fields and page metadata; `GET /api/admin/orders/:id` separately loads details. `PATCH /api/admin/orders/:id/status` accepts forward commands `{expectedStatus,status}` and inherits session, CSRF and trusted-origin checks. MongoDB conditionally matches the persisted source status before updating status/time; immutable purchase/recipient/totals and retry capabilities cannot be mass assigned. Lists/details remain uncached, and successful audit records contain Order ID/from/to only. The UI uses ordinary rows up to20 and virtual rows beyond20, with ID-based selection/focus and abortable detail requests. See [ADR0011](docs/adr/0011-admin-order-progress.md) for the contract and ticket 12 inventory hooks; forward progress never moves stock.

Targeted checks after preparing the isolated orders suite (API4011/web3011):

```powershell
node --import tsx --env-file=.env.test --test --test-concurrency=1 tests/api/admin-orders.test.ts
npm.cmd run test:browser -- tests/browser/admin-orders.test.ts
$env:API_INTERNAL_URL='http://127.0.0.1:4011'
npm.cmd run build
$env:TEST_PRODUCTION='true'
npm.cmd run test:browser -- tests/browser/admin-orders.test.ts tests/browser/checkout.test.ts
```

Run API and browser suites sequentially when sharing the suite database. Order browser artifacts are disabled to avoid retaining recipient/capability material. Cancellation and physically received returns are described below; full delivery review/restart evidence belongs to ticket14.

## Cancellation and physically received returns

Open an Order under /admin/orders. **Hủy đơn** is available only before shipping (Chờ xác nhận or Đã xác nhận). Review the confirmation before committing. From **Đang giao**, choose **Nhận hoàn hàng** only after the shop has physically received the carrier's returned goods; the required checkbox starts unchecked. Completed Orders are terminal and post-completion exchanges are outside this milestone.

Success restores only originally stock-tracked quantities once, including when a Product was hidden or its variant later became inactive/pre-order. Original pre-orders never move stock. The status change and every eligible stock credit commit together. If an identity is missing or a credit would exceed the 1,000,000 stock limit, the API leaves the entire Order and inventory unchanged, explains the conflict and lets the admin correct stock before retrying.

The existing protected PATCH /api/admin/orders/:id/status accepts {expectedStatus,status}; returned additionally requires physicallyReceived:true. The service checks the allowed edge, conditionally transitions the persisted source and restores each immutable stockTrackedQuantity with the same MongoDB transaction session. Product inventoryBalance and revision use $inc, keeping old variant forms stale. See [ADR0012](docs/adr/0012-cancel-and-return.md) for accounting, concurrency and physical-confirmation details.

Ticket 12 verification uses the isolated returns suite (API4012/web3012), with API and browser checks run sequentially:

~~~powershell
node --import tsx --env-file=.env.test --test --test-concurrency=1 tests/api/order-returns.test.ts
npm.cmd run test:api
npm.cmd run typecheck
npm.cmd run lint
$env:API_INTERNAL_URL='http://127.0.0.1:4012'
npm.cmd run build
$env:TEST_PRODUCTION='true'
npm.cmd run test:browser -- tests/browser/admin-orders.test.ts tests/browser/checkout.test.ts tests/browser/order-returns.test.ts
~~~

Return tests include actual admin-created catalog/gallery/publication followed by customer checkout and admin cancellation/physical return on desktop/mobile. They disable browser artifacts to avoid retaining recipient information or private receipt capabilities. Full integration review and canonical delivery acceptance remain ticket14.

Ticket 12 observed results: returns HTTP 12/12, complete API 84/84, typecheck/lint and both builds passed. The combined production command passed 20 cases; two new stale-conflict tests needed a scoped alert locator and then passed 2/2 with the same command limited by --grep 'Stale cancellation'. All 22 relevant desktop/mobile cases passed across those runs.
