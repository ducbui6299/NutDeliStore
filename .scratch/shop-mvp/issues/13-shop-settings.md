# 13: Admin thay tên shop, logo và phí giao hàng

**What to build:** Quản trị viên thay tên shop, logo và phí giao hàng trên giao diện cấu hình; khách thấy thương hiệu lấy từ cấu hình đã lưu, còn các chức năng báo giá dùng phí ship hiện hành.

**Blocked by:** [06: Upload ảnh, sắp xếp thư viện và chọn thumbnail](06-product-gallery.md)

**Status:** ready-for-agent

**Spec:** [NutDeli MVP](../spec.md)

**User stories:** 2, 44.

## Acceptance criteria

- [ ] Admin lưu được tên shop và phí ship VND hợp lệ vào MongoDB; reload form trả đúng giá trị đã lưu.
- [ ] Admin upload/thay logo bằng cơ chế kiểm tra ảnh an toàn, quyền và CSRF đã có; thay logo không làm mất ảnh sản phẩm.
- [ ] Trang chủ/header lấy tên và logo từ public settings; thiếu logo hiển thị tên cấu hình. Không cố định NutDeli trong code hiển thị thay cho dữ liệu.
- [ ] Public settings chỉ trả dữ liệu được công khai và phí ship hiện hành để chức năng báo giá sử dụng; không trả cấu hình bí mật hoặc thông tin admin.
- [ ] Thay đổi cấu hình không sửa tiền hoặc thương hiệu snapshot đã ghi trên đơn cũ; các tích hợp giỏ/checkout được nghiệm thu đầy đủ ở ticket 14.
- [ ] Cấu hình và logo còn sau restart/rebuild vì nằm ngoài output build.
- [ ] Kiểm thử API/browser cho sửa/lưu/reload, đổi tên/logo/phí, giá trị sai, upload không hợp lệ, thiếu quyền/CSRF và persistence.

## Verification

Kiểm thử hành vi tại các điểm API với MongoDB test riêng và trình duyệt đã duyệt trong spec, theo phạm vi của ticket. Đối chiếu bằng kết quả quan sát qua giao diện/API; không viết test chỉ lặp lại cách triển khai. Ticket cuối bổ sung smoke test production build và nghiệm thu toàn hệ thống.

