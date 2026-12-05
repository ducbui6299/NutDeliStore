# 12: Hủy đơn, nhận hoàn hàng và cộng trả tồn đúng một lần

**What to build:** Quản trị viên hủy đơn trước khi giao hoặc ghi nhận hàng đã thực nhận lại sau giao thất bại; tồn kho của các dòng đủ điều kiện được cộng trả chính xác một lần.

**Blocked by:** [11: Admin xem và xử lý đơn đến hoàn tất](11-admin-order-progress.md)

**Status:** resolved

**Spec:** [NutDeli MVP](../spec.md)

**User stories:** 40, 41, 42.

## Acceptance criteria

- [x] Admin có hành động Hủy ở các trạng thái trước Đang giao; không cho hủy đơn đã giao đi hoặc đã kết thúc.
- [x] Từ Đang giao, admin ghi nhận Đã hoàn hàng chỉ khi xác nhận đã thực nhận lại hàng; đổi trả sau Hoàn tất nằm ngoài phạm vi.
- [x] Cập nhật trạng thái và hoàn tồn nhất quán, theo số lượng và chế độ bán đã lưu trên từng dòng đơn; các dòng Pre-order không làm thay đổi tồn.
- [x] Sửa/ẩn sản phẩm hoặc đổi chế độ quy cách sau khi đặt không làm mất lịch sử hoặc khiến phép hoàn tồn dùng sai chế độ hiện tại.
- [x] Request lặp, retry hoặc đồng thời không hoàn tồn hai lần; trạng thái kết thúc không bị phát lại để nhận thêm tồn.
- [x] UI hiển thị rõ tác động và kết quả; mọi mutation kiểm tra quyền admin, CSRF/origin và trạng thái nguồn trên backend.
- [x] Kiểm thử API/browser cho hủy ở từng trạng thái được phép, nhận hoàn hàng, giỏ hỗn hợp, sửa catalog, thao tác đồng thời/lặp và rollback khi lỗi.

## Verification

Kiểm thử hành vi tại các điểm API với MongoDB test riêng và trình duyệt đã duyệt trong spec, theo phạm vi của ticket. Đối chiếu bằng kết quả quan sát qua giao diện/API; không viết test chỉ lặp lại cách triển khai. Ticket cuối bổ sung smoke test production build và nghiệm thu toàn hệ thống.


## Answer

Implemented ticket 12 on feat/12-cancel-and-return from integration 806ef394. The protected existing status endpoint supports pending/confirmed cancellation and shipping-only physically received returns. Mantine confirmation modals explain stock effects, reset the physical checkbox to false on every opening, and retain stable Order selection/focus and conflict reload behavior. No new status, post-completion return, snapshot, deduplication or receipt-capability change was introduced.

The service conditionally transitions the persisted source and restores every positive immutable stockTrackedQuantity in one MongoDB transaction, using the same session and sequential awaits for all participating operations. Stable24/32hex variant identities work across hidden/inactive/pre-order catalog changes. Original pre-orders never restore inventory. Product balance and revision use guarded $inc; a missing identity, unsafe quantity/balance, bound conflict or storage failure aborts all state and credits. A fractional-balance red test exposed MongoDB $mod coercion, so projected same-session reads explicitly validate safe integers before writing.

Executed evidence (isolated returns DB/media, API4012/web3012; API/browser sequential):
- npm.cmd ci --prefer-offline: 383 packages installed; audit reported 0 vulnerabilities.
- Initial HTTP red: actual mixed checkout succeeded; cancellation returned400 instead of200. Green targeted suite: node --import tsx --env-file=.env.test --test --test-concurrency=1 tests/api/order-returns.test.ts — 12/12 passed.
- npm.cmd run test:api — 84/84 passed. Checks include pending/confirmed cancel; forbidden/terminal edges; absent/false/nonboolean physical confirmation; repeated and concurrent credits; cancel-vs-ship and return-vs-completed races; hidden/inactive mode changes; original pre-order exclusion; retained-balance mode reversal; same-Product multi-variant restoration; missing second identity, stock-bound, malformed-number and injected storage-failure rollback; repair/retry; stale catalog form; authentication/CSRF/origin/strict keys. State and balances are asserted through admin APIs.
- Browser red reached the actual admin-created Product/variant/gallery/publish → customer mixed checkout flow and failed at the absent Hủy đơn action. After implementation: npm.cmd run test:browser -- tests/browser/order-returns.test.ts --project=desktop --grep 'cancels pending' — 1/1 passed.
- npm.cmd run typecheck and npm.cmd run lint —passed.
- API_INTERNAL_URL=http://127.0.0.1:4012 with npm.cmd run build —API TypeScript and Next production builds passed.
- TEST_PRODUCTION=true with npm.cmd run test:browser -- tests/browser/admin-orders.test.ts tests/browser/checkout.test.ts tests/browser/order-returns.test.ts —20 passed; 2 stale-conflict cases initially failed due to an ambiguous alert locator (mixed-delivery notice plus conflict feedback). Only the test locator changed. TEST_PRODUCTION=true with npm.cmd run test:browser -- tests/browser/order-returns.test.ts --grep 'Stale cancellation' — 2/2 passed on desktop/mobile. All 22 relevant production cases therefore passed across these runs; this is not a claim of a single22/22 run.
- Production tests started the compiled API, exercised actual MongoDB/admin/customer flows and shut down their owned servers. Return cases verify both allowed cancellations, physical checkbox default/reset/disabled behavior, success feedback, restored admin-visible balances, private Vietnamese receipt statuses, stale conflict reload, focus and hydration/browser errors. Existing virtual Order list and checkout retry/receipt regressions passed.
- Self-check of the ticket diff: transaction session/sequential writes, source CAS, bounds, immutable snapshots, strict body validation, Mantine confirmations and scoped changes reviewed. Independent formal Standards/Spec review and final integration/restart acceptance remain ticket14.

See docs/adr/0012-cancel-and-return.md and README for the contract and reproduction commands. No unresolved ticket 12 limitation. Worktree retained for merger/root cleanup; integration itself is not merged by this implementer.
