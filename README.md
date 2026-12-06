# NutDeliStore

Shop bán hạt bằng tiếng Việt: Next.js App Router + Mantine → Express REST API → MongoDB local có xác thực và replica set. Khách mua không cần tài khoản, thanh toán COD; một Admin quản lý sản phẩm, tồn kho, đơn và cấu hình shop. Bản bàn giao chạy local, chưa triển khai Internet.

## Chuẩn bị trên Windows

Cài Node.js **24.11+ thuộc nhánh 24.x**, npm 11, Git, MongoDB Community 8.2 và Chrome. Dự án đang dùng Next 16.5.0, React 19.3.1, Mantine 9.9.0, Express 5.3.0 và MongoDB driver 7.10.0; phiên bản chính xác nằm trong `package-lock.json`. Dùng PowerShell ở thư mục gốc repository:

```powershell
npm.cmd ci --prefer-offline
npm.cmd run db:setup
npm.cmd run db:verify
npm.cmd run seed:demo
```

Dùng `npm.cmd` vì execution policy của máy có thể chặn `npm.ps1`. MongoDB mặc định ở `C:/Program Files/MongoDB/Server/8.2/bin/mongod.exe`; nếu khác, đặt `MONGOD_PATH` riêng trên máy. `db:setup` tạo instance riêng tại loopback **27018**, replica set `nutdeli-local`, database ứng dụng `nutdeli` và database test riêng. Nó không sửa MongoDB dùng chung trên 27017 và không dừng tiến trình lạ khi trùng cổng. `db:verify` thực sự kiểm tra đăng nhập database, từ chối anonymous/cross-database và commit/rollback transaction; chỉ ping thành công chưa đủ cho checkout.

Lần đầu setup sinh `.env`, `.env.test`, `apps/web/.env.local` với giá trị bí mật ngẫu nhiên. Setup lại giữ dữ liệu và các file hiện có. Một worktree mới có thể chạy setup để có môi trường riêng mà dùng cùng instance. Không commit, chụp màn hình hoặc gửi các file này. `npm.cmd run db:start` khởi động lại instance đã tạo; `npm.cmd run db:stop` chỉ dừng instance của dự án.

## Cấu hình môi trường

Các file `.env.example` chỉ chứa placeholder. API đọc `.env`; công cụ test đọc `.env.test`; Next đọc `apps/web/.env.local` hoặc biến môi trường của tiến trình. Không đưa bí mật vào biến `NEXT_PUBLIC_*` hay shared contracts.

| Biến               | Ý nghĩa                                                                                  |
| ------------------ | ---------------------------------------------------------------------------------------- |
| `MONGODB_URI`      | URI có username/password và replica set, chỉ dùng phía server                            |
| `MONGODB_DB`       | Database ứng dụng `nutdeli`, hoặc database test được helper cấp                          |
| `API_PORT`         | Express loopback, bình thường `4000`                                                     |
| `WEB_ORIGIN`       | Origin frontend tin cậy, chính xác scheme/host/port, bình thường `http://127.0.0.1:3000` |
| `SESSION_SECRET`   | Bí mật riêng tối thiểu 32 ký tự; không dùng mẫu có sẵn                                   |
| `COOKIE_SECURE`    | `false` chỉ cho HTTP loopback; HTTPS phải dùng `true`                                    |
| `UPLOAD_DIR`       | Đường dẫn tuyệt đối tới media bền vững, ngoài worktree/build/webroot                     |
| `API_INTERNAL_URL` | Next server và proxy `/api`; bình thường `http://127.0.0.1:4000`                         |
| `TEST_WEB_PORT`    | Cổng frontend của suite, helper ghi trong `.env.test`                                    |

**Build và start Next phải dùng cùng `API_INTERNAL_URL`.** Destination của rewrite `/api` được chốt lúc build. Đổi từ API test 4014 về 4000 phải build lại. `turbopack.root` được tính từ vị trí `apps/web/next.config.ts` tới gốc monorepo để resolve được package trong worktree và checkout thông thường.

## Tài khoản Admin riêng

Không có đăng ký công khai hoặc mật khẩu mặc định. Tạo file JSON UTF-8 riêng với `username` và `password`, lưu dưới canonical `.runtime/` với quyền filesystem riêng. Username dài 3–80, ký tự thường/số/`._@-`, bắt đầu bằng chữ hoặc số; password dài 12–128. Đường dẫn hiện tại của chủ shop là `D:\DannyStore\.runtime\admin-credentials.json`; mở file riêng trên máy để xem, không in ra terminal/log/chat.

```powershell
npm.cmd run admin:provision -- --file D:\DannyStore\.runtime\admin-credentials.json
```

Lệnh chỉ tạo Admin khi chưa tồn tại, dùng Argon2id (64 MiB, 3 lần, 1 lane), từ chối ghi đè tài khoản đã có và không in thông tin đăng nhập. File chủ shop hiện có phải được giữ nguyên khi seed hoặc test.

Đăng nhập tại `/admin/login`. Đổi mật khẩu ở `/admin/password` cần mật khẩu hiện tại; thành công thu hồi mọi phiên và yêu cầu đăng nhập lại. Khi cần khôi phục, tạo **file riêng khác** dưới `.runtime/`, dùng đúng username hiện có và mật khẩu mới:

```powershell
npm.cmd run admin:reset-password -- --file D:\DannyStore\.runtime\admin-reset.json
```

Reset dùng database trong `.env` của thư mục đang chạy; kiểm tra đúng shop trước khi chạy. Nó không tạo tài khoản, không đổi username, chỉ thay hash và tăng `authVersion`, rồi thu hồi mọi phiên. Xóa file khôi phục khi không cần nữa; file provision gốc giữ nguyên nhưng mật khẩu trong đó có thể đã cũ. Không truyền mật khẩu qua tham số shell.

Session opaque nằm trong MongoDB, cookie host-only/HttpOnly/SameSite=Lax. Mỗi request kiểm tra hết hạn **30 phút không hoạt động / tối đa 8 giờ** và `authVersion`; TTL chỉ dọn dữ liệu. Logout thu hồi tất cả phiên của Admin duy nhất. Giới hạn đăng nhập trong cửa sổ 15 phút: **5 thất bại theo account/IP**, **30 tổng lần theo IP**. Login yêu cầu JSON, exact trusted Origin (hoặc Referer hợp lệ) và `X-CSRF-Token: login`; mutation sau login cần CSRF riêng của phiên. Mọi route `/api/admin` được bảo vệ ở API trước handler và trước đọc multipart, kể cả khi gọi trực tiếp mà bỏ qua UI.

Ngoại lệ cookie HTTP chỉ dành cho `localhost`/loopback local. Trước public hosting phải có HTTPS, `COOKIE_SECURE=true`, origin thực và kiểm tra triển khai riêng. Build local thành công không chứng minh đã sẵn sàng public deployment.

## Demo seed và dữ liệu thật

`npm.cmd run seed:demo` chèn **10 Product** có ID cố định theo namespace demo: 8 công khai, 1 nháp, 1 ẩn; ba danh mục; mỗi Product có hai ảnh minh họa, một quy cách có sẵn, một đặt trước và một inactive. Có ví dụ hết tồn; các quy cách đặt trước có thời gian chuẩn bị. Ảnh SVG tự vẽ/CC0 trong [assets/demo](assets/demo/README.md) được chuyển thành WebP; không cần tài khoản hay ảnh trả phí. Đây là dữ liệu học; chủ shop cần thay mô tả, ảnh, giá và thông tin thực phẩm trước khi kinh doanh.

Seed chỉ `$setOnInsert` những record còn thiếu; Product đã có được bỏ qua toàn bộ. Chạy lại không đổi tên/mô tả/danh mục/ảnh/giá/trạng thái/tồn đã bán, không bù lại tồn, không đổi logo/phí/tên shop đã sửa, không đổi mật khẩu/phiên hoặc xóa Order. Không dùng seed để reset shop. `seed:settings` chỉ khởi tạo cấu hình còn thiếu nếu chưa cần demo. Seed không tự provision Admin.

Dữ liệu MongoDB, keyfile và trạng thái owner của instance nằm ở **canonical `.runtime/mongo/`**, upload ở **canonical `.runtime/uploads/`** (ở máy này là `D:/DannyStore/.runtime/`), ngoài worktree, `dist`, `.next` và webroot. Không xóa runtime để sửa lỗi build. Test dùng database và media riêng dưới `.runtime/test-uploads/<suite>`; không dùng đơn thật làm fixture.

Backup database và media **cùng một thời điểm**: dừng API/web, chạy `db:stop`, sao lưu riêng toàn bộ `.runtime/mongo/`, `.runtime/uploads/`, các env và file credential cần thiết sang nơi có quyền riêng, rồi `db:start` và khởi động app. Không copy trực tiếp WiredTiger đang chạy như một backup nhất quán; nếu backup online, dùng công cụ MongoDB phù hợp và kiểm tra phục hồi. Không lưu backup có bí mật trong Git. Dự án không cung cấp lệnh wipe database phát triển; chỉ các fixture có guard `nutdeli_test...` được phép dọn database test.

## Chạy development và production

Hai terminal tại repository root:

```powershell
npm.cmd run dev:api
```

```powershell
npm.cmd run dev:web
```

Mở `http://127.0.0.1:3000`; health API tại `http://127.0.0.1:4000/api/health`, cấu hình public tại `/api/settings`. Admin: `/admin/login`, `/admin/products`, `/admin/categories`, `/admin/orders`, `/admin/settings`, `/admin/password`.

Kiểm tra rồi build cả hai app:

```powershell
npm.cmd run typecheck
npm.cmd run lint
$env:API_INTERNAL_URL='http://127.0.0.1:4000'
npm.cmd run build
```

Start output đã build bằng hai terminal:

```powershell
npm.cmd run start:api
```

```powershell
$env:API_INTERNAL_URL='http://127.0.0.1:4000'
npm.cmd run start:web
```

`start:api` chạy `apps/api/dist/server.js`; `start:web` chạy `next start`, không phải dev server. API dùng cùng database/media qua rebuild. Dừng bằng Ctrl+C tại terminal tương ứng. Build không reset dữ liệu. Smoke bình thường chỉ đọc development data:

```powershell
npm.cmd run test:production
```

Smoke này cần build target 4000 và cổng 3000/4000 rảnh; nó tự start/stop server, kiểm tra settings thật, SSR, proxy, Mantine styles và Chrome hydration. Nó không tạo đơn giả hoặc dọn database phát triển.

## Test riêng, kể cả production

Các test dùng HTTP API/MongoDB thật và Chrome desktop/mobile. Mỗi suite có DB/user/media/cổng riêng; helper dùng quyền owner chỉ để cấp test identity giới hạn vào đúng database. Không chạy hai bộ fixture trên cùng suite cùng lúc. Test API và browser phải chạy **tuần tự**:

```powershell
npm.cmd run db:test-env -- acceptance 4014 3014
npm.cmd run test:api
$env:API_INTERNAL_URL='http://127.0.0.1:4014'
npm.cmd run build
$env:TEST_PRODUCTION='true'
$env:ACCEPTANCE_SCREENSHOT_DIR='D:\DannyStore\.runtime\acceptance\integration14'
npm.cmd run test:browser
npm.cmd run test:production:persistence
node scripts/scan-private-values.mjs
Remove-Item Env:TEST_PRODUCTION
Remove-Item Env:ACCEPTANCE_SCREENSHOT_DIR
Remove-Item Env:API_INTERNAL_URL
```

`db:test-env` ghi `.env.test` của worktree; tên suite chỉ dùng chữ thường/số/gạch dưới. Playwright từ chối tái sử dụng server có sẵn ở cổng test. `test:production:persistence` yêu cầu DB `nutdeli_test...` và cổng test rảnh, tạo dữ liệu giả trong đúng test DB, chạy API compiled + Next production, tạo một đơn, dừng **cả hai** server, build lại, start lại và so sánh qua HTTP Product/tồn, Order, settings và bytes ảnh. Cookie/session và retry đơn cũ cũng phải còn đúng. Công cụ tự dọn các tiến trình nó tạo. Lệnh này không được chạy với `.env` phát triển.

Chạy riêng một seam khi sửa tính năng, ví dụ:

```powershell
node --env-file=.env.test --import tsx --test tests/api/checkout.test.ts
npm.cmd run test:browser -- tests/browser/checkout.test.ts
```

Browser test default dùng dev server; `TEST_PRODUCTION=true` dùng output đã build. Không chạy API fixture trong lúc browser đang dùng cùng DB. Receipt tests tắt trace/video/screenshot vì URL fragment là capability riêng. Ảnh acceptance chỉ có catalog và dữ liệu khách giả, lưu ngoài repository. Script scan so giá trị bí mật **thật** trong env/file credential riêng với source và browser assets; chỉ in pass/fail, không in giá trị.

Sau khi test production target 4014, **build lại target 4000** trước khi chạy shop thường. Bằng chứng, lệnh thực thi và giới hạn đo được: [bàn giao/nghiệm thu](docs/handover.md), [ma trận yêu cầu](.scratch/shop-mvp/acceptance.md), [ticket 14](.scratch/shop-mvp/issues/14-integration-build-handover.md).

## Dùng shop

Admin tạo Category và Product nháp, thêm quy cách/ảnh, chọn thumbnail, rồi **Công khai sản phẩm**. Product công khai cần danh mục tồn tại, 1–5 ảnh và ít nhất một quy cách active hợp lệ. Hết tồn vẫn đóng góp vào giá “Từ” nhưng không mua được. Ẩn giữ ID/lịch sử. Form cũ nhận 409 khi revision thay đổi, tránh ghi đè tồn vừa bán. Gallery dùng JPEG/PNG/WebP tối đa 5 MiB, mỗi chiều ≤8192 và ≤25 triệu pixel; backend decode/re-encode WebP, bỏ metadata, không tin filename/MIME riêng lẻ.

Khách tìm/lọc/sắp xếp/phân trang ở storefront rồi chọn quy cách. `/cart` lưu trong localStorage và cho tạm tính ngay; `/checkout` dùng báo giá BE mới nhất và một phí ship cho cả đơn. Đơn trộn có sẵn/đặt trước giao cùng một lần. Giá/phí/mode/thời gian chuẩn bị đổi cần xác nhận rõ, kể cả tổng tiền vẫn bằng nhau. Báo giá không giữ chỗ tồn.

Nếu gửi đơn mất phản hồi, dùng **Gửi lại lần đặt hàng đã lưu**, kể cả sau reload; không xóa storage trong lúc chưa biết kết quả. Backend chỉ tạo một đơn cho cùng purchase attempt. Trang xác nhận `/orders/<code>#<secret>` là liên kết riêng: ai giữ toàn bộ link có thể xem; code/ID đơn riêng không đủ quyền. Không có public order search hay guest tự hủy.

Admin theo **Xác nhận đơn → Bắt đầu giao hàng → Hoàn tất và đã thu COD**. Chỉ hủy trước shipping. Chỉ **Nhận hoàn hàng** khi đang giao và shop đã thực nhận hàng từ đơn giao thất bại; checkbox luôn bắt đầu chưa chọn. Completed là terminal. Hủy/nhận hoàn khôi phục đúng một lần số lượng từng được trừ theo snapshot gốc, kể cả catalog sau đó bị ẩn/chuyển đặt trước; pre-order gốc không cộng/trừ tồn số. Thất bại ở bất kỳ stock write nào rollback cả trạng thái và mọi dòng. COD và sự kiện giao/hoàn do shop xác nhận thủ công, chưa có carrier/payment integration.

Mọi list dùng BE: mặc định public 24/admin 50, cap 100, offset tối đa 1.000.000; từ chối limit/page sai, 0, âm, số lẻ, repeated/array/operator. API trả `items,page,limit,total,totalPages`; 10 kết quả với limit 20 là hợp lệ, không kết quả có totalPages 0, trang vượt cuối rỗng bình thường. Search là literal substring, sort có ID tie-break. URL giữ criteria/page, đổi criteria về trang 1 và bỏ response cũ. Admin virtualize trang lớn; không tải cả collection để lọc tại FE. Xem [ADR0008](docs/adr/0008-public-catalog-discovery.md) cho explain và giới hạn substring/offset.

## Học luồng frontend → database qua checkout

Đọc theo thứ tự sau để thấy ranh giới trách nhiệm:

```mermaid
sequenceDiagram
  participant UI as checkout-content.tsx (Next/Mantine)
  participant HTTP as orders/http.ts (Express)
  participant Service as orders/service.ts
  participant Repo as orders/repository.ts
  participant DB as MongoDB replica set
  UI->>UI: Lưu canonical attempt + hai token trong localStorage
  UI->>HTTP: POST /api/orders qua Next /api rewrite
  HTTP->>HTTP: Kiểm tra keys, IDs, quantity, recipient
  HTTP->>Service: Dữ liệu đã validate
  Service->>Repo: Bắt đầu withTransaction
  Repo->>DB: Đọc retry + catalog/settings trong cùng session
  Service->>Service: Tính quote mới, so fingerprint kinh tế
  Repo->>DB: Conditional $inc trừ tồn và tăng Product revision
  Repo->>DB: Insert Order snapshot + unique attemptKey
  DB-->>Repo: Commit majority (hoặc rollback toàn bộ)
  Service-->>HTTP: Code của Order đã lưu
  HTTP-->>UI: 201 mới / 200 retry / 409 cần xử lý
  UI->>HTTP: GET /api/orders/code + X-Receipt-Secret
  HTTP-->>UI: Receipt DTO riêng, không có stock nội bộ/hash
```

UI: [checkout-content.tsx](apps/web/app/checkout/checkout-content.tsx) quản lý form, xác nhận quote và retry; [cart-provider.tsx](apps/web/app/cart/cart-provider.tsx) lưu giỏ, không quyết định giá có thẩm quyền. [next.config.ts](apps/web/next.config.ts) proxy cùng origin tới Express. [orders/http.ts](apps/api/src/orders/http.ts) kiểm tra input HTTP; [orders/service.ts](apps/api/src/orders/service.ts) quyết định idempotency/quote/snapshot; [orders/repository.ts](apps/api/src/orders/repository.ts) quản lý session/transaction và writes Mongo. [cart/service.ts](apps/api/src/cart/service.ts) đọc giá/fee hiện hành và tính integer VND; [packages/contracts](packages/contracts/src/index.ts) chỉ chứa DTO browser-safe. MongoDB cần replica set vì một checkout có thể ghi nhiều Product và Order; transaction bảo đảm không bán âm hoặc để lại trừ tồn dở dang. Thử đọc test `Overlapping mixed carts...` và `Concurrent retries...` để thấy hợp đồng quan sát từ HTTP.

Quyết định chi tiết nằm ở [GLOSSARY](GLOSSARY.md) và [ADRs](docs/adr/). Bản local không bao gồm hosting, thanh toán online, gửi email/SMS, tài khoản khách hoặc kiểm thử bảo mật toàn diện. Formal review theo standards/spec được ghi riêng trong ticket 14; không suy ra đã hoàn thành chỉ vì requirements được duyệt.


## Trạng thái bàn giao — 2026-12-06

Cả14ticket đã resolved trên `integration/shop-mvp`. Kết quả cuối:87/87 API,84/84 production browser (42desktop/42mobile), typecheck/lint, cả hai build và smoke production canonical4000/3000 đạt. Independent review và toàn bộ findings đã xử lý; xem [báo cáo review](docs/final-review.md) và [bàn giao](docs/handover.md). Dữ liệu/20ảnh/credential chủ shop giữ nguyên.

Phiên bàn giao đang chạy tại http://127.0.0.1:3000; Admin:`/admin/login`. PID/log phiên này nằm trong `.runtime/application-processes.json` và `delivered-{api,web}.*.log`. Khi khởi động lại, dừng phiên đang chạy trước rồi dùng lệnh build/start ở trên.
