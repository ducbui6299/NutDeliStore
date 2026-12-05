# 05: Admin thiết lập quy cách có sẵn và pre-order

**What to build:** Quản trị viên cấu hình trực tiếp các quy cách bán của từng sản phẩm. Mỗi quy cách có tên, giá và chế độ Có sẵn hoặc Pre-order để khách chỉ mua theo những lựa chọn shop cung cấp.

**Blocked by:** [04: Admin quản lý danh mục và soạn sản phẩm nháp](04-draft-catalog.md)

**Status:** ready-for-agent

**Spec:** [NutDeli MVP](../spec.md)

**User stories:** 9, 10, 11, 32, 33, 34.

## Acceptance criteria

- [ ] Admin tạo/sửa/ẩn quy cách với nhãn tự đặt và giá VND nguyên trong giới hạn hợp lệ; dữ liệu lưu vào MongoDB và tải lại đúng trên form.
- [ ] Mỗi quy cách có một chế độ bán: Có sẵn với tồn kho nguyên không âm; hoặc Pre-order không quản lý số tồn và có thời gian chuẩn bị dự kiến.
- [ ] Có sẵn hết tồn được thể hiện là không khả dụng; không tự chuyển sang Pre-order. Chế độ và thời gian chuẩn bị được thể hiện rõ trong phần xem trước.
- [ ] Khách không có đường ghi thêm option, tự nhập khối lượng hoặc tự quyết định giá; các endpoint cấu hình chỉ dành cho admin.
- [ ] Chuyển chế độ và ẩn option giữ danh tính/thông tin cần thiết cho lịch sử đơn; không xóa mất dữ liệu phục vụ xử lý đơn về sau.
- [ ] Không mở rộng thành template dùng chung hoặc nhiều trục lựa chọn; một sản phẩm có một danh sách quy cách theo spec.
- [ ] Kiểm thử API/browser việc thêm/sửa/ẩn, giá và tồn sai kiểu/ngoài giới hạn, Pre-order thiếu thời gian chuẩn bị, quyền/CSRF và persistence.

## Verification

Kiểm thử hành vi tại các điểm API với MongoDB test riêng và trình duyệt đã duyệt trong spec, theo phạm vi của ticket. Đối chiếu bằng kết quả quan sát qua giao diện/API; không viết test chỉ lặp lại cách triển khai. Ticket cuối bổ sung smoke test production build và nghiệm thu toàn hệ thống.

