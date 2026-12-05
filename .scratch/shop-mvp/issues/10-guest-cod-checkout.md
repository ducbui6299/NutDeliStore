# 10: Đặt đơn COD, bảo toàn tồn và xác nhận riêng tư

**What to build:** Khách đặt đơn COD không cần tài khoản, nhận mã đơn và trang xác nhận riêng tư. Đơn Có sẵn, Pre-order hoặc hỗn hợp được lưu chính xác, không bán vượt tồn hoặc tạo trùng khi gửi lại.

**Blocked by:** [09: Giỏ hàng bền qua reload và báo giá từ backend](09-cart-and-quote.md)

**Status:** resolved

**Spec:** [NutDeli MVP](../spec.md)

**User stories:** 16, 17, 18, 19, 20, 21, 22, 42, 43.

## Acceptance criteria

- [x] Checkout nhận tên người nhận, điện thoại, địa chỉ đầy đủ và ghi chú tùy chọn; FE/BE phản hồi validation rõ và chỉ nhận quy cách còn được phép mua.
- [x] Tạo được đơn Có sẵn, Pre-order và hỗn hợp; một phí ship, giao chung; snapshot lưu tên/option, số lượng, giá, chế độ bán và thời gian chuẩn bị đã xác nhận.
- [x] Backend tính lại báo giá tại thời điểm đặt; giá/phí thay đổi yêu cầu khách xác nhận báo giá mới, không âm thầm tạo đơn với số tiền khác.
- [x] Tạo đơn và trừ tồn của mọi dòng Có sẵn trong transaction; cập nhật có điều kiện để không bán vượt tồn. Pre-order không trừ tồn; lỗi làm rollback toàn bộ.
- [x] Cùng một lần mua được gửi lặp hoặc đồng thời chỉ tạo một đơn và trừ tồn một lần, kể cả khi client mất phản hồi rồi retry; thay đổi giỏ bắt đầu lần mua mới.
- [x] Khách thấy mã đơn và xác nhận riêng tư bằng quyền truy cập không thể suy ra từ mã dễ đoán. Thiếu/sai quyền không trả dữ liệu người nhận; quyền này không dùng được cho API admin.
- [x] Đơn mới ở trạng thái Chờ xác nhận; dữ liệu xác nhận là dữ liệu đã lưu từ backend và không đổi khi sửa catalog về sau.
- [x] Kiểm thử API/browser cho ba loại giỏ, tiền giả/giá đổi, input sai, privacy, retry đồng thời, mua các đơn vị cuối, transaction lỗi và lịch sử snapshot.

## Verification

Kiểm thử hành vi tại các điểm API với MongoDB test riêng và trình duyệt đã duyệt trong spec, theo phạm vi của ticket. Đối chiếu bằng kết quả quan sát qua giao diện/API; không viết test chỉ lặp lại cách triển khai. Ticket cuối bổ sung smoke test production build và nghiệm thu toàn hệ thống.

## Answer

Implemented guest checkout `/checkout`, POST `/api/orders`, and private receipt `/orders/[code]` / GET `/api/orders/:code`. COD orders preserve immutable line/shop/fee snapshots, start pending, charge one flat fee, and disclose receipts only with a separate header capability transported in the frontend fragment. Strict customer/selection validation rejects client money/internal fields; changed economic fingerprints require explicit acceptance. Transactions use snapshot/majority, one session and sequential operations for quote, conditional stock/revision increments and Order insertion; different variants in the same Product work. Pre-order does not deduct retained inventory.

The browser persists the full canonical request and two independently generated Web Crypto256-bit values before POST. Unknown outcomes and reloads retry the same purchase before repricing. The attempt survives confirmation navigation until receipt retrieval succeeds; confirmed removal preserves separately changed cart selections. Unique retained attempt keys, canonical request digests and hashed receipt secrets prevent duplicate purchases and unauthorized lookup. Original retries return the original Order after stock/catalog/fees change. No admin fulfillment workflow was added.

Integration correction authorized during implementation: actual catalog-created variants have24hex IDs, while09 had validated only32hex synthetic fixture IDs. Quote/browser persistence and the admin variant-specific route validator now accept24 OR32hex without changing identities; Product/Category/ObjectId validators remain strict24hex. A real admin-created Category/Product/two variants/gallery/publication → quote → checkout tracer verifies this and rejects the stale pre-sale admin form afterward. See ADR0009 and ADR0010.

### Executed evidence (2026-12-05)

- TDD HTTP tracer: `node --import tsx --env-file=.env.test --test tests/api/checkout.test.ts` first failed404, then passed201 with same-Product two stock variants plus pre-order, snapshots and private receipt. Malformed percent-encoded receipt tracer separately failed500 before the scoped URIError handler and passed400 afterward.
- Final `npm.cmd run test:api`: **68/68 passed** against the dedicated authenticated MongoDB replica-set suite, including11 checkout cases. Checks include all3 cart types; offsetting price/fee, mode and preparation changes;8 concurrent identical requests; two last-unit buyers; overlapping mixed carts with the losing buyer's private stock retained; post-deduction insertion failure rollback via a suite-only unique index removed in finally; wrong body/capability privacy; original retry after hidden catalog/fee edits; immutable snapshots; actual admin-created variant checkout and stale-form revision protection; malformed URI and input/mass assignment denial.
- Browser TDD: missing checkout link was the initial red. `npm.cmd run test:browser -- tests/browser/checkout.test.ts`: **8/8 development checks passed**, desktop/mobile Chrome. Test timing was corrected to await committed-response failure and completed navigation before reload.
- `$env:TEST_PRODUCTION='true'; npm.cmd run test:browser -- tests/browser/checkout.test.ts tests/browser/cart.test.ts tests/browser/storefront.test.ts tests/browser/home.test.ts`: **30/30 passed** using built frontend/API, desktop/mobile. The8 checkout checks cover mixed/in-stock/pre-order, recipient feedback, one fee/delivery promise, private fragment/header and response headers, explicit equal-total repricing acceptance, immutable receipt reload, and real `route.fetch()`201 commit → response abort → reload → identical body/key/secret retry200. Changed cart survives and its subsequent fresh purchase uses a new key and secret. Checkout traces/screenshots/video are disabled to avoid persisting capabilities.
- `npm.cmd run typecheck` and `npm.cmd run lint`: passed after final code changes.
- `$env:API_INTERNAL_URL='http://127.0.0.1:4010'; npm.cmd run build`: both production outputs passed. The API was rebuilt after the final malformed-URI fix. A compiled-import/authenticated-DB/runtime HTTP smoke then passed health200 and malformed receipt400 with its owned ephemeral server closed in finally.
- Private-value scan of tracked source and built browser assets passed without printing secrets. `git diff --check` passed. Owned browser/API servers stopped; canonical MongoDB/runtime storage preserved.

Scope limitations: admin order listing/transitions remain11, cancellation/return restoration remains12, and full integrated acceptance/review/restart delivery remains14. No unresolved ticket10 blocker.
