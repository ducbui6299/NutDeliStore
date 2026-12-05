# 03: Đổi và reset mật khẩu, thu hồi phiên cũ

**What to build:** Quản trị viên đổi mật khẩu trên giao diện; chủ shop có thể reset mật khẩu bằng lệnh local khi mất quyền truy cập. Mọi phiên cũ bị thu hồi sau khi mật khẩu thay đổi.

**Blocked by:** [02: Đăng nhập, đăng xuất và bảo vệ khu vực admin](02-admin-login.md)

**Status:** resolved

**Spec:** [NutDeli MVP](../spec.md)

**User stories:** 26, 27.

## Acceptance criteria

- [x] Form đổi mật khẩu yêu cầu mật khẩu hiện tại, kiểm tra dữ liệu ở backend và hiển thị phản hồi phù hợp.
- [x] Đổi mật khẩu thành công lưu hash mới, thu hồi toàn bộ phiên và đưa người dùng về trạng thái cần đăng nhập lại.
- [x] Lệnh reset local có hướng dẫn, cập nhật mật khẩu an toàn và thu hồi toàn bộ phiên; không in mật khẩu hoặc thông tin bí mật vào log.
- [x] Đăng nhập bằng mật khẩu cũ thất bại, mật khẩu mới thành công; cookie từ các phiên trước không còn truy cập được API quản trị.
- [x] Provision/seed thông thường không tự ghi đè mật khẩu admin đang có; reset phải là thao tác riêng có chủ đích.
- [x] Kiểm thử HTTP và browser cho đổi mật khẩu, mật khẩu hiện tại sai, thiếu quyền/CSRF và phát lại session trước khi đổi/reset.

## Verification

Kiểm thử hành vi tại các điểm API với MongoDB test riêng và trình duyệt đã duyệt trong spec, theo phạm vi của ticket. Đối chiếu bằng kết quả quan sát qua giao diện/API; không viết test chỉ lặp lại cách triển khai. Ticket cuối bổ sung smoke test production build và nghiệm thu toàn hệ thống.


## Answer

Implemented `POST /api/admin/password` behind the shared authorization/CSRF middleware, a protected Mantine password form at `/admin/password`, and the deliberate private-file `admin:reset-password` CLI. Both password operations atomically replace the Argon2id hash and increment the captured `authVersion`, revoke all previous sessions, and require login again. Concurrent password changes cannot overwrite newer credentials. The CLI validates the existing owner, never creates/renames an account and emits fixed secret-free status text. README documents recovery, environment targeting and separate private reset files; the canonical owner's private file was never read or changed.

TDD evidence (isolated `password` suite, API4003/web3003): the first HTTP test failed404 before the endpoint existed, the reset CLI test failed because the command did not exist, and the first browser test failed because the password navigation/form did not exist. These cases now pass. Browser selectors were corrected for Mantine required markers and Next's route announcer; no API response was mocked.

Verification on 2026-12-05:

- `npm.cmd ci`: 374 packages installed, audit0 vulnerabilities.
- `npm.cmd run test:api`: 15/15 passed against the isolated real MongoDB/HTTP boundary, including old/new passwords, two previous sessions, wrong current password, strict input validation, anonymous access, missing/hostile CSRF, private reset/provision preservation and concurrent password changes.
- `npm.cmd run test:browser -- tests/browser/password.test.ts`: 4/4 desktop/mobile change/reset flows passed in development mode before final regression.
- `npm.cmd run typecheck`: passed.
- `npm.cmd run lint`: passed.
- `$env:API_INTERNAL_URL='http://127.0.0.1:4003'; npm.cmd run build`: API and Next production builds passed; `/admin/password` is server-rendered behind the protected layout.
- `$env:TEST_PRODUCTION='true'; npm.cmd run test:browser`: 12/12 passed against the actual production API/Next servers in Chrome desktop/mobile, including the final password CSRF case, old-cookie replay, local recovery, existing login/logout/expiry and homepage regression flows.
- `git diff --check`: passed.

Scope limitation: local milestone only; these tests do not establish public HTTPS deployment or a complete security audit. No development owner reset or data deletion occurred.