# 09: Giỏ hàng bền qua reload và báo giá từ backend

**What to build:** Khách thêm quy cách vào giỏ, sửa số lượng hoặc xóa dòng, giữ giỏ sau reload và nhận báo giá chính xác từ backend trong khi giao diện vẫn cập nhật tạm tính tức thì.

**Blocked by:** [07: Công khai sản phẩm và xem chi tiết trên storefront](07-publish-and-browse.md)

**Status:** resolved

**Spec:** [NutDeli MVP](../spec.md)

**User stories:** 12, 13, 14, 15, 16.

## Acceptance criteria

- [x] Khách thêm option đã chọn từ trang sản phẩm, thay đổi số lượng nguyên dương hoặc xóa dòng; giỏ giữ được trong cùng trình duyệt qua reload.
- [x] Thêm hoặc sửa giỏ không giữ/trừ tồn kho; giỏ xử lý dữ liệu cũ hoặc option không còn tồn tại/đang bán bằng phản hồi rõ.
- [x] FE tính tạm tính ngay từ giá BE cung cấp; API báo giá tự tính giá dòng, subtotal, phí ship và tổng VND từ dữ liệu hiện tại của shop.
- [x] Backend không tin số tiền do client gửi; các giá trị số lượng, giá trị tổng và định danh đều được kiểm tra, không cho số âm hoặc ngoài giới hạn.
- [x] Thông tin Có sẵn/Pre-order và thời gian chuẩn bị hiển thị trong giỏ; giỏ hỗn hợp có một phí ship và thông báo giao chung khi đủ hàng.
- [x] Khi giá/phí hoặc khả dụng thay đổi, UI trình báo giá mới hoặc lỗi theo dòng để khách xử lý; báo giá được dùng làm cơ sở xác nhận khi đặt ở ticket 10.
- [x] Kiểm thử API/browser cho thêm/sửa/xóa/reload, tạm tính và báo giá độc lập, tổng giả từ client, dữ liệu sai và option bị ẩn/hết hàng.

## Verification

Kiểm thử hành vi tại các điểm API với MongoDB test riêng và trình duyệt đã duyệt trong spec, theo phạm vi của ticket. Đối chiếu bằng kết quả quan sát qua giao diện/API; không viết test chỉ lặp lại cách triển khai. Ticket cuối bổ sung smoke test production build và nghiệm thu toàn hệ thống.

## Answer

Implemented the persisted guest Cart, selected-variant add/quantity controls, `/cart`, public `POST /api/cart/quote`, strict bounded validation and current server calculations. Browser estimates use display snapshots; requests contain only IDs/quantities. Invalid saved data resets with feedback, unavailable lines are actionable/removable, and mixed carts show preparation estimates and one-fee delivered-together feedback. Quote requests abort/ignore superseded success/error results without a snapshot/effect feedback loop. No inventory writes/reservations or checkout submission were added.

The quote service and both Product/settings reads accept an optional MongoDB ClientSession for ticket10. Canonical economic fingerprints include individual prices, modes, preparation estimates and the shipping fee, so offsetting changes still differ. See [ADR0009](../../../docs/adr/0009-cart-and-quote.md) and shared CartQuote contracts for that handoff.

Actual evidence (isolated cart suite, API4009/web3009; Chrome desktop/mobile):

- `npm.cmd ci --prefer-offline`: succeeded, 383 packages, zero audit vulnerabilities.
- First real HTTP tracer: missing quote endpoint failed404; implemented server quote then passed. A later duplicate variant under a different Product failed409 vs expected400; strict duplicate-variant validation made it pass.
- First browser tracer: add control absent (red); selected-variant add, immediate estimate, current total, change/reload/remove then passed.
- `node_modules/.bin/tsx.cmd --env-file=.env.test --test tests/api/cart.test.ts`: **6/6**, covering mixed totals/one fee, no reservation (another buyer can quote all inventory), current catalog/settings, canonical identity, offsetting price/fee and estimate changes, private inventory projection, money tampering, unknown keys, invalid IDs/quantities/cart bounds, duplicates, hidden/inactive/insufficient selections and missing settings.
- `npm.cmd run test:browser -- tests/browser/cart.test.ts`: **10/10** development, desktop/mobile. Corrupt storage, old unavailable line clearing, insufficient-stock correction, preparation/mixed/current fee and price, and a held older actual API quote were verified. The delayed-response scenario also observed bounded requests rather than a reprice feedback loop.
- Before integrating08, production cart/home/storefront browser regression: **22/22**.
- Merged integration tip `3cf17acca7253c85f172475426fd72887efdab81` into this feature branch (merge `bd1dfb7`), preserving08 search/category URL criteria, paging and SSR plus settings branding.
- After that merge, `npm.cmd run test:api`: **57/57** across the complete API suite.
- `npm.cmd run typecheck`, `npm.cmd run lint`: passed after the merge.
- `$env:API_INTERNAL_URL='http://127.0.0.1:4009'; npm.cmd run build`: both API and Next production builds passed after the merge.
- Final post-merge production run: `$env:TEST_PRODUCTION='true'; npm.cmd run test:browser -- tests/browser/cart.test.ts tests/browser/discovery.test.ts tests/browser/home.test.ts tests/browser/storefront.test.ts`: **28/28** (desktop/mobile), including cart,08 criteria/paging/stale responses, branding, gallery/selection and existing publication journeys.
- `git diff --check`: clean. Playwright stopped its owned API/web servers; no listeners remained on3009/4009. The worktree and persistent runtime were retained. Checkout confirmation/order creation and final integration review remain assigned to10/14.
