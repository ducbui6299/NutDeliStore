# NutDeli MVP map

## Notes

- [Spec](spec.md) và [acceptance](acceptance.md) là nguồn yêu cầu và điểm kiểm thử đã được duyệt.
- Mỗi ticket được triển khai/kiểm chứng trên worktree và database test riêng; agent gốc quản lý integration và cleanup.

## Decisions-so-far

- [04: Danh mục và sản phẩm nháp](issues/04-draft-catalog.md) đã resolved: danh mục/sản phẩm quản lý qua API bảo vệ, các danh sách được BE phân trang có giới hạn, sản phẩm mới luôn nháp, mô tả văn bản nhiều dòng, bảng admin virtualize theo ID và giữ focus. Xem [ADR0004](../../docs/adr/0004-draft-catalog.md) cho contract và điểm mở rộng. Sau merge ticket03: API23/23, browser production22/22 (desktop/mobile), typecheck/lint và hai build thành công.

## Fog

- Ticket05/06/07 sẽ bổ sung quy cách, gallery và công khai sản phẩm; ticket04 không mở public catalog.
- Ticket14 phụ trách review/regression và nghiệm thu toàn bộ sản phẩm tích hợp.
