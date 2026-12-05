# 04: Admin quản lý danh mục và soạn sản phẩm nháp

**What to build:** Quản trị viên quản lý danh mục và soạn sản phẩm nháp ngay trên giao diện, lưu được tên và mô tả nhiều dòng vào database trước khi bổ sung quy cách và hình ảnh.

**Blocked by:** [02: Đăng nhập, đăng xuất và bảo vệ khu vực admin](02-admin-login.md)

**Status:** resolved

**Spec:** [NutDeli MVP](../spec.md)

**User stories:** 29, 30, 31, 53.

## Acceptance criteria

- [x] Admin tạo/sửa danh mục và tạo/sửa/ẩn sản phẩm; mỗi sản phẩm tham chiếu một danh mục hợp lệ.
- [x] Danh sách sản phẩm admin dùng Mantine với page/limit do BE thực hiện, mặc định 50 và tối đa 100; trả metadata đúng theo cùng truy vấn đã kiểm tra quyền. FE không tải toàn catalog hoặc tự lọc/sort thay BE.
- [x] Dùng react-virtuoso cho bảng lớn, giữ hành động/focus theo ID; trang nhỏ hoặc rỗng hoạt động bình thường. Đổi trang/điều kiện bỏ qua phản hồi cũ; quy tắc tìm kiếm công khai ở ticket 08 không phải phụ thuộc mới của ticket này.
- [x] Sản phẩm mới được lưu ở trạng thái nháp; chưa xuất hiện trên public API hoặc storefront khi chưa được công khai ở bước sau.
- [x] Mô tả là một trường văn bản nhiều dòng cho thành phần, khối lượng, bảo quản và thông tin liên quan; không tạo bộ trường thực phẩm riêng hoặc trình soạn HTML.
- [x] Tên, mô tả và quan hệ danh mục giữ nguyên sau reload; giao diện có trạng thái tải, rỗng, lỗi validation và lưu thành công.
- [x] Endpoint quản lý kiểm tra quyền và CSRF; kiểm tra kiểu, độ dài, khóa được phép sửa và ID, không chuyển nguyên object query từ client vào MongoDB.
- [x] Nội dung HTML/script trong tên hoặc mô tả được xử lý như văn bản, không thực thi trong giao diện; thao tác ẩn không xóa dữ liệu lịch sử.
- [x] Kiểm thử qua API và browser việc tạo/sửa/ẩn, dữ liệu sai, quan hệ danh mục không hợp lệ, thiếu quyền/CSRF và persistence sau reload.
- [x] Kiểm thử phân trang và virtualized table với dữ liệu đại diện: limit 20 chỉ có 10 sản phẩm trả thành công 10 dòng; 0 kết quả, trang cuối thiếu/trang vượt cuối không crash; limit sai không mở truy vấn vô hạn và hành động dòng vẫn đúng ID.

## Verification

Kiểm thử hành vi tại các điểm API với MongoDB test riêng và trình duyệt đã duyệt trong spec, theo phạm vi của ticket. Đối chiếu bằng kết quả quan sát qua giao diện/API; không viết test chỉ lặp lại cách triển khai. Ticket cuối bổ sung smoke test production build và nghiệm thu toàn hệ thống.


## Answer

Đã triển khai danh mục và sản phẩm nháp tại `/admin/categories` và `/admin/products`. API quản lý dùng chung xác thực/CSRF, kiểm tra danh mục tham chiếu, ID, kiểu, độ dài và khóa được phép sửa. Tạo sản phẩm luôn lưu nháp; ẩn chỉ cập nhật trạng thái, giữ nguyên ID và nội dung. Không mở public catalog trong ticket này. Tên và mô tả nhiều dòng được giữ dưới dạng văn bản.

Cả danh mục lẫn sản phẩm đều có phân trang BE mặc định 50, giới hạn 100, metadata, truy vấn lọc/sort toàn bộ tập phù hợp trước phân trang và tie-breaker theo ID. Offset tối đa 1.000.000. Chọn danh mục dùng trang BE 20 mục, không tải toàn bộ danh mục. Bảng sản phẩm lớn dùng react-virtuoso; focus và thao tác gắn với ID, kể cả sau lưu/ẩn và tái sử dụng dòng. Điều kiện/trang nằm trong URL, đổi điều kiện hoặc limit về trang 1, phản hồi cũ bị hủy/bỏ qua.

Bằng chứng kiểm thử thực tế trên database/media test riêng `catalog`, API4004/web3004:

- `npm.cmd ci`: thành công với lockfile đã ghim.
- `npm.cmd run typecheck` và `npm.cmd run lint`: thành công sau merge ticket 03.
- `npm.cmd run test:api`: **23/23** thành công, gồm **8** test catalog qua HTTP/MongoDB thật. Có default/cap/limit sai, limit20 với10 kết quả, rỗng/trang cuối/trang vượt cuối, lọc/sort nhiều trang và ID đồng hạng, ký tự regex là văn bản, ID percent-encoding sai trả400, validation, tham chiếu sai, không có quyền/CSRF và giữ dữ liệu khi ẩn.
- `$env:API_INTERNAL_URL = 'http://127.0.0.1:4004'; npm.cmd run build`: cả API và Next production build thành công.
- `$env:TEST_PRODUCTION = 'true'; npm.cmd run test:browser`: **22/22** thành công trên Chrome desktop/mobile, gồm **10** trường hợp catalog. Kiểm tra CRUD/reload, mô tả nhiều dòng và payload HTML không thực thi, validation, fixture135 sản phẩm với tối đa100 mỗi trang và số dòng DOM được virtualize, đúng ID99/không sửa ID98, keyboard/focus sau đóng/lưu/ẩn, trang ngắn/rỗng/vượt cuối, URL/reset và phản hồi chậm cũ, fixture110 danh mục với chọn mục ngoài100 đầu, lỗi mạng/thử lại qua API thật. Không phát hiện lỗi runtime/hydration trong các hành trình catalog.

TDD đã ghi nhận đỏ trước xanh: endpoint chưa có trả404, ID encoding sai trả500 trước khi được xử lý400, và test focus sau ẩn phát hiện lỗi thời điểm mount của dòng ảo trước khi sửa callback theo ID. Regression settings cũng phát hiện promise tạo index chạy nền; index nay được khởi tạo lười và await trong truy vấn catalog.

Đã merge `integration/shop-mvp` có ticket03, giữ cả chức năng mật khẩu và catalog. [ADR0004](../../../docs/adr/0004-draft-catalog.md) và README mô tả luồng UI → HTTP → service → MongoDB, contract và điểm mở rộng cho ticket05/06/07. Chưa triển khai quy cách, gallery hoặc công khai sản phẩm trong ticket04. Worktree được giữ cho bước merge/cleanup của agent gốc.
