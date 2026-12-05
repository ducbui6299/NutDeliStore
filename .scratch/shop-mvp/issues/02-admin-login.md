# 02: Đăng nhập, đăng xuất và bảo vệ khu vực admin

**What to build:** Quản trị viên đăng nhập bằng tài khoản được cấp riêng, vào khu vực admin và đăng xuất. Phiên làm việc và quyền quản trị được thực thi tại backend để các chức năng quản trị tiếp theo dùng chung.

**Blocked by:** [01: Nền tảng chạy local và trang chủ đọc cấu hình từ database](01-project-foundation.md)

**Status:** ready-for-agent

**Spec:** [NutDeli MVP](../spec.md)

**User stories:** 23, 24, 25, 28, 45.

## Acceptance criteria

- [ ] Có lệnh provision một tài khoản admin từ thông tin được cung cấp riêng; lưu mật khẩu dạng Argon2id, không có tài khoản/mật khẩu mặc định có thể dùng lại hoặc API đăng ký công khai.
- [ ] Form đăng nhập, giao diện admin có bảo vệ và thao tác đăng xuất hoạt động với API thật; xử lý rõ trạng thái đang gửi, thất bại và phiên hết hạn.
- [ ] Session được lưu phía server trong MongoDB, đổi định danh sau đăng nhập, hết hạn sau 30 phút không hoạt động hoặc 8 giờ tổng cộng; đăng xuất hủy session và cookie.
- [ ] Cookie là host-only, HttpOnly, SameSite phù hợp và Secure khi dùng HTTPS. Cấu hình HTTP local chỉ dùng loopback và được ghi rõ.
- [ ] Backend có cơ chế kiểm tra quyền dùng chung; endpoint admin không chấp nhận lời gọi vô danh dù người gọi bỏ qua giao diện. Phản hồi nhạy cảm không được cache công khai.
- [ ] Thực thi CSRF và kiểm tra origin cho thao tác thay đổi dữ liệu, gồm đăng xuất; chống đăng nhập từ origin không tin cậy. Nếu cần CORS có credentials, chỉ cho phép frontend đã cấu hình.
- [ ] Giới hạn thử đăng nhập theo tài khoản/IP và tổng số lần từ IP; ghi rõ ngưỡng, trả lỗi đăng nhập chung và ghi sự kiện không chứa mật khẩu/cookie/token.
- [ ] Kiểm thử HTTP và browser xác nhận đăng nhập/đăng xuất, hết hạn, sử dụng lại phiên cũ, gọi API vô danh, thiếu/sai CSRF, origin không hợp lệ và giới hạn đăng nhập.

## Verification

Kiểm thử hành vi tại các điểm API với MongoDB test riêng và trình duyệt đã duyệt trong spec, theo phạm vi của ticket. Đối chiếu bằng kết quả quan sát qua giao diện/API; không viết test chỉ lặp lại cách triển khai. Ticket cuối bổ sung smoke test production build và nghiệm thu toàn hệ thống.

