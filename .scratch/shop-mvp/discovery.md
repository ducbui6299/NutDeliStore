# NutDeli MVP: discovery

The interview is complete and the owner confirmed the final scope,
security acceptance requirements and test boundaries. These notes preserve
the decisions; `spec.md` is the synthesized implementation specification.
Implementation and test execution are pending.

## Confirmed requirements

- One personal shop selling nuts and related foods, including granola.
- Initial shop name: NutDeli. Shop name and logo must be editable in admin,
  rather than fixed in application code. The owner will upload a logo later.
- Physical products, customers in Vietnam, prices in VND.
- Customers can browse product lists and product details, search and filter,
  use a cart, and place orders without an account.
- Each product belongs to one admin-managed category. Support name search,
  category and price-range filters, newest-first and ascending/descending
  price sorting. Use the lowest active sale-option price as the product's
  "from" price and price-filter/sort value.
- COD payment.
- Product purchase options are configured by admin. Customers can only
  select options that admin has configured; they cannot enter custom
  packaging or weight. Configure one option list directly per product,
  with admin-defined labels and prices. Reusable global templates and
  multi-axis combinations are outside the MVP.
- Support two fulfillment modes: in-stock and pre-order. In-stock goods
  have numeric stock; pre-order goods are sourced after customers order
  and have no numeric stock. Admin selects the mode per sale option.
  In-stock options at zero stock remain unavailable until admin changes
  availability; they do not automatically become pre-order.
- Allow mixed in-stock/pre-order carts. Deliver the entire order together
  once all items are ready, with one shipping fee.
- Admin supplies an estimated preparation time for each pre-order option.
  Show it before purchase and preserve the agreed text on the order even
  if the product is edited later.
- Deduct numeric stock atomically when an in-stock order is placed,
  never when an item is added to the cart. Restore that stock exactly
  once on eligible cancellation; validate availability on checkout and
  prevent overselling. Pre-order lines do not deduct or restore numeric
  stock.
- Domestic shipping uses an admin-configured flat fee. Carrier booking
  is manual in the MVP.
- Admin manually moves orders through pending confirmation -> confirmed
  -> shipping -> completed. Cancellation is allowed before shipping.
- Completed means successfully delivered and COD collected. For failed
  delivery, admin can mark an order returned only after goods physically
  return to the shop, restoring eligible in-stock quantities exactly once.
  Post-completion customer returns/exchanges are outside the MVP.
- Customers see an order code and summary after placing an order.
  Automatic SMS/email is outside the MVP.
- Checkout collects recipient name, phone, full address and an optional
  note. Preserve the cart across reloads in the same browser.
- One admin account for managing products and orders.
- Admin logs in with a username and password; a setup/seed command creates
  the initial account. Support password change and a documented local
  reset command. Public registration and email recovery are outside the MVP.
- Admin can create, edit and hide products and sale options, manage
  categories, update orders and edit shop settings. Preserve order item
  names, selected options, prices, fulfillment modes and preparation
  promises when catalog entries change. Hide referenced entries rather
  than removing order history.
- The owner explicitly requires a properly secured admin area. Protect
  server APIs and data access as well as the frontend admin pages.
- Vietnamese interface, mobile-friendly, clean and modern, emphasizing
  product photography and an easy purchase flow.
- Product listings show a product thumbnail.
- Product detail pages show an image gallery with swipe navigation,
  limited to five images total, including the thumbnail.
- Admin selects exactly one gallery image as the thumbnail using radio
  controls. Default to the first image. Admin can add, remove and reorder
  gallery images.
- Admin uploads JPEG/PNG/WebP images, up to 5 MB each, to persistent local
  storage served by the API outside generated build output. Published
  products require one to five images. When deleting a thumbnail, select
  the first remaining image. Apply equivalent safe-upload rules to logos.
- Ingredients, weight, storage information and other food details belong
  in one product description, rather than separate structured fields.
- The description is multiline plain text in one field.
- Use familiar ecommerce interactions, inspired by marketplaces such as
  Shopee, with a smaller feature scope.
- Use a green/cream palette. Storefront pages: homepage with a short brand
  introduction, catalog/search/filter area, product details, cart, checkout
  and order confirmation. Admin uses a simple sidebar for catalog, orders
  and settings. Shop name and logo remain configurable.
- Seed approximately ten sample products for learning and demonstration.
- First delivery milestone: run the full application locally, create a
  production build, and verify that build locally. Online deployment is
  a later milestone.

## Learning goals and technology constraints

- The owner specializes in frontend development and wants to understand
  the complete development flow across frontend, backend, and database.
- Prefer modern, useful, maintainable technologies that build on
  TypeScript and React experience. The approved stack is Next.js for the
  frontend, Express for a separate REST API, and local MongoDB, all
  application code in TypeScript.
- Prioritize meaningful fullstack learning and solo operation.
- Explain request handling, validation, business rules, persistence, and
  responses as concrete flows during implementation.
- Prioritize existing local installations and zero-cost local operation.
  Use the existing MongoDB installation; a paid hosted database service
  is not required for the local milestone.

## Implementation verification still required

- Verify local MongoDB connectivity and transaction setup before relying
  on them during implementation. Select compatible stable library releases
  when preparing the build.

## Interview response convention

When responding to an interview round, the owner accepts the proposed
answers they do not explicitly change. Apply this convention when a reply
arrives; do not treat silence or elapsed time as an answer. This is an
interview preference, not blanket approval for unrelated actions.

## Pricing (confirmed)

The frontend immediately displays estimated subtotals from the latest
server-provided prices and quantities. The backend returns an authoritative
quote and recalculates prices, shipping and totals when creating an order.
Stored order amounts always come from backend calculations. If prices
change, update the displayed quote and require customer confirmation
before placing the order.

## Local environment checked

- Node.js 24.11.0, npm 11.6.1 and Git are installed.
- MongoDB 8.2.2 is installed and its Windows service is running, listening
  on localhost port 27017. App connectivity, authentication and replica-set
  configuration have not been verified.
- No PostgreSQL, MySQL or Docker installation was found in the targeted
  PATH, installed-app, installation-root and service checks.
- No application dependencies or application code exist in this project yet.
- No software was installed or database/service configuration changed
  during this inspection.

## Architecture (confirmed)

Use Next.js + React + TypeScript for the frontend, a separate Express +
TypeScript REST API, and MongoDB Community locally with the official
Node.js driver. Organize the API into HTTP handlers/controllers,
application services and database access. Keep both applications in
one repository and provide separate development/build entry points.

The rationale and alternatives are recorded in
`docs/adr/0001-local-typescript-fullstack.md`.

Before implementation relies on multi-document MongoDB transactions,
verify a suitable local replica-set setup. Do not infer transaction
support merely from a running standalone MongoDB service or change
existing shared database configuration without checking its use.

## Final acceptance review

The owner accepted Q21-Q24, explicitly required admin security, and then
accepted Q25 and the final acceptance review. Security details, duplicate
submission behavior, private confirmation access, public test boundaries
and production-build evidence in `acceptance.md` are approved requirements.
They do not represent completed implementation or passed tests.

## Documentation

- Domain vocabulary: `GLOSSARY.md` at the project root.
- Record qualifying architecture decisions under `docs/adr/` once agreed.
- Synthesized specification: `spec.md`, marked `ready-for-agent` in the
  configured Local Markdown tracker.
- Fourteen dependency-ordered tickets have been published under `issues/`.
  Keep their IDs and valid blocking edges during the UI revision below.

## UI and list-performance revision

The owner explicitly requested a focused UI-library decision and research
on react-window/react-virtuoso, keeping the business rules and the approved
Next.js + Express + MongoDB architecture. All application work remains
unstarted.

Confirmed additional requirement: execute name search, filtering, sorting
and pagination on the backend. The frontend sends query/page parameters
and displays the returned bounded result set; it must not fetch the entire
catalog or treat frontend filtering of one page as a full search result.

Research notes:

- [UI library research](ui-library-research.md)
- [List performance research](list-performance-research.md)

Approved UI and list decisions (Q26-Q27):

- Q26: use Mantine Core/Hooks/Form and shared CSS Modules/theme for both
  storefront and admin; add its compatible Carousel/Embla when needed.
- Q27: numbered backend pages with confirmed defaults of 24 storefront
  Products and 50 admin rows, maximum 100 records per request. Use
  react-virtuoso for larger admin tables and ordinary bounded storefront
  grids initially. Virtualization is separate from backend query paging.
- Keep query/page state in the URL, reset to page one when criteria
  change, reject invalid bounds and disregard stale frontend responses.

The owner's reply amended Q27 and accepted the other proposals according
to the agreed interview convention. Defaults are confirmed, not provisional.
Every list request must have a finite backend limit, maximum 100. Use page
and limit as the query contract; missing limit selects the default and
invalid explicit values (including zero) are rejected rather than becoming
an unbounded MongoDB limit.

Limit is a maximum: page 1/limit 20 with 10 matches returns success with
10 items, total 10 and totalPages 1. Empty results, short last pages and
valid pages beyond the end are normal, with safe pagination/virtualization
empty states. Return items/page/limit/total/totalPages consistently.

Focused updates: spec/acceptance and tickets
01 (shared UI/paging conventions), 04 (admin Product list), 07 (storefront
list), 08 (backend discovery/paging), 11 (admin Order list) and 14
(integration/performance checks). Other tickets inherit the shared UI
conventions; ticket numbering and blocking edges remain unchanged.

The decision and tradeoffs are recorded in
`docs/adr/0002-mantine-and-bounded-lists.md`. Selection is approved;
application implementation and runtime checks remain pending.

Research did not install packages or benchmark the application. Verify
selected stable releases and actual SSR/hydration/browser behavior when
implementing the foundation and list features.
