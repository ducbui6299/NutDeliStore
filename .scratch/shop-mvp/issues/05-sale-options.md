# 05: Admin thiết lập quy cách có sẵn và pre-order

**What to build:** Quản trị viên cấu hình trực tiếp các quy cách bán của từng sản phẩm. Mỗi quy cách có tên, giá và chế độ Có sẵn hoặc Pre-order để khách chỉ mua theo những lựa chọn shop cung cấp.

**Blocked by:** [04: Admin quản lý danh mục và soạn sản phẩm nháp](04-draft-catalog.md)

**Status:** resolved

**Spec:** [NutDeli MVP](../spec.md)

**User stories:** 9, 10, 11, 32, 33, 34.

## Acceptance criteria

- [x] Admin tạo/sửa/ẩn quy cách với nhãn tự đặt và giá VND nguyên trong giới hạn hợp lệ; dữ liệu lưu vào MongoDB và tải lại đúng trên form.
- [x] Mỗi quy cách có một chế độ bán: Có sẵn với tồn kho nguyên không âm; hoặc Pre-order không quản lý số tồn và có thời gian chuẩn bị dự kiến.
- [x] Có sẵn hết tồn được thể hiện là không khả dụng; không tự chuyển sang Pre-order. Chế độ và thời gian chuẩn bị được thể hiện rõ trong phần xem trước.
- [x] Khách không có đường ghi thêm option, tự nhập khối lượng hoặc tự quyết định giá; các endpoint cấu hình chỉ dành cho admin.
- [x] Chuyển chế độ và ẩn option giữ danh tính/thông tin cần thiết cho lịch sử đơn; không xóa mất dữ liệu phục vụ xử lý đơn về sau.
- [x] Không mở rộng thành template dùng chung hoặc nhiều trục lựa chọn; một sản phẩm có một danh sách quy cách theo spec.
- [x] Kiểm thử API/browser việc thêm/sửa/ẩn, giá và tồn sai kiểu/ngoài giới hạn, Pre-order thiếu thời gian chuẩn bị, quyền/CSRF và persistence.

## Verification

Kiểm thử hành vi tại các điểm API với MongoDB test riêng và trình duyệt đã duyệt trong spec, theo phạm vi của ticket. Đối chiếu bằng kết quả quan sát qua giao diện/API; không viết test chỉ lặp lại cách triển khai. Ticket cuối bổ sung smoke test production build và nghiệm thu toàn hệ thống.


## Answer

Implemented the protected Product variant API and a separate Mantine VariantEditor alongside the Product form. Stable IDs survive edits, hiding and mode changes. Pre-order requires an estimate and exposes no numeric stock; the retained internal inventory balance is restored when returning to in-stock without an explicit replacement. Zero-stock options remain in-stock/unavailable. Product revision guards prevent stale forms from overwriting later stock/content/gallery changes. Nullable priceFrom is maintained atomically from every active price, including zero stock. README and ADR0004 document bounds, routes and the required revision protocol for future inventory writers.

Observed red: first HTTP test failed because revision was absent; first browser test failed on the missing Thêm quy cách control. Green evidence (2026-12-05, isolated variants suite, API4005/web3005):

- npm.cmd ci: 378 audited packages, zero vulnerabilities.
- npm.cmd run test:api: 28/28, including five variant HTTP scenarios with real MongoDB, stable identity/persistence, preserved balance, no pre-order stock, exact priceFrom behavior, invalid values, authorization/CSRF/origin, concurrent revision conflicts and stale-after-deduction rejection.
- npm.cmd run test:browser -- tests/browser/variants.test.ts: 2/2 in development (desktop/mobile).
- npm.cmd run typecheck and npm.cmd run lint: passed after resolving test typing/lint issues.
- API_INTERNAL_URL=http://127.0.0.1:4005 npm.cmd run build: both applications built successfully. Runtime import of shared contract bounds also verified with Node.
- TEST_PRODUCTION=true npm.cmd run test:browser: 24/24 against built API and Next, including desktop/mobile variant validation, zero stock, pre-order estimate, hidden-state persistence and stale-form reload recovery; existing catalog/auth/password/home regressions passed.
- git diff --check: clean.

Publication/public catalog and Order writes remain assigned to their existing tickets. Future checkout/return writers must increment the same Product revision; the documented stock-race fixture verifies this contract without implementing Orders here.
