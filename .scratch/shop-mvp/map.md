# NutDeli MVP map

## Notes

- [Spec](spec.md) và [acceptance](acceptance.md) là nguồn yêu cầu và điểm kiểm thử đã được duyệt.
- Mỗi ticket được triển khai/kiểm chứng trên worktree và database test riêng; agent gốc quản lý integration và cleanup.

## Decisions-so-far

- [12: Cancellation and physical returns](issues/12-cancel-and-return.md) resolved: protected pending/confirmed cancellation and shipping-only explicit physical receipt, atomic source CAS plus original stock-tracked restores using retained stable inventory and Product revision. Real HTTP returns 12/12 and full API 84/84; both builds/typecheck/lint passed. Production Order/checkout/return desktop/mobile coverage passed all 22 cases across initial 20-pass run plus 2 corrected-locator reruns; see ticket for exact evidence. ADR0012 documents bounds/rollback and Mantine confirmations. Formal combined review remains ticket14.

- [04: Danh mục và sản phẩm nháp](issues/04-draft-catalog.md) đã resolved: danh mục/sản phẩm quản lý qua API bảo vệ, các danh sách được BE phân trang có giới hạn, sản phẩm mới luôn nháp, mô tả văn bản nhiều dòng, bảng admin virtualize theo ID và giữ focus. Xem [ADR0004](../../docs/adr/0004-draft-catalog.md) cho contract và điểm mở rộng. Sau merge ticket03: API23/23, browser production22/22 (desktop/mobile), typecheck/lint và hai build thành công.

- [05: Quy cách bán](issues/05-sale-options.md) đã resolved: API và component quản lý quy cách riêng, ID bền vững, giữ tồn nội bộ khi chuyển đặt trước, DTO đặt trước không có số tồn, priceFrom nguyên tử và Product revision chống ghi đè tồn từ form cũ. API28/28, browser production24/24 desktop/mobile, typecheck/lint và cả hai build thành công; xem ADR0004 cho giao thức revision bắt buộc với checkout/hoàn kho về sau.

- [06: Thư viện ảnh](issues/06-product-gallery.md) đã resolved: gallery tối đa năm ảnh với thumbnail radio, preview/reorder/remove; API kiểm tra quyền và CSRF trước multipart, decode có giới hạn và lưu WebP loại metadata tại runtime bền vững. Gallery/variant dùng chung revision CAS và chỉ cập nhật trường sở hữu. Sau merge05: API37/37, browser production28/28 desktop/mobile, typecheck/lint và hai build thành công. Xem ADR0006 cho hook công khai và tái sử dụng media cho logo.

- [07: Công khai và xem sản phẩm](issues/07-publish-and-browse.md) đã resolved: API42/42, browser storefront development6/6 và production8/8; toàn bộ28 ca liên quan đạt qua các lượt chạy cùng4/4 hồi quy đã sửa, typecheck/lint và hai production build đạt. Publish kiểm tra danh mục/ảnh/quy cách qua revision CAS; API công khai chỉ trả DTO an toàn và ảnh còn được sản phẩm published tham chiếu. Grid Mantine phân trang BE, chi tiết SSR văn bản, Carousel desktop/mobile và lựa chọn quy cách rõ ràng; xem ADR0004/0006 và bằng chứng trong ticket.

- [13: Cấu hình cửa hàng](issues/13-shop-settings.md) đã resolved: tên/phí VND (kể cả 0) lưu MongoDB, logo dùng chung bộ kiểm tra Sharp an toàn và tham chiếu thuộc settings; swap nguyên tử không xóa logo thắng đồng thời hay ảnh Product. Header và tiêu đề dùng public settings, form chỉ gửi trường đã sửa để giữ thay đổi đồng thời. Sau merge07: API47/47, browser production18/18 cho home/settings/storefront (desktop/mobile), typecheck/lint và hai build thành công. Xem [ADR0013](../../docs/adr/0013-shop-settings.md) cho contract phí hiện hành và snapshot Order bất biến ở tickets09/10/14.

- [08: Tìm kiếm, lọc và sắp xếp](issues/08-catalog-discovery.md) đã resolved: public query áp dụng published/name/category/price và sort trước phân trang, mặc định 24/cap 100, priceFrom theo mọi quy cách active kể cả hết tồn. UI Mantine giữ URL/reset/abort, category options phân trang riêng, reload/back/forward và retry; giữ ShopBrand/metadata ticket13. API 51/51; discovery development 6/6; 24 ca production liên quan đạt qua lượt 22/24 và 4/4 targeted sau sửa locator mơ hồ; typecheck/lint và hai build đạt. [ADR0008](../../docs/adr/0008-public-catalog-discovery.md) ghi explain thực tế và giới hạn substring/offset.

- [09: Giỏ hàng và báo giá](issues/09-cart-and-quote.md) đã resolved: giỏ khách bền qua reload, tạm tính tức thì và báo giá BE từ quy cách/phí hiện hành, không giữ tồn, lỗi theo dòng và bỏ qua phản hồi cũ. Fingerprint kinh tế nhận biết cả thay đổi giá/phí bù trừ; service/repository truyền session cho transaction ticket10. Sau merge08: API57/57, browser production28/28 cho cart/discovery/home/storefront desktop/mobile, typecheck/lint và hai production build đạt; xem ticket và [ADR0009](../../docs/adr/0009-cart-and-quote.md) cho bằng chứng/browser và handoff.
- [10: Đặt hàng COD](issues/10-guest-cod-checkout.md) đã resolved: transaction snapshot/majority tính lại báo giá, trừ tồn có điều kiện và tăng Product revision; snapshot Order/shop/phí bất biến, mã đơn và xác nhận riêng tư qua capability. Retry giữ nguyên toàn bộ request và hai token độc lập qua reload, chống tạo đơn trùng kể cả mất phản hồi sau commit. Sửa lệch tích hợp ID quy cách24/32hex mà giữ nguyên danh tính. API68/68, browser checkout development8/8 và production30/30 cho checkout/cart/storefront/home desktop/mobile, typecheck/lint/hai build đạt; xem ticket và [ADR0010](../../docs/adr/0010-guest-cod-checkout.md).

- [11: Xử lý đơn COD](issues/11-admin-order-progress.md) đã resolved: danh sách tóm tắt BE default50/cap100, chi tiết snapshot riêng tư, bảng Mantine/virtuoso theo ID/focus và CAS pending→confirmed→shipping→completed/đã thu COD. Bảo toàn retry/capability và snapshot dù catalog đổi; không dịch chuyển tồn ở luồng tiến. API72/72, development order browser6/6, production order+checkout browser14/14 desktop/mobile, typecheck/lint/hai build đạt. Xem [ADR0011](../../docs/adr/0011-admin-order-progress.md) cho hook transaction hoàn tồn ticket 12 và bằng chứng chi tiết trong ticket.

## Fog

- Ticket09 nối lựa chọn quy cách rõ ràng vào giỏ hàng; ticket08 đã hoàn tất truy vấn/điều khiển discovery.
- Ticket14 phụ trách review/regression và nghiệm thu toàn bộ sản phẩm tích hợp.
