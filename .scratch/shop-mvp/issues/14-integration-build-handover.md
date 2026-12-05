# 14: Nghiệm thu toàn hệ thống, production build và bàn giao

**What to build:** Chủ shop nhận ứng dụng NutDeli đã tích hợp đầy đủ, chạy được bằng production build trên máy cùng dữ liệu demo và tài liệu để tự phát triển, kiểm tra và vận hành.

**Blocked by:** [03: Đổi và reset mật khẩu, thu hồi phiên cũ](03-admin-password.md); [08: Tìm kiếm, lọc và sắp xếp sản phẩm](08-catalog-discovery.md); [12: Hủy đơn, nhận hoàn hàng và cộng trả tồn đúng một lần](12-cancel-and-return.md); [13: Admin thay tên shop, logo và phí giao hàng](13-shop-settings.md)

**Status:** ready-for-agent

**Spec:** [NutDeli MVP](../spec.md)

**User stories:** 1, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54.

## Acceptance criteria

- [ ] Đối chiếu toàn bộ spec và acceptance đã duyệt; chạy các luồng khách/admin trên desktop/mobile, bao gồm search, gallery, giỏ và ba loại đơn COD.
- [ ] Nghiệm thu Mantine/theme/forms/gallery trong production build, không lỗi styles/hydration; react-virtuoso xử lý bảng admin lớn, đúng hành động/focus theo ID và không crash với trang ngắn/rỗng.
- [ ] Kiểm tra qua API/browser rằng search/filter/sort/paging do BE thực hiện, mọi request list hữu hạn (mặc định 24/50, tối đa 100), metadata đúng và FE không tải toàn collection rồi xử lý tại chỗ.
- [ ] Có bằng chứng cho limit 20 nhưng chỉ có 10 kết quả, 0 kết quả, trang cuối thiếu và trang hợp lệ vượt cuối đều xử lý đúng; limit 0/âm/số lẻ/vượt 100/sai kiểu không mở truy vấn vô hạn hoặc gây 500.
- [ ] Kiểm tra global filter/sort nhiều trang, tie-break ổn định, URL/reset trang và response cũ không ghi đè query mới; quan sát payload và truy vấn đại diện để đánh giá giới hạn dữ liệu, không tuyên bố hiệu năng khi chưa đo.
- [ ] Chạy regression bảo mật qua API thật: thiếu quyền/CSRF, origin sai, session hết hạn/thu hồi, giới hạn đăng nhập, upload xấu, validation và quyền xem xác nhận đơn.
- [ ] Kiểm tra liên chức năng: đổi giá/phí ship cần xác nhận quote mới; đổi tên/logo lên storefront; catalog sửa không đổi đơn cũ; hủy/hoàn không cộng tồn hai lần.
- [ ] Typecheck, lint phù hợp và bộ test hành vi đạt; build cả Next.js và Express, khởi động đúng output production rồi chạy smoke mua hàng và admin với MongoDB thật.
- [ ] Rebuild/restart không mất dữ liệu hoặc ảnh; cấu hình cookie local HTTP/HTTPS có hướng dẫn rõ, không nhầm local milestone với public deployment đã kiểm tra.
- [ ] Có khoảng mười sản phẩm demo đủ quy cách/ảnh/trạng thái, seed chạy lại an toàn, dữ liệu test tách biệt và không tự reset mật khẩu admin hoặc xóa đơn thật.
- [ ] README hướng dẫn prerequisites, môi trường, seed/provision/reset, development, test, build/start và lưu dữ liệu; giải thích một luồng UI → API → nghiệp vụ → database cho mục tiêu học.
- [ ] Review thay đổi theo spec và chuẩn repo, sửa các phát hiện; báo cáo lệnh đã chạy, kết quả và phần chưa kiểm chứng bằng chứng thực tế, không đánh dấu hoàn thành khi chỉ mới phê duyệt yêu cầu.

## Verification

Kiểm thử hành vi tại các điểm API với MongoDB test riêng và trình duyệt đã duyệt trong spec, theo phạm vi của ticket. Đối chiếu bằng kết quả quan sát qua giao diện/API; không viết test chỉ lặp lại cách triển khai. Ticket cuối bổ sung smoke test production build và nghiệm thu toàn hệ thống.

