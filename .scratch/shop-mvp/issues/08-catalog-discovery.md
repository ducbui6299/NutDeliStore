# 08: Tìm kiếm, lọc và sắp xếp sản phẩm

**What to build:** Khách tìm được sản phẩm phù hợp bằng tên, danh mục và khoảng giá, đồng thời sắp xếp và chuyển trang; toàn bộ truy vấn và giới hạn dữ liệu được xử lý trên backend.

**Blocked by:** [07: Công khai sản phẩm và xem chi tiết trên storefront](07-publish-and-browse.md)

**Status:** resolved

**Spec:** [NutDeli MVP](../spec.md)

**User stories:** 4, 5, 6, 51, 52.

## Acceptance criteria

- [x] Có điều khiển tìm theo tên, chọn danh mục, khoảng giá và thứ tự; thay đổi trên UI dẫn đến truy vấn thật qua API/MongoDB.
- [x] BE áp dụng search/filter/sort trên toàn bộ tập sản phẩm công khai phù hợp trước khi lấy trang; FE không lọc một trang thành kết quả toàn catalog và không tải tất cả để tự xử lý.
- [x] API dùng page/limit, mặc định page 1/limit 24, tối đa limit 100; bỏ limit dùng mặc định hữu hạn. Từ chối 0, âm, số lẻ, vượt 100, chuỗi không phải số, tràn số hoặc tham số lặp mơ hồ bằng lỗi validation, không gọi truy vấn vô hạn.
- [x] Trả items/page/limit/total/totalPages đúng theo cùng bộ lọc và quyền công khai; sort có tiêu chí phụ ổn định khi bằng giá/thời gian. Chọn index và projection phù hợp cho truy vấn thực tế.
- [x] Page 1/limit 20 với 10 kết quả trả thành công 10 items, total 10, totalPages 1; không pad hoặc coi thiếu 20 là lỗi. Không có kết quả trả items rỗng, total 0, totalPages 0; trang cuối thiếu hoặc trang hợp lệ vượt cuối cũng thành công.
- [x] UI Mantine lưu query/page trên URL, đổi điều kiện về trang 1, hủy/bỏ qua response cũ và xử lý loading/rỗng/lỗi mà không lặp request hoặc sai nút phân trang.
- [x] Giá dùng để lọc và sắp xếp thống nhất với giá từ thấp nhất trong các quy cách đang bán, kể cả sản phẩm có nhiều quy cách.
- [x] Kết hợp các điều kiện cho kết quả và thứ tự đúng; public query không trả sản phẩm nháp/ẩn hoặc thông tin quản trị.
- [x] Backend kiểm tra loại dữ liệu, giới hạn và giá trị sort/filter cho phép; không nhận trực tiếp MongoDB operators hoặc query object từ client.
- [x] Giao diện có trạng thái tải, xóa bộ lọc và không tìm thấy kết quả; các thao tác vẫn dùng được trên mobile.
- [x] Kiểm thử API với dữ liệu mẫu có kết quả/thứ tự biết trước; browser kiểm tra tìm kiếm, phối hợp bộ lọc, sort, reset và đầu vào không hợp lệ.
- [x] Kiểm thử nhiều trang để chứng minh filter/sort có hiệu lực toàn tập; kiểm tra default/cap 100, limit 20 với 10 kết quả, 0 kết quả, trang cuối thiếu, trang vượt cuối, input limit sai và race response khi gõ/đổi bộ lọc nhanh.

## Verification

Kiểm thử hành vi tại các điểm API với MongoDB test riêng và trình duyệt đã duyệt trong spec, theo phạm vi của ticket. Đối chiếu bằng kết quả quan sát qua giao diện/API; không viết test chỉ lặp lại cách triển khai. Ticket cuối bổ sung smoke test production build và nghiệm thu toàn hệ thống.

## Answer

Implemented public catalog discovery end to end on feat/08-catalog-discovery. The API validates scalar name/category/price/sort/page criteria and applies the published-only predicate, deterministic order and bounded projection before paging; count uses the identical predicate. Prices use the existing atomically maintained minimum of all active variants, including zero-stock options. Public Category search is separately paged and exposes only id/name.

The SSR seed matches incoming filters. Mantine controls retain URL criteria, reset page 1, abort/ignore superseded real API requests, retain a selected Category outside its current options page, and provide loading, retry, clear and empty states on desktop/mobile. Existing numbered paging restores URL state on reload/back/forward. ShopBrand and configured dynamic metadata from ticket 13 are preserved after merging integration e637833 into this branch (merge d896833).

### Actual verification (2026-12-05)

- npm.cmd ci --prefer-offline installed 383 packages, zero audit vulnerabilities. Existing discovery .env/.env.test use their isolated MongoDB/media and ports 4008/3008; no development data was used as a fixture.
- TDD: the first HTTP combined-query case failed 400 before implementation, then passed. The public Category paging case failed 404 before its endpoint, then passed. The first browser case failed at the missing search control, then passed after implementation.
- npm.cmd run test:api after merging ticket 13: **51/51 passed**. The new discovery suite has 4 cases covering combined global criteria over several pages, price trap and zero-stock minimum, literal regex metacharacters, operator/repeated/type/bound validation, safe DTOs, Category pages, default 24/cap 100, ten matches at limit 20, zero matches, partial/beyond-end pages and ID ties.
- npm.cmd run test:browser -- tests/browser/discovery.test.ts: **6/6 development passed** across desktop/mobile. Includes real route.fetch response delayed past a newer query, recovery after 503, invalid-filter clearing, Category options limit 20/page2, selected Category outside page 1, and reload/back/forward.
- API_INTERNAL_URL=http://127.0.0.1:4008 npm.cmd run build: both API and Next production builds passed. Next emitted dynamic / and /products/[id].
- TEST_PRODUCTION=true npm.cmd run test:browser -- tests/browser/discovery.test.ts tests/browser/storefront.test.ts tests/browser/shop-settings.test.ts tests/browser/home.test.ts: **22/24 passed initially**; the two existing empty-state assertions were ambiguous after the new Category loading status appeared. Scoped assertions to their product message. Targeted production rerun with --grep 'Customers combine|Storefront handles': **4/4 passed**, including added filtered initial-HTML assertions. All 24 focused scenarios passed across these runs; there was no final single 24/24 run.
- npm.cmd run typecheck, npm.cmd run lint and git diff --check passed.
- node --env-file=.env.test --import tsx --test tests/api/discovery.test.ts: **4/4 passed**; node --env-file=.env.test scripts/explain-catalog.mjs then measured 107 fixture documents / 106 published. ADR0008 records 9 actual item and count plans, chosen global/category indexes, stages and keys/documents examined versus returned counts. Deeper skip 80 examined 100 keys for 20 results; literal-name query examined 95 documents for 20 results. These observations do not establish production throughput or unlimited scale.
- Playwright stopped its owned servers; final listener check on 3008/4008 returned 0. Worktree retained for integration.

Documentation: [ADR0008](../../../docs/adr/0008-public-catalog-discovery.md), README public discovery section, map decision. Remaining architecture limits are explicit: numbered offsets can shift under concurrent writes and require more key scanning; substring matching performs residual checks; separate item/count reads share criteria but do not promise a concurrent snapshot. Full integrated review/regression remains ticket 14's scope.
