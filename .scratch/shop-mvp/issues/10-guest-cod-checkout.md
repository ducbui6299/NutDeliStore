# 10: Đặt đơn COD, bảo toàn tồn và xác nhận riêng tư

**What to build:** Khách đặt đơn COD không cần tài khoản, nhận mã đơn và trang xác nhận riêng tư. Đơn Có sẵn, Pre-order hoặc hỗn hợp được lưu chính xác, không bán vượt tồn hoặc tạo trùng khi gửi lại.

**Blocked by:** [09: Giỏ hàng bền qua reload và báo giá từ backend](09-cart-and-quote.md)

**Status:** ready-for-agent

**Spec:** [NutDeli MVP](../spec.md)

**User stories:** 16, 17, 18, 19, 20, 21, 22, 42, 43.

## Acceptance criteria

- [ ] Checkout nhận tên người nhận, điện thoại, địa chỉ đầy đủ và ghi chú tùy chọn; FE/BE phản hồi validation rõ và chỉ nhận quy cách còn được phép mua.
- [ ] Tạo được đơn Có sẵn, Pre-order và hỗn hợp; một phí ship, giao chung; snapshot lưu tên/option, số lượng, giá, chế độ bán và thời gian chuẩn bị đã xác nhận.
- [ ] Backend tính lại báo giá tại thời điểm đặt; giá/phí thay đổi yêu cầu khách xác nhận báo giá mới, không âm thầm tạo đơn với số tiền khác.
- [ ] Tạo đơn và trừ tồn của mọi dòng Có sẵn trong transaction; cập nhật có điều kiện để không bán vượt tồn. Pre-order không trừ tồn; lỗi làm rollback toàn bộ.
- [ ] Cùng một lần mua được gửi lặp hoặc đồng thời chỉ tạo một đơn và trừ tồn một lần, kể cả khi client mất phản hồi rồi retry; thay đổi giỏ bắt đầu lần mua mới.
- [ ] Khách thấy mã đơn và xác nhận riêng tư bằng quyền truy cập không thể suy ra từ mã dễ đoán. Thiếu/sai quyền không trả dữ liệu người nhận; quyền này không dùng được cho API admin.
- [ ] Đơn mới ở trạng thái Chờ xác nhận; dữ liệu xác nhận là dữ liệu đã lưu từ backend và không đổi khi sửa catalog về sau.
- [ ] Kiểm thử API/browser cho ba loại giỏ, tiền giả/giá đổi, input sai, privacy, retry đồng thời, mua các đơn vị cuối, transaction lỗi và lịch sử snapshot.

## Verification

Kiểm thử hành vi tại các điểm API với MongoDB test riêng và trình duyệt đã duyệt trong spec, theo phạm vi của ticket. Đối chiếu bằng kết quả quan sát qua giao diện/API; không viết test chỉ lặp lại cách triển khai. Ticket cuối bổ sung smoke test production build và nghiệm thu toàn hệ thống.

