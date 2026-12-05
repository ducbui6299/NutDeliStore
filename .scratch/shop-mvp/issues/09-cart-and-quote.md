# 09: Giỏ hàng bền qua reload và báo giá từ backend

**What to build:** Khách thêm quy cách vào giỏ, sửa số lượng hoặc xóa dòng, giữ giỏ sau reload và nhận báo giá chính xác từ backend trong khi giao diện vẫn cập nhật tạm tính tức thì.

**Blocked by:** [07: Công khai sản phẩm và xem chi tiết trên storefront](07-publish-and-browse.md)

**Status:** ready-for-agent

**Spec:** [NutDeli MVP](../spec.md)

**User stories:** 12, 13, 14, 15, 16.

## Acceptance criteria

- [ ] Khách thêm option đã chọn từ trang sản phẩm, thay đổi số lượng nguyên dương hoặc xóa dòng; giỏ giữ được trong cùng trình duyệt qua reload.
- [ ] Thêm hoặc sửa giỏ không giữ/trừ tồn kho; giỏ xử lý dữ liệu cũ hoặc option không còn tồn tại/đang bán bằng phản hồi rõ.
- [ ] FE tính tạm tính ngay từ giá BE cung cấp; API báo giá tự tính giá dòng, subtotal, phí ship và tổng VND từ dữ liệu hiện tại của shop.
- [ ] Backend không tin số tiền do client gửi; các giá trị số lượng, giá trị tổng và định danh đều được kiểm tra, không cho số âm hoặc ngoài giới hạn.
- [ ] Thông tin Có sẵn/Pre-order và thời gian chuẩn bị hiển thị trong giỏ; giỏ hỗn hợp có một phí ship và thông báo giao chung khi đủ hàng.
- [ ] Khi giá/phí hoặc khả dụng thay đổi, UI trình báo giá mới hoặc lỗi theo dòng để khách xử lý; báo giá được dùng làm cơ sở xác nhận khi đặt ở ticket 10.
- [ ] Kiểm thử API/browser cho thêm/sửa/xóa/reload, tạm tính và báo giá độc lập, tổng giả từ client, dữ liệu sai và option bị ẩn/hết hàng.

## Verification

Kiểm thử hành vi tại các điểm API với MongoDB test riêng và trình duyệt đã duyệt trong spec, theo phạm vi của ticket. Đối chiếu bằng kết quả quan sát qua giao diện/API; không viết test chỉ lặp lại cách triển khai. Ticket cuối bổ sung smoke test production build và nghiệm thu toàn hệ thống.

