# Bàn giao NutDeli local và bằng chứng nghiệm thu

Hoàn tất ngày2026-12-06: cả14ticket đã resolved trên integration/shop-mvp. Independent Standards/Spec review và tất cả findings đã sửa; [final-review.md](final-review.md) giữ nguyên hai báo cáo cùng từng resolution. Sourcefix f2497f3 tích hợp bằng c3bea2c; build production cuối dùng API4000 và đã smoke tại3000/4000. Dữ liệu,20ảnh và credential chủ shop giữ nguyên. Các lượt nghiệm thu2026-12-05 được giữ dưới đây làm lịch sử.

## Post-review verification — 2026-12-06

Both independent reports are preserved under separate Standards/Spec axes in [final-review.md](final-review.md). All findings are fixed: positive public detail queries/published predicate, Unicode Cc branding validation, shared catalog request lifecycle and identity-only success audit events for publication/variants/gallery.

- Actual HTTP/MongoDB full suite **87/87**, zero failures/skips (104.348s); meaningful Unicode and audit red→green tests, targeted public catalog 10/10.
- Typecheck/lint and both production builds passed; build target explicitly 4015. Complete compiled Chrome suite **84/84** (42 desktop/42 mobile,4.3m), including timeout/retry, stale results, back/forward, criteria reset, auth, SSR and stable keyboard focus.
- Initial browser run 83/84 failed because a global label selector included a hidden streamed Suspense fragment after reload. Retained trace confirms one visible form plus DIV[hidden][id=S:4]. The test now scopes to accessible main and asserts exactly one visible price control; targeted reload 2/2 then full 84/84 passed. No application source/build change or extended timeout for this test-only correction.
- Actual private-value scan passed188 source files/43 browser assets; whitespace diff check passed. All raw logs/initial failure trace and diagnosis are under canonical .runtime/research/review-*. Owned review servers stopped; ports 4015/3015 free.
- Review fixtures remained in the pre-provisioned guarded test database/media API 4015/web 3015. Previous isolated persistence stop/build/start and safe-seed evidence below remains historical and was not unnecessarily repeated. Canonical application DB/media/owner credentials were not fixtures.

Ticket14 is resolved: root integrated the fixes, built normalAPI4000, passed canonical3000/4000 read-only smoke, confirmed exact data/media/credential digests and deregistered/cleaned all15featureworktrees. One empty directory remains Windows-locked; details below.

## Kết quả thực thi — lịch sử 2026-12-05

Lệnh chạy tại worktree `D:/DannyStore/.worktrees/14-integration-build-handover`. Môi trường test đã được cấp riêng: API 4014/web 3014, database `nutdeli_test_acceptance`, upload trong canonical `.runtime/test-uploads/acceptance`. Không dọn DB phát triển, không dùng Order thật làm fixture. API/browser chạy tuần tự trên suite này.

| Lệnh                                                                                             | Kết quả quan sát                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm.cmd ci --prefer-offline`                                                                    | 383 packages, audit 387, 0 vulnerabilities; dùng đúng một install session                                                                                                                                                            |
| `npm.cmd run db:verify`                                                                          | Authenticated scoped access; anonymous/cross-DB bị từ chối; replica-set transaction commit và rollback thực sự đạt                                                                                                                   |
| `node --env-file=.env.test --import tsx --test tests/api/demo-seed.test.ts` trước implementation | Red: CLI seed chưa tồn tại (ERR_MODULE_NOT_FOUND)                                                                                                                                                                                    |
| Cùng lệnh sau implementation                                                                     | Green: 1/1 qua actual CLI + HTTP; rerun giữ Product/category/settings/logo/Order/media/session/password đã thay đổi                                                                                                                  |
| `npm.cmd run test:api`                                                                           | **85/85**, không skip/fail; lần cuối 48.4 giây, gồm seed test mạnh hơn với stock 20→19 và hai seed rerun đồng thời                                                                                                                   |
| `npm.cmd run typecheck`                                                                          | API, web, contracts và tools/tests đạt                                                                                                                                                                                               |
| `npm.cmd run lint`                                                                               | Đạt                                                                                                                                                                                                                                  |
| `$env:API_INTERNAL_URL='http://127.0.0.1:4014'; npm.cmd run build`                               | Express TypeScript và Next production đạt. Lần đầu đã phát hiện root resolve Next sai; thêm `turbopack.root` theo vị trí config, sau đó build đạt                                                                                    |
| `$env:TEST_PRODUCTION='true'; npm.cmd run test:browser`                                          | **82/82**, 41 desktop + 41 mobile, 4.0 phút, không retry/fail/skip; compiled Express + `next start`                                                                                                                                  |
| `npm.cmd run test:browser -- tests/browser/integration.test.ts`                                  | **2/2** creation-to-purchase trace. Chạy lại sau khi bổ sung chờ gallery/image decode để ảnh bằng chứng không chụp lúc navigation loading                                                                                            |
| `npm.cmd run test:production:persistence`                                                        | Đạt: compiled API/Next; login/detail thật trong Chrome; mua 1 đơn giả; stop cả hai, rebuild cả hai, start lại; HTTP Product/stock/Order/settings và hash bytes ảnh bằng nhau; session còn hiệu lực; retry trả cùng code, vẫn 1 Order |
| `node --env-file=.env.test --import tsx --test tests/api/discovery.test.ts`                      | 4/4; chuẩn bị fixture riêng cho đo query/payload                                                                                                                                                                                     |
| `node --env-file=.env.test scripts/explain-catalog.mjs`                                          | 107 Product, 106 published; executionStats thực, bảng dưới                                                                                                                                                                           |
| `node --env-file=.env.test scripts/observe-catalog-http.mjs`                                     | HTTP compiled app thực; response bị giới hạn, projection không có description/variants/revision/inventory/status; bảng dưới                                                                                                          |
| `node scripts/scan-private-values.mjs`                                                           | PASS đối chiếu actual private database/session/owner values từ env/credential với source và `.next/static`; không in giá trị                                                                                                         |
| `npm.cmd run seed:demo` trên `.env` phát triển đã xác minh target                                | Lần đầu chèn 10, lần hai chèn 0; chỉ insert-missing, không cập nhật dữ liệu đã có                                                                                                                                                    |
| Read-only canonical compiled HTTP check                                                          | 8 published Product, 16 WebP trả 200, 0 Order giả trong database phát triển                                                                                                                                                          |

Root đã so sánh snapshot digest trước/sau seed: **mọi document settings/Admin hiện hữu và file owner credentials giữ nguyên chính xác**, database phát triển có 10 Product và 0 Order. Bằng chứng riêng ngoài Git: canonical `.runtime/pre-seed-state.json`. Seed test riêng đã mua hàng rồi kiểm tra stock 19 được giữ qua rerun, nên seed không bù tồn đã tiêu thụ. Seed không truy cập collections authentication hay Orders.

Logs thực nằm ngoài Git ở canonical `D:/DannyStore/.runtime/`: `acceptance-api-14-final.log`, `acceptance-build-14.log`, `acceptance-browser-14.log`, `acceptance-integration-browser-14-final.log`, `acceptance-persistence-14.log`, `acceptance-discovery-14.log`, `acceptance-explain-14.jsonl`, `acceptance-payload-14.jsonl`. Logs/ảnh chỉ dùng dữ liệu tổng hợp của suite, không chứa credential chủ shop hay khách thật.

## Đối chiếu yêu cầu với seam đã chạy

Các tên file dưới đây nằm tại `tests/api/` hoặc `tests/browser/`; toàn bộ được thực thi trong các lượt 85/85 API và 82/82 production browser ở trên. Bảng là đường dẫn tới bằng chứng hành vi, không phải thay thế kết quả chạy test.

| Yêu cầu/ticket/user stories            | Bằng chứng API + production browser                                                                                                                                                                                                                                                                                                                                                                                         |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01 foundation; 1–2,45–50               | `settings`, `provision`, `home`, `db:verify`: branding DB/SSR/theme/hydration, private provision; build/runtime và restart helper                                                                                                                                                                                                                                                                                           |
| 02–03 auth; 23–28,45                   | `auth`, `password`, `provision`: anonymous tất cả route; login rotation, replay/logout, idle30m/absolute8h trước TTL, version revocation/races, reset CLI/current-password, cookies HTTPS/local, trusted Origin/Referer/CSRF, account/IP + aggregate throttling, 400/413 generic errors                                                                                                                                     |
| 04–05 catalog/options; 29–34,42        | `catalog`, `variants`: actual create/edit/hide/reload; literal HTML; bounds, pre-order estimate và retained internal stock; stale revision không ghi đè deduction checkout                                                                                                                                                                                                                                                  |
| 06–07 gallery/publish; 3,7–11,30,35–37 | `gallery`, `storefront`: MIME/signature/decode/size/pixel/count constraints, metadata strip, concurrent không vượt5, thumbnail/reorder/delete/ownership; publish invariants và races, hidden/draft exclusion, SSR/text, selected thumbnail và swipe mobile                                                                                                                                                                  |
| 04,07,08,11 bounded lists; 4–6,51–54   | `catalog`, `storefront`, `discovery`, `admin-orders`: public24/admin50/cap100; reject 0/âm/lẻ/>100/overflow/nonnumeric/repeated/array/operators; 10-at20, zero(totalPages0), partial/beyond-end; filtering/sort toàn scope và ID tie-break, positive projections                                                                                                                                                            |
| 04,08,11 FE lists; 51–54               | Browser `catalog`, `discovery`, `admin-orders`: URL/reload/history/reset, delayed **real** API responses bỏ kết quả cũ, retry/empty không loop, larger virtualized Product/135-Order fixture, ID-correct action và keyboard focus qua scroll/save/hide/page                                                                                                                                                                 |
| 09 cart/quote; 12–16,22                | `cart`: persistence/add/change/remove/corrupt storage; immediate estimate và authoritative quote; no reservation; unavailable/hidden; quantities/lines/money bounds; delayed old quote không thay lượng mới                                                                                                                                                                                                                 |
| 10 COD/snapshots; 16–22,42–43          | `checkout`: có sẵn, đặt trước, mixed; one fee/together promise; recipient validation; server recomputation; **giá tăng/phí giảm tổng không đổi vẫn xác nhận rõ**; names/options/mode/preparation/shop/fee immutable                                                                                                                                                                                                         |
| 10 concurrency/privacy; 20–21,43,45    | API `checkout`: last-unit race; mixed carts có private first line và shared scarce line rollback toàn bộ; forced insertion failure rollback; concurrent same attempt tạo1/trừ1; wrong body/secret không tiết lộ code/recipient; retry sau catalog/fee/stock đổi. Browser mất response **sau real commit**, reload, đổi giỏ, retry canonical saved attempt; code/ObjectID không đủ đọc, capability không có admin permission |
| 11–12 lifecycle/restore; 38–42         | `admin-orders`, `order-returns`: valid/stale/invalid transitions, completed/COD; cancel pending/confirmed; received-return shipping + boolean true, UI checkbox unchecked; original tracking survives hide/inactive/pre-order; original pre-order không numeric stock; concurrent/repeated credit một lần; invalid second identity/balance/storage failure rollback earlier writes và status                                |
| 13 settings; 2,44                      | `shop-settings`: name/fee0/logo edit/reload/front storefront; full logo processor; concurrent replacements bảo toàn winner/Product media; dirty-field save không ghi đè field khác; checkout tests chứng minh đổi fee cần quote mới và old Order snapshot giữ nguyên                                                                                                                                                        |
| 14 actual cross-feature trace          | Browser `integration`: authenticated HTTP tạo Category/Product/**24-hex variant IDs returned by API**/gallery/publish → UI search → product/cart/reload/checkout → admin UI confirmed/shipping/completed. Browser `order-returns` cũng tạo catalog thật rồi mixed checkout → cancel/physical return; không chỉ dùng fixture32hex                                                                                            |
| 14 seed/persistence/handover; 45–50    | CLI `demo-seed` qua HTTP, `production-persistence`, actual secret scan, read-only canonical check, README tiếng Việt và doc này; formal review đã resolved; xem kết quả cuối bên dưới                                                                                                                                                                                                                                                            |

## Query và payload đã đo

Fixture discovery: 107 Product/106 published; limit20, không hints. Không plan nào trong 9 shape đo được dùng COLLSCAN hoặc blocking SORT. Đây là quan sát fixture nhỏ, không phải throughput benchmark hoặc bảo đảm cho hàng triệu record.

| Shape                              | Winning item index                          | Keys / docs examined | Items returned |
| ---------------------------------- | ------------------------------------------- | -------------------: | -------------: |
| Global newest                      | `status_1_createdAt_-1__id_-1`              |              20 / 20 |             20 |
| Category newest                    | `status_1_categoryId_1_createdAt_-1__id_-1` |              20 / 20 |             20 |
| Global price asc/desc              | `status_1_priceFrom_1__id_1`                |              20 / 20 |             20 |
| Category price desc                | `status_1_categoryId_1_priceFrom_1__id_1`   |              20 / 20 |             20 |
| Price range + newest               | `status_1_createdAt_-1__id_-1`              |              20 / 20 |             20 |
| Literal name “Hạt”                 | `status_1_createdAt_-1__id_-1`              |              95 / 95 |             20 |
| Category + name + range/price desc | `status_1_categoryId_1_priceFrom_1__id_1`   |              20 / 20 |             20 |
| Global price page5/skip80          | `status_1_priceFrom_1__id_1`                |             100 / 20 |             20 |

Count global dùng COUNT_SCAN: 106 keys/0 docs; category: 30/0; range:106/0; literal-name count cần 106 keys/106 docs; combined cần30/30. Count trả một grouped result, không phải số Product đó. Hai phép read items/count trong catalog không cam kết snapshot giữa các write đồng thời. Substring vẫn scan candidates; offset sâu vẫn tốn thêm keys. Xem [ADR0008](adr/0008-public-catalog-discovery.md).

HTTP JSON bytes thực từ cùng fixture, chưa nén; image URLs trong summary chỉ trỏ selected thumbnail:

| Query         | Status | Items / limit | total / totalPages | Bytes |
| ------------- | -----: | ------------: | -----------------: | ----: |
| Mặc định      |    200 |       24 / 24 |            106 / 5 |  6658 |
| limit20       |    200 |       20 / 20 |            106 / 6 |  5558 |
| limit100      |    200 |     100 / 100 |            106 / 2 | 27549 |
| limit20/page6 |    200 |        6 / 20 |            106 / 6 |  1708 |
| Không khớp    |    200 |        0 / 20 |              0 / 0 |    57 |
| limit0        |    400 |             — |                  — |   116 |

Bytes thay đổi theo tên/IDs/dữ liệu; đây là số đo cụ thể, không giới hạn bytes tổng quát. Request/page cap không giới hạn tổng chi phí count hoặc substring, cũng không thay thế load test.

## Ảnh bằng chứng và giới hạn còn lại

Ảnh tại `D:/DannyStore/.runtime/acceptance/integration14/`:

- `desktop-storefront.png`, `mobile-storefront.png`;
- `desktop-product.png`, `mobile-product.png` (chờ tương tác radio/gallery visible và ảnh decode trước capture);
- `desktop-admin-products.png`, `mobile-admin-products.png`;
- `desktop-admin-order.png`, `mobile-admin-order.png` (chỉ khách thử nghiệm tổng hợp).

Root inspect hình; cookie/token và URL capability không nằm trong screenshot. Receipt tests tắt artifacts. Product screenshot đầu tiên bị navigation loading thay thế trong lúc capture; đã bổ sung chờ trạng thái thật và chạy lại trace cả desktop/mobile, giữ file cùng tên làm bằng chứng cuối.

Independent Standards/Spec review, mọi resolution và canonical delivery gate đã hoàn tất. Build bàn giao chốt API4000; không dùng output test4014/4015 để chạy shop. Bằng chứng cuối ở phần dưới.

Giới hạn đã biết: mới kiểm tra Chrome desktop và viewport/touch iPhone13 giả lập, chưa có thiết bị iOS/Safari thật; local HTTP là ngoại lệ có kiểm soát, HTTPS/public hosting chưa triển khai; không external penetration/load test; COD/carrier events do Admin xác nhận thủ công. Filesystem và Mongo không có transaction chung: crash giữa ghi file và tham chiếu có thể để orphan, nên backup DB/media cùng nhau. Khôi phục backup thực tế chưa diễn tập trong ticket này. Tính đúng không suy ra từ requirements approval; bằng chứng trên là các lệnh đã chạy.


## Nghiệm thu cuối tại checkout chính — 2026-12-06

Final verification 2026-12-06: source fixes f2497f3 integrated by c3bea2c; actual API87/87 and compiled production Chrome84/84 (42 desktop/42 mobile), typecheck/lint and both builds pass. Canonical production build explicitly targets API4000; npm.cmd run test:production passes real Express/Next SSR, proxy, Mantine styles and Chrome hydration at3000/4000. Actual private-value scan passes188 source files/43 browser assets. Read-only delivered HTTP verifies8 published Products at limit20/total8/totalPages1,16 WebP responses and anonymous admin401. Exact original record/media/owner-credential digests remain unchanged:10Products,0Orders,settings1,Admin1,20media files. All 15 temporary feature worktrees are deregistered and their source/dependencies removed. Windows retains 1 empty locked directories (01-project-foundation); they contain no files or Git metadata. No unrelated process was terminated.

| Lệnh / kiểm tra | Kết quả |
| --- | --- |
| `API_INTERNAL_URL=http://127.0.0.1:4000` + `npm.cmd run build` | Express và Next production đạt tại D:/DannyStore |
| `npm.cmd run test:production` | Compiled Express/Next, real settings, SSR, same-origin proxy, Mantine/Chrome hydration đạt; chỉ đọc DB shop |
| `node scripts/scan-private-values.mjs` |188source/43browserassets, không thấy actual configured secrets |
| Read-only HTTP probe qua Next3000 |8published, limit20/total8/pages1;16WebP200; private inventory absent; admin anonymous401 |
| Digest snapshot comparison |10Product/0Order/settings1/Admin1 và20media bytes, private owner credential-file giữ nguyên |
| Worktree cleanup |15feature worktrees gỡ Git và dọn contents; canonical checkout/runtime/branch history giữ lại |

Ứng dụng production đã khởi động ẩn tại http://127.0.0.1:3000; Admin tại `/admin/login`. Thông tin PID/log của phiên bàn giao nằm ở `.runtime/application-processes.json`, `delivered-api.*.log` và `delivered-web.*.log`; credential chỉ nằm trong file riêng `.runtime/admin-credentials.json`. Nếu khởi động lại, dùng hướng dẫn README sau khi dừng phiên đang chạy. Không reset/seed lại để sửa lỗi build.

Logs cuối: `.runtime/final-delivery-build.log`, `final-delivery-smoke.log`; chi tiết review/test trong `.runtime/research/`. All 15 temporary feature worktrees are deregistered and their source/dependencies removed. Windows retains 1 empty locked directories (01-project-foundation); they contain no files or Git metadata. No unrelated process was terminated.
