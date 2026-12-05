# 01: Nền tảng chạy local và trang chủ đọc cấu hình từ database

**What to build:** Chủ shop chạy được NutDeli trên máy Windows: trang chủ lấy tên shop từ MongoDB thông qua Express và hiển thị bằng Next.js. Đây là lát cắt chạy thật đầu tiên để các chức năng sau phát triển tiếp.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

**Spec:** [NutDeli MVP](../spec.md)

**User stories:** 47, 48, 54.

## Acceptance criteria

- [ ] Trang chủ tiếng Việt gọi API thật và hiển thị tên shop lấy từ cấu hình trong MongoDB; không chỉ dùng dữ liệu giả ở frontend.
- [ ] Thiết lập Git baseline, hai ứng dụng TypeScript và các lệnh chạy/build riêng; chọn phiên bản stable tương thích, tận dụng công cụ đã cài và ưu tiên chạy local miễn phí.
- [ ] Thiết lập Mantine Core/Hooks/Form, CSS Modules và theme xanh/kem dùng chung cho storefront/admin. Chọn bản stable tương thích Next.js/React, khóa dependency và ghi hướng dẫn sử dụng; kiểm tra styles, SSR và hydration.
- [ ] Ghi rõ quy ước dùng Mantine Carousel/Embla khi làm gallery và react-virtuoso cho bảng admin lớn; frontend không dùng virtualization để thay thế phân trang BE hoặc tải toàn bộ collection.
- [ ] Thiết lập quy ước phân trang dùng page/limit: page bắt đầu từ 1, mặc định storefront 24/admin 50, tối đa 100 bản ghi/request. Bỏ qua limit dùng mặc định hữu hạn; giá trị tường minh không hợp lệ, kể cả 0, phải bị từ chối thay vì truy vấn không giới hạn.
- [ ] Hợp đồng danh sách trả items/page/limit/total/totalPages; limit chỉ là trần. Quy ước cho phép 10 kết quả khi limit 20, dữ liệu rỗng, trang cuối thiếu và trang hợp lệ vượt cuối; các ticket danh sách triển khai và kiểm thử riêng theo hợp đồng chung.
- [ ] Kiểm tra kết nối, quyền truy cập và cấu hình MongoDB hỗ trợ transaction; có cơ sở dữ liệu NutDeli/test riêng. Nếu cần, dùng instance dự án riêng thay vì sửa service hoặc dữ liệu dùng chung.
- [ ] Cấu hình môi trường được kiểm tra khi khởi động; tài liệu mẫu chỉ chứa placeholder. Mật khẩu, session secret và thông tin kết nối không bị đưa vào Git, browser bundle hoặc log.
- [ ] Trang chủ có trạng thái tải/lỗi phù hợp; public API chỉ trả cấu hình được phép công khai, không lộ thông tin kết nối hoặc stack trace.
- [ ] Chạy được typecheck/lint và smoke test qua HTTP API, trình duyệt với dữ liệu thật. Có hướng dẫn tối thiểu để chạy trên PowerShell và giải thích luồng UI → API → MongoDB.

## Verification

Kiểm thử hành vi tại các điểm API với MongoDB test riêng và trình duyệt đã duyệt trong spec, theo phạm vi của ticket. Đối chiếu bằng kết quả quan sát qua giao diện/API; không viết test chỉ lặp lại cách triển khai. Ticket cuối bổ sung smoke test production build và nghiệm thu toàn hệ thống.

