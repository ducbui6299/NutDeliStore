# 14: Nghiệm thu toàn hệ thống, production build và bàn giao

**What to build:** Chủ shop nhận ứng dụng NutDeli đã tích hợp đầy đủ, chạy được bằng production build trên máy cùng dữ liệu demo và tài liệu để tự phát triển, kiểm tra và vận hành.

**Blocked by:** [03: Đổi và reset mật khẩu, thu hồi phiên cũ](03-admin-password.md); [08: Tìm kiếm, lọc và sắp xếp sản phẩm](08-catalog-discovery.md); [12: Hủy đơn, nhận hoàn hàng và cộng trả tồn đúng một lần](12-cancel-and-return.md); [13: Admin thay tên shop, logo và phí giao hàng](13-shop-settings.md)

**Status:** resolved

**Owner:** integration/shop-mvp; final local delivery verified2026-12-06.

**Spec:** [NutDeli MVP](../spec.md)

**User stories:** 1, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54.

## Acceptance criteria

- [x] Đối chiếu toàn bộ spec và acceptance đã duyệt; chạy các luồng khách/admin trên desktop/mobile, bao gồm search, gallery, giỏ và ba loại đơn COD.
- [x] Nghiệm thu Mantine/theme/forms/gallery trong production build, không lỗi styles/hydration; react-virtuoso xử lý bảng admin lớn, đúng hành động/focus theo ID và không crash với trang ngắn/rỗng.
- [x] Kiểm tra qua API/browser rằng search/filter/sort/paging do BE thực hiện, mọi request list hữu hạn (mặc định 24/50, tối đa 100), metadata đúng và FE không tải toàn collection rồi xử lý tại chỗ.
- [x] Có bằng chứng cho limit 20 nhưng chỉ có 10 kết quả, 0 kết quả, trang cuối thiếu và trang hợp lệ vượt cuối đều xử lý đúng; limit 0/âm/số lẻ/vượt 100/sai kiểu không mở truy vấn vô hạn hoặc gây 500.
- [x] Kiểm tra global filter/sort nhiều trang, tie-break ổn định, URL/reset trang và response cũ không ghi đè query mới; quan sát payload và truy vấn đại diện để đánh giá giới hạn dữ liệu, không tuyên bố hiệu năng khi chưa đo.
- [x] Chạy regression bảo mật qua API thật: thiếu quyền/CSRF, origin sai, session hết hạn/thu hồi, giới hạn đăng nhập, upload xấu, validation và quyền xem xác nhận đơn.
- [x] Kiểm tra liên chức năng: đổi giá/phí ship cần xác nhận quote mới; đổi tên/logo lên storefront; catalog sửa không đổi đơn cũ; hủy/hoàn không cộng tồn hai lần.
- [x] Typecheck, lint phù hợp và bộ test hành vi đạt; build cả Next.js và Express, khởi động đúng output production rồi chạy smoke mua hàng và admin với MongoDB thật.
- [x] Rebuild/restart không mất dữ liệu hoặc ảnh; cấu hình cookie local HTTP/HTTPS có hướng dẫn rõ, không nhầm local milestone với public deployment đã kiểm tra.
- [x] Có khoảng mười sản phẩm demo đủ quy cách/ảnh/trạng thái, seed chạy lại an toàn, dữ liệu test tách biệt và không tự reset mật khẩu admin hoặc xóa đơn thật.
- [x] README hướng dẫn prerequisites, môi trường, seed/provision/reset, development, test, build/start và lưu dữ liệu; giải thích một luồng UI → API → nghiệp vụ → database cho mục tiêu học.
- [x] Review thay đổi theo spec và chuẩn repo, sửa các phát hiện; báo cáo lệnh đã chạy, kết quả và phần chưa kiểm chứng bằng chứng thực tế, không đánh dấu hoàn thành khi chỉ mới phê duyệt yêu cầu.

## Verification

Kiểm thử hành vi tại các điểm API với MongoDB test riêng và trình duyệt đã duyệt trong spec, theo phạm vi của ticket. Đối chiếu bằng kết quả quan sát qua giao diện/API; không viết test chỉ lặp lại cách triển khai. Ticket cuối bổ sung smoke test production build và nghiệm thu toàn hệ thống.

## Answer / executed verification

Ticket14 is complete: integrated acceptance, independent Standards/Spec review, all findings fixes and canonical production/preservation checks passed. Original reports/resolutions: [docs/final-review.md](../../../docs/final-review.md). Full evidence: [docs/handover.md](../../../docs/handover.md).

### Historical integrated verification — 2026-12-05

- Real API/MongoDB full regression: `npm.cmd run test:api` **85/85**, latest run48.4s, zero failures/skips; seed CLI red→green before full suite.
- Typecheck and lint pass. Both Express and Next production builds pass at API_INTERNAL_URL4014 after fixing explicit monorepo Turbopack root relative to config.
- Complete compiled-server production Chrome browser regression **82/82** (41 desktop/41 mobile,4.0m). Actual admin-created Category/Product/24hex variants/gallery/publish→search/cart/reload/checkout→admin confirmed/shipping/completed trace included; real-created mixed checkout cancel/return traces included in existing returns suite. Stronger gallery-decode screenshot trace rerun **2/2**,22s.
- `npm.cmd run test:production:persistence` passes actual stop/build/start of both outputs with isolated acceptance DB/media: exact HTTP Product/stock/Order/settings and served image hashes preserved; session and duplicate retry preserved, still one Order. The subsequent canonical API4000 build and read-only smoke also passed; see final closure.
- Discovery fixture tests **4/4**, actual explain107 Products/106 published, indexed first20=20keys/20docs; literalname95docs for20; deeper skip80=100keys. HTTP payload default24=6658bytes, limit20=5558, cap100=27549; limits/metadata/empty/partial and projection verified. Raw canonical runtime jsonl plus full tables in handover.
- Safe demo CLI inserts10 Products (8published/1draft/1hidden), owned CC0 illustrations, stable IDs,2gallery images and valid stock/pre-order/inactive variants. Dedicated CLI+HTTP test buys one (20→19), edits catalog/category/name/fee/logo, reruns concurrently and proves exact preservation of catalog/stock/Order/media/settings/session/password. Canonical `.env` target verified then seed inserted10, rerun0; read-only HTTP8products/16images200 and0fakeOrders. Root digest comparison confirms existing settings/Admin docs and owner credential file exact unchanged.
- Actual private env/credential values compared against source and shipped browser assets: PASS without printing values. Canonical runtime/screenshots remain outside Git.
- Eight screenshot paths under `D:/DannyStore/.runtime/acceptance/integration14/`, desktop/mobile × storefront/product/admin-products/admin-order; synthetic customer only. Root inspected visuals; product capture now waits rendered interactive gallery and decoded image.
- README rewritten in Vietnamese for FE learning: prerequisites/npm.cmd, env/auth replica set, safe seed/provision/reset, dev/test/build/start, health URLs, persistence/backup/local HTTP vs HTTPS, concrete UI→Express→service→Mongo transaction trace and Mermaid.

Independent Standards/Spec review completed, all four findings resolved and all canonical delivery gates passed. See final closure below.


## Post-review verification — 2026-12-06

Both independent Standards/Spec reports and all four resolutions are recorded in [docs/final-review.md](../../../docs/final-review.md), preserving the axes separately. Unicode and audit behavior tests each went red→green through actual HTTP/log output. Full API 87/87 (104.348s), compiled production browser 84/84 (42 desktop/42 mobile,4.3m), typecheck/lint/both builds target 4015 and private scan188 source/43 browser assets passed. Public catalog targeted10/10; trace-confirmed hidden Suspense selector correction passed reload 2/2 before full 84/84. Initial83/84 run and diagnosis are retained, not presented as green. Owned review servers stopped, ports 4015/3015 free.

The final criterion is checked and status resolved after source integration, normal4000 production smoke, exact data/media/credential preservation and feature-worktree cleanup. Historical2026-12-05 persistence/seed evidence remains valid; canonical data was never a fixture.


## Comments

### Final closure — 2026-12-06

Final verification 2026-12-06: source fixes f2497f3 integrated by c3bea2c; actual API87/87 and compiled production Chrome84/84 (42 desktop/42 mobile), typecheck/lint and both builds pass. Canonical production build explicitly targets API4000; npm.cmd run test:production passes real Express/Next SSR, proxy, Mantine styles and Chrome hydration at3000/4000. Actual private-value scan passes188 source files/43 browser assets. Read-only delivered HTTP verifies8 published Products at limit20/total8/totalPages1,16 WebP responses and anonymous admin401. Exact original record/media/owner-credential digests remain unchanged:10Products,0Orders,settings1,Admin1,20media files. All 15 temporary feature worktrees are deregistered and their source/dependencies removed. Windows retains 1 empty locked directories (01-project-foundation); they contain no files or Git metadata. No unrelated process was terminated.

Canonical logs: `.runtime/final-delivery-build.log`, `final-delivery-smoke.log`; review logs under `.runtime/research/`. Local application: http://127.0.0.1:3000; Admin:/admin/login. Private owner credentials remain in canonical `.runtime/admin-credentials.json`; values are never included in source/docs/chat.
