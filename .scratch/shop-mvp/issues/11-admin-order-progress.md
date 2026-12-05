# 11: Admin xem và xử lý đơn đến hoàn tất

**What to build:** Quản trị viên xem danh sách và chi tiết đơn, kiểm tra người nhận/các dòng hàng và cập nhật quá trình xác nhận, giao hàng, hoàn tất COD qua giao diện admin.

**Blocked by:** [10: Đặt đơn COD, bảo toàn tồn và xác nhận riêng tư](10-guest-cod-checkout.md)

**Status:** ready-for-agent

**Spec:** [NutDeli MVP](../spec.md)

**User stories:** 38, 39, 53.

## Acceptance criteria

- [ ] Admin đọc được danh sách và chi tiết đơn với mã, thời gian, người nhận, các dòng snapshot, tổng tiền và trạng thái; có trạng thái tải/rỗng/lỗi.
- [ ] Danh sách đơn dùng Mantine, page/limit do BE thực hiện, mặc định 50/tối đa 100; trả metadata theo cùng truy vấn có quyền. Chỉ tải trường tóm tắt cho list, lấy chi tiết đơn khi cần và không lấy toàn bộ lịch sử về FE.
- [ ] React-virtuoso phục vụ bảng lớn; hành động và focus theo ID, hoạt động đúng khi đổi trang hoặc tái sử dụng dòng. Dữ liệu ít hơn limit và 0 dòng không gây lỗi đo/render hoặc vòng lặp tải.
- [ ] Limit là trần; 10 đơn với limit 20 trả thành công 10 dòng, total 10/totalPages 1. Missing limit dùng mặc định hữu hạn; 0/âm/số lẻ/vượt 100 hoặc giá trị sai bị từ chối, trang cuối thiếu/trang hợp lệ vượt cuối được xử lý bình thường.
- [ ] UI/API hỗ trợ Chờ xác nhận → Đã xác nhận → Đang giao → Hoàn tất; Hoàn tất thể hiện giao thành công và đã thu COD.
- [ ] Backend chỉ chấp nhận chuyển trạng thái hợp lệ dựa trên trạng thái hiện tại, kể cả khi nhiều request cập nhật cùng lúc; không cho client tự gán trường nội bộ tùy ý.
- [ ] Toàn bộ API đọc/cập nhật đơn kiểm tra quyền admin; mutation kiểm tra CSRF/origin, phản hồi nhạy cảm không cache công khai.
- [ ] Snapshot tên, option, tiền, chế độ bán và thời gian chuẩn bị của đơn không đổi sau khi admin sửa/ẩn catalog.
- [ ] Ghi sự kiện quản trị phù hợp mà không log đầy đủ địa chỉ, cookie hoặc token.
- [ ] Kiểm thử API/browser cho xem danh sách/chi tiết, luồng hoàn tất COD, truy cập vô danh, mutation thiếu CSRF và chuyển trạng thái sai/trùng.
- [ ] Kiểm thử cap/default/limit không hợp lệ, metadata không lộ dữ liệu khi thiếu quyền, nhiều trang, dữ liệu ngắn/rỗng và chọn đúng đơn sau cuộn virtualized table; không tạo phụ thuộc vào ticket tìm kiếm storefront.

## Verification

Kiểm thử hành vi tại các điểm API với MongoDB test riêng và trình duyệt đã duyệt trong spec, theo phạm vi của ticket. Đối chiếu bằng kết quả quan sát qua giao diện/API; không viết test chỉ lặp lại cách triển khai. Ticket cuối bổ sung smoke test production build và nghiệm thu toàn hệ thống.

