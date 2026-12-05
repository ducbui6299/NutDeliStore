# 02: Đăng nhập, đăng xuất và bảo vệ khu vực admin

**What to build:** Quản trị viên đăng nhập bằng tài khoản được cấp riêng, vào khu vực admin và đăng xuất. Phiên làm việc và quyền quản trị được thực thi tại backend để các chức năng quản trị tiếp theo dùng chung.

**Blocked by:** [01: Nền tảng chạy local và trang chủ đọc cấu hình từ database](01-project-foundation.md)

**Status:** resolved

**Spec:** [NutDeli MVP](../spec.md)

**User stories:** 23, 24, 25, 28, 45.

## Acceptance criteria

- [x] Có lệnh provision một tài khoản admin từ thông tin được cung cấp riêng; lưu mật khẩu dạng Argon2id, không có tài khoản/mật khẩu mặc định có thể dùng lại hoặc API đăng ký công khai.
- [x] Form đăng nhập, giao diện admin có bảo vệ và thao tác đăng xuất hoạt động với API thật; xử lý rõ trạng thái đang gửi, thất bại và phiên hết hạn.
- [x] Session được lưu phía server trong MongoDB, đổi định danh sau đăng nhập, hết hạn sau 30 phút không hoạt động hoặc 8 giờ tổng cộng; đăng xuất hủy session và cookie.
- [x] Cookie là host-only, HttpOnly, SameSite phù hợp và Secure khi dùng HTTPS. Cấu hình HTTP local chỉ dùng loopback và được ghi rõ.
- [x] Backend có cơ chế kiểm tra quyền dùng chung; endpoint admin không chấp nhận lời gọi vô danh dù người gọi bỏ qua giao diện. Phản hồi nhạy cảm không được cache công khai.
- [x] Thực thi CSRF và kiểm tra origin cho thao tác thay đổi dữ liệu, gồm đăng xuất; chống đăng nhập từ origin không tin cậy. Nếu cần CORS có credentials, chỉ cho phép frontend đã cấu hình.
- [x] Giới hạn thử đăng nhập theo tài khoản/IP và tổng số lần từ IP; ghi rõ ngưỡng, trả lỗi đăng nhập chung và ghi sự kiện không chứa mật khẩu/cookie/token.
- [x] Kiểm thử HTTP và browser xác nhận đăng nhập/đăng xuất, hết hạn, sử dụng lại phiên cũ, gọi API vô danh, thiếu/sai CSRF, origin không hợp lệ và giới hạn đăng nhập.

## Verification

Kiểm thử hành vi tại các điểm API với MongoDB test riêng và trình duyệt đã duyệt trong spec, theo phạm vi của ticket. Đối chiếu bằng kết quả quan sát qua giao diện/API; không viết test chỉ lặp lại cách triển khai. Ticket cuối bổ sung smoke test production build và nghiệm thu toàn hệ thống.

## Answer

Implemented private-file, create-once Admin provisioning with Argon2id (64 MiB, three iterations, one lane), SSR-protected Vietnamese Mantine login/admin/logout screens, and a shared `/api/admin` authorization/CSRF boundary. MongoDB stores keyed opaque-session hashes with 30-minute idle/eight-hour absolute expiry and Admin authVersion. Login rotates sessions; logout revokes every owner session and clears its host-only HttpOnly/SameSite=Lax cookie. HTTPS uses Secure; the documented HTTP exception is loopback-only. All admin responses are no-store. Persistent fixed-window limits permit five failed account/IP attempts and 30 aggregate IP attempts per 15 minutes. Audit output contains event names only.

Verified 2026-12-05 in the isolated `nutdeli_test_auth` database, API4002/web3002:

- `npm.cmd run test:api`: 11/11 pass, including anonymous access across the admin prefix, cookie rotation/replay, logout and concurrent touches, authVersion revocation, both expiration limits before TTL cleanup, hostile/missing origin, missing/wrong/non-ASCII CSRF, both rate limits, successful-login quota release, Secure cookie flags, JSON400/413, and private UTF-8/BOM CLI create-once behavior verified through real HTTP login.
- `npm.cmd run test:browser -- tests/browser/auth.test.ts`: 4/4 pass on desktop/mobile with source servers.
- `API_INTERNAL_URL=http://127.0.0.1:4002 npm.cmd run build`: API and Next production builds pass; `/admin` and `/admin/login` retain SSR.
- `TEST_PRODUCTION=true API_INTERNAL_URL=http://127.0.0.1:4002 npm.cmd run test:browser`: 8/8 pass against `dist/server.js` and `next start`, including Admin pending/invalid credentials/login/logout/expiry, initial server-rendered identity, hydration, responsive layout and existing storefront behavior.
- `npm.cmd run typecheck`, `npm.cmd run lint`, and `git diff --check`: pass.

The canonical local owner was provisioned once from fresh random credentials held only in ignored `D:\DannyStore\.runtime\admin-credentials.json`; no password was printed or committed. README and ADR0003 document provisioning, security policy and the shared middleware/frontend route-group extension points. The shared MongoDB service on27017 was untouched. Password changes/reset and subsequent admin features remain in their own tickets.
