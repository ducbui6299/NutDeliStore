# 06: Upload ảnh, sắp xếp thư viện và chọn thumbnail

**What to build:** Quản trị viên upload và quản lý thư viện ảnh cho sản phẩm nháp, sắp xếp ảnh và dùng radio để chọn thumbnail từ cùng bộ ảnh. Ảnh được lưu bền vững và phục vụ qua API.

**Blocked by:** [04: Admin quản lý danh mục và soạn sản phẩm nháp](04-draft-catalog.md)

**Status:** resolved

**Spec:** [NutDeli MVP](../spec.md)

**User stories:** 35, 36, 37.

## Acceptance criteria

- [x] Admin thêm/xóa/đổi thứ tự tối đa năm ảnh trên mỗi sản phẩm; có đúng một thumbnail khi thư viện không rỗng, mặc định là ảnh đầu tiên.
- [x] Radio chọn thumbnail lưu được vào database; xóa thumbnail thì chọn ảnh còn lại đầu tiên. Sản phẩm nháp có thể chưa có ảnh; điều kiện công khai thuộc ticket 07.
- [x] Chỉ nhận JPEG/PNG/WebP tối đa 5 MB mỗi ảnh; backend kiểm tra số file, nội dung có thể decode và giới hạn kích thước ảnh sau decode, không chỉ dựa vào đuôi file hoặc MIME client.
- [x] Ảnh hợp lệ được re-encode, loại metadata không cần thiết, dùng tên lưu do server tạo và được phục vụ có kiểm soát từ vùng dữ liệu ngoài output build/webroot.
- [x] Upload/xóa/sắp xếp/chọn thumbnail đều kiểm tra quyền, CSRF và dữ liệu đầu vào; không cho dùng đường dẫn do client kiểm soát và dọn file tạm sau lỗi.
- [x] Giao diện hiển thị preview, tiến trình hoặc trạng thái đang xử lý và lỗi dễ hiểu; ảnh và lựa chọn thumbnail còn sau reload/restart.
- [x] Kiểm thử API/browser cho ảnh hợp lệ, file giả định dạng/hỏng/quá dung lượng/quá số lượng, thiếu quyền/CSRF, chọn/xóa thumbnail và persistence.

## Verification

Kiểm thử hành vi tại các điểm API với MongoDB test riêng và trình duyệt đã duyệt trong spec, theo phạm vi của ticket. Đối chiếu bằng kết quả quan sát qua giao diện/API; không viết test chỉ lặp lại cách triển khai. Ticket cuối bổ sung smoke test production build và nghiệm thu toàn hệ thống.


## Answer

Implemented the separate admin GalleryEditor, authenticated gallery upload/edit/retrieval endpoints, shared safe media processor and persistent canonical runtime storage. JPEG/PNG/WebP inputs are signature-checked, fully decoded within 8192-per-axis / 25-million-pixel bounds and re-encoded to metadata-free WebP. Maximum five files and inclusive 5 MiB per image are enforced. First-image/default thumbnail, radio selection, reorder, removal fallback and empty drafts persist. Client filenames never enter storage paths; processing/CAS failure removes staged files and committed reference removal precedes unlink.

All gallery transitions use the shared Product revision, update only owned fields and preserve descriptions/variants. Merged integration tip 815021f (ticket05) into this branch and composed both editors under shared state. Real concurrent gallery/variant mutations are covered. ADR0006 documents the same-revision publication/final-image-removal hook and future published-only anonymous retrieval, plus reusable processing for ticket13 logos.

Validation in isolated suite media (API4006 / web3006), 2026-12-05:

- TDD red: initial valid-upload HTTP test returned404; browser scenario failed at the missing gallery empty state. Green vertical slices followed at those approved boundaries.
- npm.cmd ci: completed, zero reported vulnerabilities; pinned sharp0.35.6, multer2.5.0 and @types/multer2.3.0.
- npm.cmd run test:api after integration merge: 37/37 passed, including nine gallery HTTP tests for format/decode/pixel/file limits, stripped metadata, rights/CSRF before malformed multipart parsing, thumbnail/reorder/removal, competing uploads/thumbnail changes/variant edits, and actual API restart preserving referenced bytes and thumbnail.
- npm.cmd run test:browser -- tests/browser/gallery.test.ts: 4/4 desktop/mobile development cases passed (preview, radio/reorder/removal, reload, processing/error and conflict recovery).
- $env:API_INTERNAL_URL='http://127.0.0.1:4006'; npm.cmd run build: API and Next production builds passed.
- $env:TEST_PRODUCTION='true'; npm.cmd run test:browser: 28/28 desktop/mobile production cases passed, including both gallery and variant editors, authentication, password, catalog paging/virtualization and hydration checks.
- npm.cmd run typecheck; npm.cmd run lint; git diff --check: passed.

Filesystem and MongoDB are not one transaction; abrupt system failure can leave an unreferenced file. Handled failures clean up explicitly. Full publication/public catalog and whole-system rebuild/restart acceptance remain with tickets07/14 as planned. Owned test servers stopped after checks; worktree retained for root merger.
