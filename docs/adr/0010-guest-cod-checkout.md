# Atomic guest COD checkout and private receipts

Ticket 10 reuses ADR0009's server quote within an order transaction. It adds no customer account, payment gateway or admin order workflow.

## HTTP contract

POST `/api/orders` accepts only `{lines,recipient,acceptedFingerprint,attemptKey,receiptSecret}`. Lines reuse the strict quote contract: 1–50 distinct stable variant IDs, quantity 1–1,000, Product IDs lowercase24hex. Variant IDs accept lowercase24hex (actual existing admin-generated ObjectIds) or lowercase32hex (existing Cart/public fixtures); neither representation is converted or regenerated. Admin variant PATCH uses this variant-specific validator while Product/Category IDs remain24hex. This repairs the integration mismatch discovered by the actual admin-created Product → gallery → publication → quote → checkout tracer; earlier ADR0009's32hex-only claim did not match catalog creation.

Recipient writable fields are `name,phone,address,note`. Name is trimmed2–100 characters, no line breaks; phone accepts Vietnamese mobile format `0[35789]` +8digits or `+84[35789]` +8digits, allowing display separators before normalization; full address is10–500 characters; optional note defaults to empty and is at most1,000 characters. Control characters are rejected except ordinary multiline address/note whitespace. Unknown/internal keys, client money, duplicate variants, invalid IDs/quantities and malformed values are400. Both independent purchase tokens and acceptedFingerprint are lowercase64hex.

Success is201 `{code}`; an authenticated retry of the same canonical purchase is200 with the original code. QUOTE_CHANGED409 includes the current CartQuote for explicit customer acceptance. Unavailable variants use ADR0009's keyed issues. A changed request/capability under an existing attempt key returns a generic409 with no code or receipt data.

## Transaction and inventory

The repository precreates unique attemptKey/code indexes outside transactions. The application uses `withTransaction`, primary reads, snapshot read concern and majority write concern. Every duplicate lookup, quote Product/settings read, stock deduction and Order insertion inside the callback receives the same session and is awaited sequentially. Stable Order identity/code/timestamps are generated before the retriable callback. No HTTP responses, audit events or external effects occur inside it.

The current authoritative quote fingerprint must exactly match acceptedFingerprint. The server stores its own newly read names, labels, quantities, prices, sale modes, preparation estimates, shopName and flat shippingFee. Comparing economic fields detects offsetting price/fee changes even when grandTotal is equal. A mixed order keeps one fee and deliveryTogether. Names and stock availability do not themselves change the economic fingerprint.

Each stock-tracked line conditionally matches the published Product and its stable active in-stock variant with sufficient inventoryBalance, decrements that balance with `$inc`, and increments Product revision in the same write. There is no reused stale Product-revision predicate between different variants of the same Product; MongoDB transaction write conflicts guard concurrent changes. Any failure rolls all writes back. Pre-order never deducts its retained inventory. Immutable lines add internal `stockTrackedQuantity` (original in-stock quantity or0) for later fulfillment/returns. Ticket11/12 must restore from this snapshot, preserve identity/mode-independent balances and participate in Product revision. Receipt DTOs omit internal accounting and retry fields.

## Durable retry and receipt privacy

The browser generates two independent random256-bit Web Crypto values: attemptKey and receiptSecret. Before POST it persists the complete canonical request including recipient, acceptedFingerprint and both values. An unresolved attempt blocks new repricing/submission and offers a retry using that exact request, including after reload. Changing a cart/recipient never silently reuses a different purchase attempt. A confirmed receipt clears only unchanged purchased cart lines; pending state survives until the persisted receipt can be displayed.

Orders retain unique attemptKey, a SHA256 digest of the canonical business request, and SHA256(receiptSecret), with no TTL that could allow old purchases to duplicate. Duplicate lookup precedes availability and pricing checks, so original retries work after stock reaches zero, products hide or fees change. Digest AND capability hashes must match. A concurrent unique-key loser exits its aborted transaction before checking the committed original.

The confirmation route `/orders/<code>#<receiptSecret>` reads the fragment in its client component and sends only an explicit `X-Receipt-Secret` header to GET `/api/orders/:code`. Code/ObjectId alone, attemptKey alone and wrong/missing receipt capability disclose no recipient data. Capability never grants admin authorization. API and frontend receipt responses use no-store and no-referrer; capabilities are never placed in API URLs or logged. CORS explicitly allows the receipt header for the configured frontend origin. The UI explains that possession of the private link grants access.

## Evidence and limitations

Final ticket10 evidence: API68/68; checkout development browser8/8; production checkout/cart/storefront/home browser30/30; typecheck/lint/both builds passed. The final API-only malformed-URI correction was rebuilt and exercised through compiled authenticated-DB/runtime HTTP health200/validation400. See ticket10 for exact commands and scope. Tests use the approved real HTTP/Mongo and desktop/mobile Chrome seams; the deterministic post-deduction insertion-failure fixture temporarily adds a unique index only in the isolated test database and removes it in finally. Browser receipt tests disable traces/screenshots/video to avoid storing capability material. Admin order state transitions remain ticket11; stock restoration remains ticket12. This local milestone has no online payment, guest public order search or guest self-service changes.
