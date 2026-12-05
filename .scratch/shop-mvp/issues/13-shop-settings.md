# 13: Admin thay tên shop, logo và phí giao hàng

**What to build:** Quản trị viên thay tên shop, logo và phí giao hàng trên giao diện cấu hình; khách thấy thương hiệu lấy từ cấu hình đã lưu, còn các chức năng báo giá dùng phí ship hiện hành.

**Blocked by:** [06: Upload ảnh, sắp xếp thư viện và chọn thumbnail](06-product-gallery.md)

**Status:** resolved

**Spec:** [NutDeli MVP](../spec.md)

**User stories:** 2, 44.

## Acceptance criteria

- [x] Admin lưu được tên shop và phí ship VND hợp lệ vào MongoDB; reload form trả đúng giá trị đã lưu.
- [x] Admin upload/thay logo bằng cơ chế kiểm tra ảnh an toàn, quyền và CSRF đã có; thay logo không làm mất ảnh sản phẩm.
- [x] Trang chủ/header lấy tên và logo từ public settings; thiếu logo hiển thị tên cấu hình. Không cố định NutDeli trong code hiển thị thay cho dữ liệu.
- [x] Public settings chỉ trả dữ liệu được công khai và phí ship hiện hành để chức năng báo giá sử dụng; không trả cấu hình bí mật hoặc thông tin admin.
- [x] Thay đổi cấu hình không sửa tiền hoặc thương hiệu snapshot đã ghi trên đơn cũ; các tích hợp giỏ/checkout được nghiệm thu đầy đủ ở ticket 14.
- [x] Cấu hình và logo còn sau restart/rebuild vì nằm ngoài output build.
- [x] Kiểm thử API/browser cho sửa/lưu/reload, đổi tên/logo/phí, giá trị sai, upload không hợp lệ, thiếu quyền/CSRF và persistence.

## Verification

Kiểm thử hành vi tại các điểm API với MongoDB test riêng và trình duyệt đã duyệt trong spec, theo phạm vi của ticket. Đối chiếu bằng kết quả quan sát qua giao diện/API; không viết test chỉ lặp lại cách triển khai. Ticket cuối bổ sung smoke test production build và nghiệm thu toàn hệ thống.



## Answer

Implemented /admin/settings with protected loading/retry, save progress, safe error/success feedback, configured-brand preview and independent logo upload. Names are trimmed plain text (1–100 characters, no controls); flat VND fees are numeric integers from 0 through 1,000,000,000, including free shipping. The form submits only edited fields, preserving a concurrent change to another field, and reloads the actual saved result.

The settings API uses targeted MongoDB updates; public/admin GET requests do not initialize missing data or mutate settings. Existing setup and valid mutations initialize the database default NutDeli only when absent. Public settings expose only shopName, logoUrl and the current shippingFee. ShopBrand is reused in the actual homepage header and admin preview; missing logos retain the configured name, and the homepage document title also follows the current name. Submitted script-like text remains text.

Logo uploads inherit shared authorization/origin/CSRF checks before bounded multipart parsing, reuse ticket06 Sharp/mediaStorage validation and persistent generated WebP storage, and never accept caller paths or adopted media IDs. An atomic MongoDB swap returns the actual displaced settings-owned reference for post-commit cleanup, preserving concurrent winning uploads and Product gallery files. Controlled public retrieval serves only the current logo reference. ADR0013 documents the settings/quote/Order snapshot contract; quote/checkout and historical Order integration remain explicitly assigned to tickets09/10/14.

Validation in the isolated settings suite (API4013 / web3013), 2026-12-05:

- TDD reds: missing admin settings returned404; missing logo upload returned404; browser navigation lacked the settings entry; public logo and configured document title were absent; an open form overwrote a concurrent name change. Each was followed by a passing behavior slice. Review also added a failing GET-side-effect case before fixing read-only behavior.
- npm.cmd ci completed: 383 packages added, zero reported vulnerabilities.
- npm.cmd run test:api: 42/42 passed on the final API code. Five new settings cases cover defaults/save/reload, fee/name/allowed-field validation, public projection, GET non-mutation, rights/CSRF/origin before malformed multipart parsing, signature/MIME/decode/size/dimension/count/field rejection, concurrent logo/name/fee writes, Product media isolation and an actual HTTP API-instance restart preserving saved values and referenced image bytes.
- $env:TEST_PRODUCTION='true'; npm.cmd run test:browser: 32/32 passed on desktop/mobile after public logo/title integration, including all existing auth/password/catalog/gallery/variant/home behavior.
- After the final isolated form concurrency fix: $env:TEST_PRODUCTION='true'; npm.cmd run test:browser -- tests/browser/shop-settings.test.ts: 6/6 passed on desktop/mobile, including all four settings cases from the regression run plus concurrent independent-field preservation in both directions.
- npm.cmd run typecheck and npm.cmd run lint passed on final code. Both production workspace builds passed; the web build used API_INTERNAL_URL=http://127.0.0.1:4013. git diff --check passed.
- An earlier development browser run passed3/4: first cold route compilation exceeded the existing5-second assertion window. Production checks passed without increasing assertion timeouts.

Media and MongoDB are not one transaction; an abrupt process/filesystem failure can leave an unreferenced file, as documented for gallery media. Whole-system rebuild/restart and historical Order/quote acceptance remain with ticket14. Owned test servers stopped; worktree retained for the root merger.


### Integration follow-up: ticket07 storefront

Merged integration/shop-mvp at ee34816656e7795c4742e9cbf5469c2a8ec90723 into this feature branch. Resolved conflicts by composing the configured ShopBrand header and generated shop-name metadata with ticket07's query-aware Suspense Product grid, SSR detail route and Carousel styles. Both public catalog/media routes and settings/logo routes remain mounted with their separate visibility/authentication rules. README, map and ADR0006 retain both features.

Extended the existing storefront browser journey through the approved real API boundary: publish a Product, save a configured shop name/fee and upload a logo, observe that logo/name/title beside the published grid, then open the SSR detail, choose an option and exercise desktop/mobile gallery navigation.

Combined checks in the same isolated settings suite:

- npm.cmd run test:api: 47/47 passed.
- npm.cmd run typecheck passed; after the added integration assertions, node node_modules/typescript/bin/tsc -p tsconfig.tools.json also passed. npm.cmd run lint passed on final code.
- $env:API_INTERNAL_URL='http://127.0.0.1:4013'; npm.cmd run build: both production builds passed.
- $env:TEST_PRODUCTION='true'; npm.cmd run test:browser -- tests/browser/home.test.ts tests/browser/shop-settings.test.ts tests/browser/storefront.test.ts: 18/18 passed on desktop/mobile, including configured SSR branding, missing settings, admin persistence/validation/concurrency, published paging/private-link denial, product gallery and availability feedback.
- git diff --check passed. Owned API4013/web3013 listeners stopped after Playwright; worktree retained for the root merger.
