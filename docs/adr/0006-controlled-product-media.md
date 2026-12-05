# Controlled Product media with guarded gallery transitions

The Product embeds up to five ordered image references (generated ID, decoded width and height) and one thumbnail ID. Drafts may have no images and a null thumbnail. The first upload selects the first image; reordering preserves the selected thumbnail, and removing it selects the first remaining image. The browser composes GalleryEditor and VariantEditor beside the Product form with shared Product state and revision.

Gallery POST and PATCH require the numeric Product revision, compare it against the current document and commit only gallery/thumbnailId/updatedAt plus a revision increment. Variant and ordinary Product writers increment the same revision. Legacy missing revisions are read as zero and conditionally matched as zero. A conflict returns HTTP409; the admin reloads before retrying. No gallery write replaces variants, description, category or priceFrom.

Only authenticated and CSRF-authorized requests reach the bounded multipart parser. Multer holds at most five files of 5 MiB each in memory; raw uploads are never placed under a public directory. The shared mediaStorage checks actual JPEG/PNG/WebP signatures against the submitted media type, reads dimensions, rejects multiple frames, limits each dimension to 8192 and total pixels to 25,000,000, then fully decodes and re-encodes to WebP with Sharp. The default output strips EXIF, XMP and ICC metadata. The inclusive 5 MiB input boundary is tested. Generated immutable 128-bit IDs determine all stored filenames; client names and paths do not enter storage paths.

Processed bytes are staged in the configured absolute UPLOAD_DIR under canonical runtime storage. The configuration rejects relative paths; storage rejects worktree, build and webroot paths. A failed multi-image processing or database CAS removes already staged files. A reference removal commits before the old file is unlinked. IDs cannot be adopted by another Product. Filesystem and MongoDB writes are not one transaction: an abrupt process/system failure can leave an unreferenced file, and backups must include both database and media. Ordinary handled failures explicitly clean up.

GET /api/admin/products/:id/gallery/:imageId checks the current Product reference and authentication before serving the generated WebP path with no-store and nosniff. No directory listing or arbitrary path retrieval exists. The media processor is reusable for ticket13 logos; settings must own its logo reference and apply the same controlled retrieval/cleanup rules.

## Ticket07 publication hook

Publishing must validate the final gallery (one to five, thumbnail is a member) and active variants, then use the same Product revision guard. Gallery removal already rejects an empty result if the stored status is published, including a publish/removal race because both writers must share revision. Add behavior coverage when published status exists. Public image URLs must use a separate visibility-aware retrieval route that verifies the owning Product is published and still references the image; do not expose private admin routes or the storage directory anonymously.

Evidence: tests/api/gallery.test.ts observes real HTTP/MongoDB/media behavior, including concurrent uploads, thumbnail/removal races, variant/gallery races, invalid images and restart persistence. tests/browser/gallery.test.ts uses real Chrome/API for previews, radio choice, reorder/removal, reload, pending state, safe errors and conflict recovery on desktop/mobile.

Implementation references: [Sharp constructor](https://sharp.pixelplumbing.com/api-constructor/), [metadata versus decoding](https://sharp.pixelplumbing.com/api-input/), [output metadata defaults](https://sharp.pixelplumbing.com/api-output/), [Multer limits](https://expressjs.com/en/resources/middleware/multer/). These explain the chosen controls; passing behavior evidence is recorded in the ticket.

## Public retrieval implemented by ticket 07

GET /api/products/:id/gallery/:imageId resolves the owning Product on every request and serves an image only when the Product is currently published and still references that immutable image ID. It returns no-store, inline WebP and nosniff headers; hidden/draft Products and removed/foreign image references return404. Anonymous requests still cannot use the admin retrieval route. Public URLs remain relative to the same-origin Next API proxy.

Publication validates one to five distinct images and exactly one thumbnail member, then shares the gallery/variant revision CAS. The published final-image guard is exercised through actual HTTP publication/removal races and concurrent edits to a two-image published gallery. Reference removal commits before unlink, so a formerly public URL stops resolving immediately through the current-reference check. Persistence and abrupt-process orphan limitations above remain applicable.

## Ticket13 logo reuse

Shop settings now reuse this processor and storage. The settings document owns a distinct generated logo reference; replacement swaps only that reference and atomically captures the actual displaced logo for cleanup. Scalar settings writes never modify logos, and logo cleanup never accepts Product IDs or caller URLs. Public logo retrieval verifies the current settings reference. See [ADR0013](0013-shop-settings.md) and ticket13 for concurrency, security, public branding and persistence evidence.
