# 04: Admin quản lý danh mục và soạn sản phẩm nháp

**What to build:** Quản trị viên quản lý danh mục và soạn sản phẩm nháp ngay trên giao diện, lưu được tên và mô tả nhiều dòng vào database trước khi bổ sung quy cách và hình ảnh.

**Blocked by:** [02: Đăng nhập, đăng xuất và bảo vệ khu vực admin](02-admin-login.md)

**Status:** ready-for-agent

**Spec:** [NutDeli MVP](../spec.md)

**User stories:** 29, 30, 31, 53.

## Acceptance criteria

- [ ] Admin tạo/sửa danh mục và tạo/sửa/ẩn sản phẩm; mỗi sản phẩm tham chiếu một danh mục hợp lệ.
- [ ] Danh sách sản phẩm admin dùng Mantine với page/limit do BE thực hiện, mặc định 50 và tối đa 100; trả metadata đúng theo cùng truy vấn đã kiểm tra quyền. FE không tải toàn catalog hoặc tự lọc/sort thay BE.
- [ ] Dùng react-virtuoso cho bảng lớn, giữ hành động/focus theo ID; trang nhỏ hoặc rỗng hoạt động bình thường. Đổi trang/điều kiện bỏ qua phản hồi cũ; quy tắc tìm kiếm công khai ở ticket 08 không phải phụ thuộc mới của ticket này.
- [ ] Sản phẩm mới được lưu ở trạng thái nháp; chưa xuất hiện trên public API hoặc storefront khi chưa được công khai ở bước sau.
- [ ] Mô tả là một trường văn bản nhiều dòng cho thành phần, khối lượng, bảo quản và thông tin liên quan; không tạo bộ trường thực phẩm riêng hoặc trình soạn HTML.
- [ ] Tên, mô tả và quan hệ danh mục giữ nguyên sau reload; giao diện có trạng thái tải, rỗng, lỗi validation và lưu thành công.
- [ ] Endpoint quản lý kiểm tra quyền và CSRF; kiểm tra kiểu, độ dài, khóa được phép sửa và ID, không chuyển nguyên object query từ client vào MongoDB.
- [ ] Nội dung HTML/script trong tên hoặc mô tả được xử lý như văn bản, không thực thi trong giao diện; thao tác ẩn không xóa dữ liệu lịch sử.
- [ ] Kiểm thử qua API và browser việc tạo/sửa/ẩn, dữ liệu sai, quan hệ danh mục không hợp lệ, thiếu quyền/CSRF và persistence sau reload.
- [ ] Kiểm thử phân trang và virtualized table với dữ liệu đại diện: limit 20 chỉ có 10 sản phẩm trả thành công 10 dòng; 0 kết quả, trang cuối thiếu/trang vượt cuối không crash; limit sai không mở truy vấn vô hạn và hành động dòng vẫn đúng ID.

## Verification

Kiểm thử hành vi tại các điểm API với MongoDB test riêng và trình duyệt đã duyệt trong spec, theo phạm vi của ticket. Đối chiếu bằng kết quả quan sát qua giao diện/API; không viết test chỉ lặp lại cách triển khai. Ticket cuối bổ sung smoke test production build và nghiệm thu toàn hệ thống.

