# 12: Hủy đơn, nhận hoàn hàng và cộng trả tồn đúng một lần

**What to build:** Quản trị viên hủy đơn trước khi giao hoặc ghi nhận hàng đã thực nhận lại sau giao thất bại; tồn kho của các dòng đủ điều kiện được cộng trả chính xác một lần.

**Blocked by:** [11: Admin xem và xử lý đơn đến hoàn tất](11-admin-order-progress.md)

**Status:** ready-for-agent

**Spec:** [NutDeli MVP](../spec.md)

**User stories:** 40, 41, 42.

## Acceptance criteria

- [ ] Admin có hành động Hủy ở các trạng thái trước Đang giao; không cho hủy đơn đã giao đi hoặc đã kết thúc.
- [ ] Từ Đang giao, admin ghi nhận Đã hoàn hàng chỉ khi xác nhận đã thực nhận lại hàng; đổi trả sau Hoàn tất nằm ngoài phạm vi.
- [ ] Cập nhật trạng thái và hoàn tồn nhất quán, theo số lượng và chế độ bán đã lưu trên từng dòng đơn; các dòng Pre-order không làm thay đổi tồn.
- [ ] Sửa/ẩn sản phẩm hoặc đổi chế độ quy cách sau khi đặt không làm mất lịch sử hoặc khiến phép hoàn tồn dùng sai chế độ hiện tại.
- [ ] Request lặp, retry hoặc đồng thời không hoàn tồn hai lần; trạng thái kết thúc không bị phát lại để nhận thêm tồn.
- [ ] UI hiển thị rõ tác động và kết quả; mọi mutation kiểm tra quyền admin, CSRF/origin và trạng thái nguồn trên backend.
- [ ] Kiểm thử API/browser cho hủy ở từng trạng thái được phép, nhận hoàn hàng, giỏ hỗn hợp, sửa catalog, thao tác đồng thời/lặp và rollback khi lỗi.

## Verification

Kiểm thử hành vi tại các điểm API với MongoDB test riêng và trình duyệt đã duyệt trong spec, theo phạm vi của ticket. Đối chiếu bằng kết quả quan sát qua giao diện/API; không viết test chỉ lặp lại cách triển khai. Ticket cuối bổ sung smoke test production build và nghiệm thu toàn hệ thống.

