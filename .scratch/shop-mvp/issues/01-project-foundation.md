# 01: Nền tảng chạy local và trang chủ đọc cấu hình từ database

**What to build:** Chủ shop chạy được NutDeli trên máy Windows: trang chủ lấy tên shop từ MongoDB thông qua Express và hiển thị bằng Next.js. Đây là lát cắt chạy thật đầu tiên để các chức năng sau phát triển tiếp.

**Blocked by:** None (can start immediately).

**Status:** resolved

**Spec:** [NutDeli MVP](../spec.md)

**User stories:** 47, 48, 54.

## Acceptance criteria

- [x] Trang chủ tiếng Việt gọi API thật và hiển thị tên shop lấy từ cấu hình trong MongoDB; không chỉ dùng dữ liệu giả ở frontend.
- [x] Thiết lập Git baseline, hai ứng dụng TypeScript và các lệnh chạy/build riêng; chọn phiên bản stable tương thích, tận dụng công cụ đã cài và ưu tiên chạy local miễn phí.
- [x] Thiết lập Mantine Core/Hooks/Form, CSS Modules và theme xanh/kem dùng chung cho storefront/admin. Chọn bản stable tương thích Next.js/React, khóa dependency và ghi hướng dẫn sử dụng; kiểm tra styles, SSR và hydration.
- [x] Ghi rõ quy ước dùng Mantine Carousel/Embla khi làm gallery và react-virtuoso cho bảng admin lớn; frontend không dùng virtualization để thay thế phân trang BE hoặc tải toàn bộ collection.
- [x] Thiết lập quy ước phân trang dùng page/limit: page bắt đầu từ 1, mặc định storefront 24/admin 50, tối đa 100 bản ghi/request. Bỏ qua limit dùng mặc định hữu hạn; giá trị tường minh không hợp lệ, kể cả 0, phải bị từ chối thay vì truy vấn không giới hạn.
- [x] Hợp đồng danh sách trả items/page/limit/total/totalPages; limit chỉ là trần. Quy ước cho phép 10 kết quả khi limit 20, dữ liệu rỗng, trang cuối thiếu và trang hợp lệ vượt cuối; các ticket danh sách triển khai và kiểm thử riêng theo hợp đồng chung.
- [x] Kiểm tra kết nối, quyền truy cập và cấu hình MongoDB hỗ trợ transaction; có cơ sở dữ liệu NutDeli/test riêng. Nếu cần, dùng instance dự án riêng thay vì sửa service hoặc dữ liệu dùng chung.
- [x] Cấu hình môi trường được kiểm tra khi khởi động; tài liệu mẫu chỉ chứa placeholder. Mật khẩu, session secret và thông tin kết nối không bị đưa vào Git, browser bundle hoặc log.
- [x] Trang chủ có trạng thái tải/lỗi phù hợp; public API chỉ trả cấu hình được phép công khai, không lộ thông tin kết nối hoặc stack trace.
- [x] Chạy được typecheck/lint và smoke test qua HTTP API, trình duyệt với dữ liệu thật. Có hướng dẫn tối thiểu để chạy trên PowerShell và giải thích luồng UI → API → MongoDB.

## Verification

Kiểm thử hành vi tại các điểm API với MongoDB test riêng và trình duyệt đã duyệt trong spec, theo phạm vi của ticket. Đối chiếu bằng kết quả quan sát qua giao diện/API; không viết test chỉ lặp lại cách triển khai. Ticket cuối bổ sung smoke test production build và nghiệm thu toàn hệ thống.

## Answer

Implemented npm workspaces for the Next.js and Express TypeScript applications plus browser-safe contracts. The Vietnamese Mantine homepage reads the real MongoDB shop settings through the API, includes loading/retry states, and renders database branding in SSR without hydration errors. Dependencies are exactly pinned and the shared UI, page/limit and API-extension conventions are documented in README.md.

Project MongoDB is a separate authenticated replica set on loopback27018; the shared service27017 was not changed. Canonical ignored runtime storage survives worktree removal. Local setup generates private owner/app/test identities, app/test access is scoped, and db:test-env creates isolated feature databases/users/media and configurable test ports. No credentials or connection strings are committed.

## Verification evidence

- Applied the installed TDD and implement-spec instructions. HTTP tracer first failed with404 before the settings implementation, then passed against real test MongoDB. Browser smoke detected the missing favicon404; adding the app icon removed browser console errors.
- npm.cmd run db:verify — passed: authenticated connectivity, denied anonymous/cross-database access, replica-set transaction commit and rollback.
- npm.cmd run db:setup repeated — passed while preserving private configuration and existing project data.
- npm.cmd run db:test-env -- foundation 4001 3001 — provisioned the dedicated nutdeli_test_foundation suite.
- npm.cmd run test:api —1/1 passed through HTTP with the real isolated test database; public response allowlists fields and emits security headers.
- npm.cmd run test:browser —4/4 passed (desktop + mobile Chrome): initial SSR database name, changed database branding on reload, cream styles, no overflow/hydration/console errors, and safe missing-settings retry feedback.
- npm.cmd run typecheck — passed for both apps, contracts, test/tool TypeScript.
- npm.cmd run lint — passed with ESLint10, TypeScript and compatible React Hooks checks.
- npm.cmd run build — both Express TypeScript and Next16.5 production builds passed.
- npm.cmd run test:production — built API and Next server ran successfully against the real development settings; verified HTTP, Chrome SSR/hydration, Mantine styling and same-origin /api proxy. This foundation smoke does not claim later admin/order/upload acceptance.
- Startup with empty SESSION_SECRET was rejected with exit1 and the field name only; no database URI appeared in output.
- git diff --check — passed.

Full MVP acceptance in acceptance.md remains pending subsequent feature tickets.
