# 07: Công khai sản phẩm và xem chi tiết trên storefront

**What to build:** Quản trị viên công khai sản phẩm đã có quy cách và ảnh hợp lệ; khách xem danh sách, chọn sản phẩm và xem đầy đủ chi tiết bằng dữ liệu thật trên desktop và mobile.

**Blocked by:** [05: Admin thiết lập quy cách có sẵn và pre-order](05-sale-options.md); [06: Upload ảnh, sắp xếp thư viện và chọn thumbnail](06-product-gallery.md)

**Status:** resolved

**Spec:** [NutDeli MVP](../spec.md)

**User stories:** 1, 3, 7, 8, 10, 11, 51, 52.

## Acceptance criteria

- [x] Admin công khai được sản phẩm đủ điều kiện; backend từ chối công khai khi thiếu danh mục, lựa chọn bán hợp lệ hoặc bộ một đến năm ảnh có thumbnail.
- [x] Storefront hiển thị danh sách với thumbnail và giá từ thấp nhất trong các option đang bán; sản phẩm ẩn/nháp không xuất hiện qua danh sách hoặc truy cập chi tiết trực tiếp.
- [x] Grid storefront dùng Mantine và phân trang đánh số do BE thực hiện, mặc định 24, tối đa 100 bản ghi/request; response trả items/page/limit/total/totalPages theo đúng phạm vi công khai. Trang nhỏ render thông thường, không tải hết collection để cắt trang trên FE.
- [x] Limit là số tối đa: page 1/limit 20 có 10 sản phẩm công khai trả thành công 10 sản phẩm và totalPages 1. Không kết quả, trang cuối thiếu hoặc trang hợp lệ vượt cuối hiển thị rỗng/phân trang phù hợp, không lỗi hoặc lặp request.
- [x] Trang chi tiết hiển thị tên, mô tả văn bản nhiều dòng, gallery, các quy cách, giá, chế độ bán và thời gian chuẩn bị cho Pre-order.
- [x] Khách chỉ chọn được option đã cấu hình; trạng thái hết hàng/option ẩn được xử lý rõ, không tự thay thế lựa chọn.
- [x] Gallery dùng Mantine Carousel/Embla tương thích, có lựa chọn ảnh trên desktop và vuốt qua lại trên mobile; thumbnail danh sách đúng với ảnh admin đã chọn, SSR/hydration không lỗi.
- [x] Khi sửa nội dung đã công khai, các thao tác liên quan không làm sản phẩm vi phạm quy tắc ảnh/option; cần phản hồi rõ hoặc giữ sản phẩm ở trạng thái hợp lệ.
- [x] Kiểm thử API/browser cho điều kiện công khai, ẩn/nháp, giá từ, dữ liệu chi tiết, trạng thái tải/rỗng/lỗi và bố cục desktop/mobile.
- [x] Kiểm thử query limit mặc định/hợp lệ/không hợp lệ, metadata không đếm sản phẩm ẩn, phân trang nhiều trang và các trường hợp ít hơn limit hoặc rỗng.

## Verification

Kiểm thử hành vi tại các điểm API với MongoDB test riêng và trình duyệt đã duyệt trong spec, theo phạm vi của ticket. Đối chiếu bằng kết quả quan sát qua giao diện/API; không viết test chỉ lặp lại cách triển khai. Ticket cuối bổ sung smoke test production build và nghiệm thu toàn hệ thống.


## Answer

Implemented ticket07 on feat/07-publish-and-browse. Publication validates the current Category, distinct1–5 image gallery/member thumbnail and active valid variants, then commits status/priceFrom with the same Product revision used by gallery/variant edits. Published final-image/final-active-option edits are rejected; concurrent prerequisite edits return conflicts rather than invalidating published Products.

The public API exposes bounded published-only summaries, active-only detail DTOs and visibility-aware relative image URLs. The storefront has numbered server pages, Mantine cards, SSR text/gallery, explicit available-variant radio selection, pre-order estimates, desktop image controls and mobile touch swiping. Refreshing clears an unavailable selection without replacing it and handles pending/error/recovery states. ADR0004/0006 and README document the behavior and extension points for discovery/cart.

Verification evidence is recorded below. Initial red HTTP execution returned500 for missing service methods (Windows line-ending insertion error); implementing those methods produced the intended400 validation and successful publication/public-detail workflow. Initial browser execution failed because the editor had no publication action; adding that action enabled the full customer workflow. A subsequent RSC error from passing Next Link into a Mantine client component was fixed by retaining server fetching and isolating linked-grid rendering in a small client component.

### Final verification (2026-12-05)

- npm.cmd ci completed (383 packages, audit0), then npm.cmd run db:test-env -- storefront 4007 3007 provisioned the isolated suite. No development fixtures were deleted.
- node --import tsx --env-file=.env.test --test --test-concurrency=1 tests/api/storefront.test.ts:5/5 passed against actual HTTP/Mongo/media. Coverage includes strict paging defaults/caps/scalars,10-at-limit20,27 across24+3, no matches/beyond-end, private metadata, hidden/draft/removed image visibility, invalid publication prerequisites, publish/removal and publish/deactivation races (three pairs each), and concurrent edits of two published active options/images.
- npm.cmd run test:api:42/42 passed after updating ticket04's obsolete public-list404 assertion to200 with no private items; direct hidden/draft detail remains404.
- npm.cmd run test:browser -- tests/browser/storefront.test.ts:6/6 passed in development Chrome (desktop/mobile), including actual CDP touch swiping and SSR/hydration checks.
- With TEST_PRODUCTION=true, the home/catalog/gallery/variants/storefront selection ran28 browser cases:25 passed, with two obsolete catalog public-list404 expectations and one immediate image-complete timing assertion failing. All8 new storefront cases passed, including27-item numbered pages and pending/error recovery. Correcting the obsolete expectation and polling the same successful-image public DOM condition, the affected catalog/gallery cases reran4/4 passed on desktop/mobile. All28 selected scenarios therefore passed across the final runs; no fresh full28/28 single-run result is claimed.
- API_INTERNAL_URL=http://127.0.0.1:4007 npm.cmd run build passed both production applications; Next emitted dynamic / and /products/[id] routes. npm.cmd run typecheck, npm.cmd run lint and git diff --check passed.
- Suite listeners on3007/4007 were stopped by the test harness; a final listener check found none.

Automatic review rejected a proposed temporary rollback/backup for baseline test execution because it could risk in-progress files. The action did not execute; work continued through the existing failing HTTP/browser tests without rollback or any outstanding approval dependency.
