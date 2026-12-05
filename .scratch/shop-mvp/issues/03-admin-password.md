# 03: Đổi và reset mật khẩu, thu hồi phiên cũ

**What to build:** Quản trị viên đổi mật khẩu trên giao diện; chủ shop có thể reset mật khẩu bằng lệnh local khi mất quyền truy cập. Mọi phiên cũ bị thu hồi sau khi mật khẩu thay đổi.

**Blocked by:** [02: Đăng nhập, đăng xuất và bảo vệ khu vực admin](02-admin-login.md)

**Status:** ready-for-agent

**Spec:** [NutDeli MVP](../spec.md)

**User stories:** 26, 27.

## Acceptance criteria

- [ ] Form đổi mật khẩu yêu cầu mật khẩu hiện tại, kiểm tra dữ liệu ở backend và hiển thị phản hồi phù hợp.
- [ ] Đổi mật khẩu thành công lưu hash mới, thu hồi toàn bộ phiên và đưa người dùng về trạng thái cần đăng nhập lại.
- [ ] Lệnh reset local có hướng dẫn, cập nhật mật khẩu an toàn và thu hồi toàn bộ phiên; không in mật khẩu hoặc thông tin bí mật vào log.
- [ ] Đăng nhập bằng mật khẩu cũ thất bại, mật khẩu mới thành công; cookie từ các phiên trước không còn truy cập được API quản trị.
- [ ] Provision/seed thông thường không tự ghi đè mật khẩu admin đang có; reset phải là thao tác riêng có chủ đích.
- [ ] Kiểm thử HTTP và browser cho đổi mật khẩu, mật khẩu hiện tại sai, thiếu quyền/CSRF và phát lại session trước khi đổi/reset.

## Verification

Kiểm thử hành vi tại các điểm API với MongoDB test riêng và trình duyệt đã duyệt trong spec, theo phạm vi của ticket. Đối chiếu bằng kết quả quan sát qua giao diện/API; không viết test chỉ lặp lại cách triển khai. Ticket cuối bổ sung smoke test production build và nghiệm thu toàn hệ thống.

