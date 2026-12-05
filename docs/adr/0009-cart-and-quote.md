# Guest cart and authoritative quotes

Ticket 09 adds a browser guest Cart and a read-only quote application service. Cart selection never reserves or deducts inventory. Checkout belongs to ticket 10.

## Public boundary and limits

POST `/api/cart/quote` accepts only `{lines: [{productId, variantId, quantity}]}`. Product IDs are lowercase 24-character ObjectId strings and variant IDs are lowercase 24- or 32-character stable identities (24-character ObjectIds are produced by the existing admin catalog; ticket10 repaired the earlier 32-only integration mismatch without changing identities). The cart has 1–50 distinct variants; quantity is a numeric safe integer from 1 through 1,000. Unknown keys, supplied prices/totals, repeated variants, malformed IDs and invalid quantities return HTTP400. Catalog unit prices and the current flat fee are integer VND from zero through 1,000,000,000. Every multiplication, subtotal and final sum must be a safe integer; the bounded cart cannot exceed 50,000,000,000,000 VND before shipping.

The quote repository reads only the selected published Products, bounded to 50, with a positive projection. The service rechecks active variants and sufficient in-stock balance and calls settingsService.getPublic() for the current fee/name. A missing Product, hidden/inactive variant or insufficient inventory produces HTTP409 with `issues` keyed by productId/variantId and actionable Vietnamese messages. Missing settings returns HTTP503 instead of assuming a fee. No writes occur. The public DTO never contains numeric stock, private inventory, revisions, authentication or session data.

The success DTO `CartQuote` includes canonical sorted line snapshots (identities, quantity, current names/labels, unitPrice, lineTotal, mode and pre-order preparationEstimate), shopName, subtotal, one shippingFee, grandTotal, deliveryTogether and fingerprint. Mixed carts receive the same one flat fee and a delivered-together notice.

## Checkout handoff

`quoteService(repository, settings).quote(input, session?)` accepts an optional MongoDB ClientSession. The Product repository and settings repository receive that same session; reads are awaited sequentially so ticket 10 can reuse it within its checkout transaction. HTTP callers cannot choose a session. This service does not implement an order transaction or perform stock writes.

The SHA256 fingerprint hashes a fixed canonical representation of each line's Product ID, variant ID, quantity, unit price, mode and preparation estimate, plus shippingFee. Canonical ordering makes input line order irrelevant. Generated timestamps, random quote IDs, names and current inventory counts are excluded. Individual economic fields matter: a higher line price plus a lower shipping fee changes the fingerprint even if grandTotal stays equal. Preparation/mode changes also change it. Inventory can decline while remaining sufficient without changing the economic agreement.

The fingerprint is a comparison value, not an authorization token, reservation or signed price guarantee. Ticket 10 must reconstruct the quote from the browser's selected IDs/quantities within the order transaction and compare its economic fingerprint against the accepted quote. Client amounts or a submitted fingerprint never become stored authoritative amounts. Changed economics require explicit customer confirmation in that ticket. Store the newly accepted server snapshots, and follow ADR0004's conditional inventory/revision protocol for deductions.

## Browser behavior

CartProvider preserves versioned localStorage under `nutdeli.cart.v1`: selection IDs/quantities and bounded display snapshots originally provided by backend Product/quote DTOs. Saved money is only provisional display data. The quote request sends only identities and quantities. Malformed, oversized, duplicate or out-of-bounds stored data resets the cart with visible feedback; denied storage leaves an in-memory cart with a persistence warning. Old unavailable lines remain editable/removable and can be removed together after line errors.

The product detail requires an explicit offered available radio selection before adding. Quantity controls are bounded integer inputs. Cart rendering immediately recomputes provisional sums from display snapshots; a successful backend quote replaces those snapshots with current prices/modes/estimates. Current totals have their own confirmed display and never reuse another selection's result. Quote effects depend on canonical identity/quantity JSON and an explicit refresh counter, not display snapshots, preventing a price-update request loop. Each request has an AbortController, an active lifetime guard for both success and failure, and a selection-key display guard. Superseded responses cannot restore an older quantity or quote. ShopBrand still uses database settings, and the Cart route remains editable if settings loading fails.

## Evidence

See ticket 09 for exact executed commands/results. Tests at the approved real HTTP/MongoDB and desktop/mobile Chrome seams cover persistence, mixed/current quotes, money tampering, unavailable options, corrupted browser state and a delayed older real API response. Fixtures use the isolated cart test suite, never development data.
