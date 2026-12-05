# Atomic cancellation and physically received returns

Ticket 12 extends ADR0011's protected status endpoint and existing Mantine order detail. It adds no statuses, post-completion exchange flow, guest cancellation or receipt capability changes.

## Commands and authorization

PATCH /api/admin/orders/:id/status still accepts expectedStatus/status. Cancellation accepts pending or confirmed as its source and cancelled as its target. Returned accepts only shipping plus the explicit JSON boolean physicallyReceived:true. Missing, false, string or numeric physical confirmation is400. Physical confirmation on another command and any unknown key is400. Invalid state edges or a stale persisted source are409; completed, cancelled and returned remain terminal. Shared admin authentication, CSRF, exact trusted origin, uncached responses and safe error handling apply before the router. Audit output contains only Order ID/from/to after success.

The API validates commands rather than accepting arbitrary client state assignment. Private receipts retain their capability/header contract and show Vietnamese terminal status. Purchased recipient, line names, quantities, prices, modes, preparation estimates, totals and retry hashes remain immutable.

## Transaction and stable inventory

The service uses repository.transaction with the existing primary/snapshot/majority settings. The conditional persisted source transition, every Product read and every stock increment share that same MongoDB session. Operations inside the callback are awaited sequentially. The callback has no response, audit or other external effect.

The persisted Order returned by the conditional update supplies the immutable original stockTrackedQuantity and stable Product/variant identity. Zero-tracked original pre-order lines never credit inventory. Positive tracked quantities must be safe integers within the Cart quantity bound and equal their purchased quantity. Product IDs remain strict 24-hex; variant identities accept 24-hex or 32-hex without conversion. Lines are processed in stable identity order.

A projected Product read inside the transaction validates its revision and the retained inventoryBalance as safe integers. This explicit validation matters: a real malformed-balance test found that MongoDB query $mod coerces fractional field values. The conditional update matches the stable identity and observed balance, uses $inc for both inventoryBalance and shared Product revision, and sets updatedAt. It never replaces a computed absolute balance or writes an entire Product. Each line reads within the transaction, so multiple eligible variants of the same Product see prior writes and all restore successfully.

Restoration deliberately ignores current Product visibility, variant active state and sale mode. Old in-stock purchases restore the retained balance while the current pre-order DTO continues to hide numeric stock. New pre-order purchases neither deduct nor restore it. Switching back to in-stock reveals the correct balance. No variant is hard deleted.

A missing identity, invalid balance/revision, or credit above the existing 1,000,000 stock bound returns a clear409 and aborts the entire transaction. No clamp, lost credit or partial terminal state is allowed. The admin can correct the inventory and retry. Unexpected storage failures use the existing safe500 response and also abort everything. Repeated/concurrent terminal commands fail their source predicate; driver transaction retries cannot credit twice. Concurrent forward commands race against the same persisted state.

## User interface

Pending/confirmed details offer Hủy đơn; shipping offers Nhận hoàn hàng beside the existing completion action. Each opens an accessible Mantine confirmation Modal. The text explains original in-stock restoration, the effect of catalog edits and pre-order exclusion. A received-return checkbox starts unchecked every time and the final action stays disabled until checked. Mutations prevent closing while pending, then show a clear success or recoverable conflict message. Existing bounded lists, stable Order selection, virtualization and focus restoration remain in place.

## Verification

See ticket 12 for exact executed commands/results. The real HTTP/Mongo tests observe state and balances through protected admin APIs, including failures after an earlier credit. Missing-identity and temporary unique-index fixtures exist only in the explicitly guarded isolated test database; the unique index is removed in finally. Browser tests disable traces/screenshots/video and create the catalog through actual authenticated category/Product/variant/gallery/publish APIs, then buy mixed goods through the customer UI before cancellation/return. Ticket 14 retains ownership of the independent two-axis review and final integration/restart acceptance.

Executed results: returns HTTP 12/12, complete API 84/84, typecheck/lint and both production builds passed. Production browser coverage passed all 22 relevant desktop/mobile cases across the initial 20-pass run and the 2 corrected-locator reruns, as detailed in ticket 12.
