# 08: Tìm kiếm, lọc và sắp xếp sản phẩm

**What to build:** Khách tìm được sản phẩm phù hợp bằng tên, danh mục và khoảng giá, đồng thời sắp xếp và chuyển trang; toàn bộ truy vấn và giới hạn dữ liệu được xử lý trên backend.

**Blocked by:** [07: Công khai sản phẩm và xem chi tiết trên storefront](07-publish-and-browse.md)

**Status:** ready-for-agent

**Spec:** [NutDeli MVP](../spec.md)

**User stories:** 4, 5, 6, 51, 52.

## Acceptance criteria

- [ ] Có điều khiển tìm theo tên, chọn danh mục, khoảng giá và thứ tự; thay đổi trên UI dẫn đến truy vấn thật qua API/MongoDB.
- [ ] BE áp dụng search/filter/sort trên toàn bộ tập sản phẩm công khai phù hợp trước khi lấy trang; FE không lọc một trang thành kết quả toàn catalog và không tải tất cả để tự xử lý.
- [ ] API dùng page/limit, mặc định page 1/limit 24, tối đa limit 100; bỏ limit dùng mặc định hữu hạn. Từ chối 0, âm, số lẻ, vượt 100, chuỗi không phải số, tràn số hoặc tham số lặp mơ hồ bằng lỗi validation, không gọi truy vấn vô hạn.
- [ ] Trả items/page/limit/total/totalPages đúng theo cùng bộ lọc và quyền công khai; sort có tiêu chí phụ ổn định khi bằng giá/thời gian. Chọn index và projection phù hợp cho truy vấn thực tế.
- [ ] Page 1/limit 20 với 10 kết quả trả thành công 10 items, total 10, totalPages 1; không pad hoặc coi thiếu 20 là lỗi. Không có kết quả trả items rỗng, total 0, totalPages 0; trang cuối thiếu hoặc trang hợp lệ vượt cuối cũng thành công.
- [ ] UI Mantine lưu query/page trên URL, đổi điều kiện về trang 1, hủy/bỏ qua response cũ và xử lý loading/rỗng/lỗi mà không lặp request hoặc sai nút phân trang.
- [ ] Giá dùng để lọc và sắp xếp thống nhất với giá từ thấp nhất trong các quy cách đang bán, kể cả sản phẩm có nhiều quy cách.
- [ ] Kết hợp các điều kiện cho kết quả và thứ tự đúng; public query không trả sản phẩm nháp/ẩn hoặc thông tin quản trị.
- [ ] Backend kiểm tra loại dữ liệu, giới hạn và giá trị sort/filter cho phép; không nhận trực tiếp MongoDB operators hoặc query object từ client.
- [ ] Giao diện có trạng thái tải, xóa bộ lọc và không tìm thấy kết quả; các thao tác vẫn dùng được trên mobile.
- [ ] Kiểm thử API với dữ liệu mẫu có kết quả/thứ tự biết trước; browser kiểm tra tìm kiếm, phối hợp bộ lọc, sort, reset và đầu vào không hợp lệ.
- [ ] Kiểm thử nhiều trang để chứng minh filter/sort có hiệu lực toàn tập; kiểm tra default/cap 100, limit 20 với 10 kết quả, 0 kết quả, trang cuối thiếu, trang vượt cuối, input limit sai và race response khi gõ/đổi bộ lọc nhanh.

## Verification

Kiểm thử hành vi tại các điểm API với MongoDB test riêng và trình duyệt đã duyệt trong spec, theo phạm vi của ticket. Đối chiếu bằng kết quả quan sát qua giao diện/API; không viết test chỉ lặp lại cách triển khai. Ticket cuối bổ sung smoke test production build và nghiệm thu toàn hệ thống.

