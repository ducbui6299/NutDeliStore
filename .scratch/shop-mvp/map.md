# NutDeli MVP map

## Notes

- [Spec](spec.md) và [acceptance](acceptance.md) là nguồn yêu cầu và điểm kiểm thử đã được duyệt.
- Mỗi ticket được triển khai/kiểm chứng trên worktree và database test riêng; agent gốc quản lý integration và cleanup.

## Decisions-so-far

- [04: Danh mục và sản phẩm nháp](issues/04-draft-catalog.md) đã resolved: danh mục/sản phẩm quản lý qua API bảo vệ, các danh sách được BE phân trang có giới hạn, sản phẩm mới luôn nháp, mô tả văn bản nhiều dòng, bảng admin virtualize theo ID và giữ focus. Xem [ADR0004](../../docs/adr/0004-draft-catalog.md) cho contract và điểm mở rộng. Sau merge ticket03: API23/23, browser production22/22 (desktop/mobile), typecheck/lint và hai build thành công.

- [05: Quy cách bán](issues/05-sale-options.md) đã resolved: API và component quản lý quy cách riêng, ID bền vững, giữ tồn nội bộ khi chuyển đặt trước, DTO đặt trước không có số tồn, priceFrom nguyên tử và Product revision chống ghi đè tồn từ form cũ. API28/28, browser production24/24 desktop/mobile, typecheck/lint và cả hai build thành công; xem ADR0004 cho giao thức revision bắt buộc với checkout/hoàn kho về sau.

- [06: Thư viện ảnh](issues/06-product-gallery.md) đã resolved: gallery tối đa năm ảnh với thumbnail radio, preview/reorder/remove; API kiểm tra quyền và CSRF trước multipart, decode có giới hạn và lưu WebP loại metadata tại runtime bền vững. Gallery/variant dùng chung revision CAS và chỉ cập nhật trường sở hữu. Sau merge05: API37/37, browser production28/28 desktop/mobile, typecheck/lint và hai build thành công. Xem ADR0006 cho hook công khai và tái sử dụng media cho logo.

- [13: Cấu hình cửa hàng](issues/13-shop-settings.md) đã resolved: tên/phí VND (kể cả 0) lưu MongoDB, logo dùng chung bộ kiểm tra Sharp an toàn và tham chiếu thuộc settings; swap nguyên tử không xóa logo thắng đồng thời hay ảnh Product. Header và tiêu đề dùng public settings, form chỉ gửi trường đã sửa để giữ thay đổi đồng thời. API42/42, browser production32/32 và settings6/6 sau bản sửa concurrency cuối, typecheck/lint và hai build thành công. Xem [ADR0013](../../docs/adr/0013-shop-settings.md) cho contract phí hiện hành và snapshot Order bất biến ở tickets09/10/14.

## Fog

- Ticket07 sẽ bổ sung công khai sản phẩm và chỉ phục vụ ảnh ẩn danh cho tham chiếu thuộc sản phẩm published; ticket04/05/06 vẫn giữ API admin riêng tư.
- Ticket14 phụ trách review/regression và nghiệm thu toàn bộ sản phẩm tích hợp.
