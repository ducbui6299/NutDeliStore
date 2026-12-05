# 06: Upload ảnh, sắp xếp thư viện và chọn thumbnail

**What to build:** Quản trị viên upload và quản lý thư viện ảnh cho sản phẩm nháp, sắp xếp ảnh và dùng radio để chọn thumbnail từ cùng bộ ảnh. Ảnh được lưu bền vững và phục vụ qua API.

**Blocked by:** [04: Admin quản lý danh mục và soạn sản phẩm nháp](04-draft-catalog.md)

**Status:** ready-for-agent

**Spec:** [NutDeli MVP](../spec.md)

**User stories:** 35, 36, 37.

## Acceptance criteria

- [ ] Admin thêm/xóa/đổi thứ tự tối đa năm ảnh trên mỗi sản phẩm; có đúng một thumbnail khi thư viện không rỗng, mặc định là ảnh đầu tiên.
- [ ] Radio chọn thumbnail lưu được vào database; xóa thumbnail thì chọn ảnh còn lại đầu tiên. Sản phẩm nháp có thể chưa có ảnh; điều kiện công khai thuộc ticket 07.
- [ ] Chỉ nhận JPEG/PNG/WebP tối đa 5 MB mỗi ảnh; backend kiểm tra số file, nội dung có thể decode và giới hạn kích thước ảnh sau decode, không chỉ dựa vào đuôi file hoặc MIME client.
- [ ] Ảnh hợp lệ được re-encode, loại metadata không cần thiết, dùng tên lưu do server tạo và được phục vụ có kiểm soát từ vùng dữ liệu ngoài output build/webroot.
- [ ] Upload/xóa/sắp xếp/chọn thumbnail đều kiểm tra quyền, CSRF và dữ liệu đầu vào; không cho dùng đường dẫn do client kiểm soát và dọn file tạm sau lỗi.
- [ ] Giao diện hiển thị preview, tiến trình hoặc trạng thái đang xử lý và lỗi dễ hiểu; ảnh và lựa chọn thumbnail còn sau reload/restart.
- [ ] Kiểm thử API/browser cho ảnh hợp lệ, file giả định dạng/hỏng/quá dung lượng/quá số lượng, thiếu quyền/CSRF, chọn/xóa thumbnail và persistence.

## Verification

Kiểm thử hành vi tại các điểm API với MongoDB test riêng và trình duyệt đã duyệt trong spec, theo phạm vi của ticket. Đối chiếu bằng kết quả quan sát qua giao diện/API; không viết test chỉ lặp lại cách triển khai. Ticket cuối bổ sung smoke test production build và nghiệm thu toàn hệ thống.

