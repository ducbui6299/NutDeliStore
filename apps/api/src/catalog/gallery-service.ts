import type { catalogRepository } from "./repository.js";
import { productDto, CatalogError } from "./service.js";
import type {
  mediaStorage,
  StoredImage,
  ImageUpload,
} from "../media/storage.js";

export function galleryService(
  repository: ReturnType<typeof catalogRepository>,
  media: ReturnType<typeof mediaStorage>,
) {
  async function current(id: string) {
    const item = await repository.findProduct(id);
    if (!item)
      throw new CatalogError(
        404,
        "CATALOG_NOT_FOUND",
        "Không tìm thấy sản phẩm.",
      );
    return item;
  }
  function conflict(): never {
    throw new CatalogError(
      409,
      "PRODUCT_CONFLICT",
      "Sản phẩm vừa thay đổi. Tải lại sản phẩm trước khi thử lại.",
    );
  }
  return {
    async upload(id: string, revision: number, files: ImageUpload[]) {
      const item = await current(id);
      if ((item.revision ?? 0) !== revision) conflict();
      const gallery = item.gallery ?? [];
      if (!files.length || files.length + gallery.length > 5)
        throw new CatalogError(
          400,
          "GALLERY_LIMIT",
          "Mỗi sản phẩm có tối đa năm ảnh.",
        );
      const staged: StoredImage[] = [];
      try {
        for (const file of files)
          staged.push(await media.stage(file.bytes, file.mediaType));
        const result = await repository.updateGallery(
          id,
          revision,
          [...gallery, ...staged],
          item.thumbnailId ?? gallery[0]?.id ?? staged[0]!.id,
        );
        if (!result) conflict();
        return productDto(result);
      } catch (error) {
        await Promise.all(staged.map((image) => media.remove(image.id)));
        throw error;
      }
    },
    async update(
      id: string,
      revision: number,
      imageIds: string[],
      thumbnailId: string | null,
    ) {
      const item = await current(id);
      if ((item.revision ?? 0) !== revision) conflict();
      const previous = item.gallery ?? [];
      const gallery = imageIds.map((id) => {
        const image = previous.find((image) => image.id === id);
        if (!image)
          throw new CatalogError(
            400,
            "INVALID_GALLERY",
            "Chỉ chọn ảnh thuộc thư viện sản phẩm.",
          );
        return image;
      });
      // Publication (07) must use this same revision and reject an empty resulting gallery.
      // Defend the invariant here too when published status becomes part of the Product contract.
      if ((item.status as string) === "published" && !gallery.length)
        throw new CatalogError(
          400,
          "PUBLISHED_GALLERY_REQUIRED",
          "Sản phẩm công khai cần ít nhất một ảnh.",
        );
      const selected =
        thumbnailId ??
        (gallery.some((image) => image.id === item.thumbnailId)
          ? item.thumbnailId
          : gallery[0]?.id) ??
        null;
      if (
        (gallery.length > 0 && !selected) ||
        (selected && !imageIds.includes(selected))
      )
        throw new CatalogError(
          400,
          "INVALID_THUMBNAIL",
          "Chọn một ảnh đại diện trong thư viện.",
        );
      const result = await repository.updateGallery(
        id,
        revision,
        gallery,
        selected,
      );
      if (!result) conflict();
      // No other operation can adopt these immutable generated IDs; unlink only after reference removal commits.
      await Promise.all(
        previous
          .filter((image) => !imageIds.includes(image.id))
          .map((image) => media.remove(image.id)),
      );
      return productDto(result);
    },
    async file(id: string, imageId: string) {
      const item = await current(id);
      if (!(item.gallery ?? []).some((image) => image.id === imageId))
        throw new CatalogError(404, "MEDIA_NOT_FOUND", "Không tìm thấy ảnh.");
      return media.filePath(imageId);
    },
  };
}
