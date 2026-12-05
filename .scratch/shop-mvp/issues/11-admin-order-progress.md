# 11: Admin xem và xử lý đơn đến hoàn tất

**What to build:** Quản trị viên xem danh sách và chi tiết đơn, kiểm tra người nhận/các dòng hàng và cập nhật quá trình xác nhận, giao hàng, hoàn tất COD qua giao diện admin.

**Blocked by:** [10: Đặt đơn COD, bảo toàn tồn và xác nhận riêng tư](10-guest-cod-checkout.md)

**Status:** resolved

**Spec:** [NutDeli MVP](../spec.md)

**User stories:** 38, 39, 53.

## Acceptance criteria

- [x] Admin đọc được danh sách và chi tiết đơn với mã, thời gian, người nhận, các dòng snapshot, tổng tiền và trạng thái; có trạng thái tải/rỗng/lỗi.
- [x] Danh sách đơn dùng Mantine, page/limit do BE thực hiện, mặc định 50/tối đa 100; trả metadata theo cùng truy vấn có quyền. Chỉ tải trường tóm tắt cho list, lấy chi tiết đơn khi cần và không lấy toàn bộ lịch sử về FE.
- [x] React-virtuoso phục vụ bảng lớn; hành động và focus theo ID, hoạt động đúng khi đổi trang hoặc tái sử dụng dòng. Dữ liệu ít hơn limit và 0 dòng không gây lỗi đo/render hoặc vòng lặp tải.
- [x] Limit là trần; 10 đơn với limit 20 trả thành công 10 dòng, total 10/totalPages 1. Missing limit dùng mặc định hữu hạn; 0/âm/số lẻ/vượt 100 hoặc giá trị sai bị từ chối, trang cuối thiếu/trang hợp lệ vượt cuối được xử lý bình thường.
- [x] UI/API hỗ trợ Chờ xác nhận → Đã xác nhận → Đang giao → Hoàn tất; Hoàn tất thể hiện giao thành công và đã thu COD.
- [x] Backend chỉ chấp nhận chuyển trạng thái hợp lệ dựa trên trạng thái hiện tại, kể cả khi nhiều request cập nhật cùng lúc; không cho client tự gán trường nội bộ tùy ý.
- [x] Toàn bộ API đọc/cập nhật đơn kiểm tra quyền admin; mutation kiểm tra CSRF/origin, phản hồi nhạy cảm không cache công khai.
- [x] Snapshot tên, option, tiền, chế độ bán và thời gian chuẩn bị của đơn không đổi sau khi admin sửa/ẩn catalog.
- [x] Ghi sự kiện quản trị phù hợp mà không log đầy đủ địa chỉ, cookie hoặc token.
- [x] Kiểm thử API/browser cho xem danh sách/chi tiết, luồng hoàn tất COD, truy cập vô danh, mutation thiếu CSRF và chuyển trạng thái sai/trùng.
- [x] Kiểm thử cap/default/limit không hợp lệ, metadata không lộ dữ liệu khi thiếu quyền, nhiều trang, dữ liệu ngắn/rỗng và chọn đúng đơn sau cuộn virtualized table; không tạo phụ thuộc vào ticket tìm kiếm storefront.

## Verification

Kiểm thử hành vi tại các điểm API với MongoDB test riêng và trình duyệt đã duyệt trong spec, theo phạm vi của ticket. Đối chiếu bằng kết quả quan sát qua giao diện/API; không viết test chỉ lặp lại cách triển khai. Ticket cuối bổ sung smoke test production build và nghiệm thu toàn hệ thống.

## Answer

Đã thêm danh sách/chi tiết đơn riêng trong admin, DTO tóm tắt có projection dương và phân trang MongoDB có giới hạn, Modal Mantine hiển thị toàn bộ snapshot, và luồng COD Chờ xác nhận → Đã xác nhận → Đang giao → Hoàn tất/đã thu COD. Bảng trên20 dòng dùng TableVirtuoso, key/hành động/focus theo Order ID; URL giữ page/limit, request cũ bị hủy/bỏ qua, dữ liệu ngắn/rỗng/vượt cuối bình thường. Chuyển trạng thái dùng CAS nguồn hiện tại, chỉ ghi status/updatedAt; quyền/CSRF/origin/no-store dùng middleware chung. Audit thành công chỉ có event/Order ID/from/to. Receipt/admin detail giữ bí mật retry/capability và không trả stockTrackedQuantity/inventoryBalance.

Bằng chứng thực tế tại HTTP/MongoDB test riêng và Chrome desktop/mobile (API4011/web3011):

- Red→green: list HTTP404 trước khi thêm route; detail HTTP404 trước khi thêm detail/CAS; browser thiếu navigation Đơn hàng trước UI. Sau triển khai, luồng admin-created Product/variant24hex → publish → quote → checkout tạo Order thật → xử lý đến completed đạt;4 request giao hàng đồng thời có1 thành công/3 conflict. Sửa tên/ẩn Product và đổi label/giá/mode/preparation của variant vẫn giữ snapshot gốc; tiến trình đơn không thay đổi tồn hiện hành.
- `npm.cmd ci --prefer-offline`:383 packages, audit0 vulnerabilities.
- `node --import tsx --env-file=.env.test --test --test-concurrency=1 tests/api/admin-orders.test.ts tests/api/checkout.test.ts`:15/15 đạt.
- `npm.cmd run test:api`:72/72 đạt. Sau bổ sung assertion catalog mode/price/label và tồn không đổi: `node --import tsx --env-file=.env.test --test tests/api/admin-orders.test.ts`:4/4 đạt.
- `npm.cmd run test:browser -- tests/browser/admin-orders.test.ts`:6/6 development đạt.135 đơn có cùng thời gian kiểm tra tie-breaker, page100/35/vượt cuối, End/Enter/scroll, đúng ID, focus sau lưu/đóng modal/đổi trang;10 đơn/limit20 và0 đơn; lỗi list/retry, loading detail và response selection cũ bị bỏ qua. Không có pageerror/hydration error trong kiểm tra.
- `$env:API_INTERNAL_URL='http://127.0.0.1:4011'; npm.cmd run build`:API + Next production đạt. Lần đầu không đặt biến này bị config chặn đúng yêu cầu loopback; không sửa/bỏ validation.
- `$env:TEST_PRODUCTION='true'; npm.cmd run test:browser -- tests/browser/admin-orders.test.ts tests/browser/checkout.test.ts`:14/14 đạt với API biên dịch/Next production, real MongoDB, desktop/mobile. Bao gồm checkout/receipt regression sau positive line projection. Browser artifacts tắt để tránh lưu thông tin người nhận/capability.
- `npm.cmd run typecheck`, `npm.cmd run lint`:đạt. Server do Playwright sở hữu đã dừng; không còn listener4011/3011.

[ADR0011](../../../docs/adr/0011-admin-order-progress.md) ghi contract và hook ticket12: transaction/CAS + hoàn đúng stockTrackedQuantity gốc, cùng session, giữ retained inventory và tăng Product revision; ticket11 không hoàn tồn. README/map cập nhật. Ticket14 phụ trách independent review hai trục và smoke/restart tổng hợp cuối cùng.
