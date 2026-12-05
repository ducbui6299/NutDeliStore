# 07: Công khai sản phẩm và xem chi tiết trên storefront

**What to build:** Quản trị viên công khai sản phẩm đã có quy cách và ảnh hợp lệ; khách xem danh sách, chọn sản phẩm và xem đầy đủ chi tiết bằng dữ liệu thật trên desktop và mobile.

**Blocked by:** [05: Admin thiết lập quy cách có sẵn và pre-order](05-sale-options.md); [06: Upload ảnh, sắp xếp thư viện và chọn thumbnail](06-product-gallery.md)

**Status:** ready-for-agent

**Spec:** [NutDeli MVP](../spec.md)

**User stories:** 1, 3, 7, 8, 10, 11, 51, 52.

## Acceptance criteria

- [ ] Admin công khai được sản phẩm đủ điều kiện; backend từ chối công khai khi thiếu danh mục, lựa chọn bán hợp lệ hoặc bộ một đến năm ảnh có thumbnail.
- [ ] Storefront hiển thị danh sách với thumbnail và giá từ thấp nhất trong các option đang bán; sản phẩm ẩn/nháp không xuất hiện qua danh sách hoặc truy cập chi tiết trực tiếp.
- [ ] Grid storefront dùng Mantine và phân trang đánh số do BE thực hiện, mặc định 24, tối đa 100 bản ghi/request; response trả items/page/limit/total/totalPages theo đúng phạm vi công khai. Trang nhỏ render thông thường, không tải hết collection để cắt trang trên FE.
- [ ] Limit là số tối đa: page 1/limit 20 có 10 sản phẩm công khai trả thành công 10 sản phẩm và totalPages 1. Không kết quả, trang cuối thiếu hoặc trang hợp lệ vượt cuối hiển thị rỗng/phân trang phù hợp, không lỗi hoặc lặp request.
- [ ] Trang chi tiết hiển thị tên, mô tả văn bản nhiều dòng, gallery, các quy cách, giá, chế độ bán và thời gian chuẩn bị cho Pre-order.
- [ ] Khách chỉ chọn được option đã cấu hình; trạng thái hết hàng/option ẩn được xử lý rõ, không tự thay thế lựa chọn.
- [ ] Gallery dùng Mantine Carousel/Embla tương thích, có lựa chọn ảnh trên desktop và vuốt qua lại trên mobile; thumbnail danh sách đúng với ảnh admin đã chọn, SSR/hydration không lỗi.
- [ ] Khi sửa nội dung đã công khai, các thao tác liên quan không làm sản phẩm vi phạm quy tắc ảnh/option; cần phản hồi rõ hoặc giữ sản phẩm ở trạng thái hợp lệ.
- [ ] Kiểm thử API/browser cho điều kiện công khai, ẩn/nháp, giá từ, dữ liệu chi tiết, trạng thái tải/rỗng/lỗi và bố cục desktop/mobile.
- [ ] Kiểm thử query limit mặc định/hợp lệ/không hợp lệ, metadata không đếm sản phẩm ẩn, phân trang nhiều trang và các trường hợp ít hơn limit hoặc rỗng.

## Verification

Kiểm thử hành vi tại các điểm API với MongoDB test riêng và trình duyệt đã duyệt trong spec, theo phạm vi của ticket. Đối chiếu bằng kết quả quan sát qua giao diện/API; không viết test chỉ lặp lại cách triển khai. Ticket cuối bổ sung smoke test production build và nghiệm thu toàn hệ thống.

