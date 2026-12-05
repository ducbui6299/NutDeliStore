# Protected order fulfillment

Ticket11 adds admin list, immutable detail and the COD forward workflow on the existing orders area. All routes mount after shared requireAdmin, inheriting authenticated reads, session-bound CSRF/trusted-origin mutations and no-store responses.

GET /api/admin/orders accepts only scalar page/limit (default50, cap100, maximum offset1,000,000). The Mongo aggregate sorts createdAt/_id descending, then facets the bounded positive summary projection and count from the same input. Summary fields are id, code, createdAt, recipientName, grandTotal and status. GET /api/admin/orders/:id separately returns the purchased recipient, full address/note, shop name, lines, modes/preparation estimates and amounts. DTOs explicitly omit purchase retry/capability hashes and stock accounting. Product and Order identities remain strict24hex; stored variant identities remain untouched.

PATCH /api/admin/orders/:id/status accepts exactly expectedStatus/status. The service allows pending→confirmed→shipping→completed only. A Mongo findOneAndUpdate predicate includes the expected persisted source status, so repeated, stale and concurrent commands cannot advance twice. Only status/updatedAt change. Completed means successful delivery and COD collected; no online payment or carrier integration is implied. Successful commands emit order ID/from/to audit metadata without recipient data or secrets.

The Mantine /admin/orders screen uses bounded URL pages and shared list controls. Pages over20 rows use TableVirtuoso with stable Order keys and a keyboard-focusable scroller. Detail requests use the abort/stale-response resource helper; modal selection and action/focus restoration use Order IDs. Short/zero/beyond-end pages render normally, with retry for list/detail errors. Closing detail restores the initiating row when mounted, otherwise the results region. Mutations cannot be closed midway; a conflict offers a fresh detail read.

## Ticket12 extension

Forward progress never changes inventory. Keep stockTrackedQuantity private and immutable, together with original stable Product/variant identity. Cancellation/received-return must use repository.transaction, pass its session to every participating read/write, CAS the allowed persisted source and restore only the original stockTrackedQuantity within that transaction. Update retained inventoryBalance even if current variant is hidden/pre-order, increment Product revision, support multiple variants of the same Product, and preserve durable checkout retry fields. Do not reuse the forward-only advance operation for restocking or spread raw OrderDocument into a DTO. Terminal completed cannot be cancelled or returned in the MVP.

Evidence and exact commands are recorded in ticket11; ticket14 owns the final combined production regression/restart delivery check.
