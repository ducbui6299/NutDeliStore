import { Router, type ErrorRequestHandler, type RequestHandler } from "express";
import multer from "multer";
import type { galleryService } from "./gallery-service.js";
import { CatalogError } from "./service.js";
import { MAX_IMAGE_BYTES, MediaError } from "../media/storage.js";
function invalid(): never {
  throw new CatalogError(
    400,
    "INVALID_GALLERY",
    "Dữ liệu thư viện ảnh không hợp lệ.",
  );
}
function identifier(value: unknown, length: number): string {
  if (
    typeof value !== "string" ||
    !new RegExp("^[a-f0-9]{" + length + "}$").test(value)
  )
    invalid();
  return value;
}
function revision(value: unknown, multipart = false) {
  if (multipart) {
    if (typeof value !== "string" || !/^(0|[1-9][0-9]*)$/.test(value))
      invalid();
    value = Number(value);
  }
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0)
    invalid();
  return value;
}
const handle =
  (action: RequestHandler): RequestHandler =>
  async (req, res, next) => {
    try {
      await action(req, res, next);
    } catch (error) {
      next(error);
    }
  };
export function galleryRouter(service: ReturnType<typeof galleryService>) {
  const router = Router();
  const parse = multer({
    storage: multer.memoryStorage(),
    limits: {
      files: 5,
      fileSize: MAX_IMAGE_BYTES,
      fields: 1,
      fieldSize: 32,
      fieldNameSize: 32,
      parts: 6,
    },
  }).array("images", 5);
  // Parent /api/admin authorization and CSRF middleware runs before this multipart parser.
  router.post(
    "/products/:id/gallery",
    parse,
    handle(async (req, res) => {
      const body = req.body as Record<string, unknown> | undefined;
      if (
        !body ||
        Object.keys(body).some((key) => key !== "revision") ||
        !Array.isArray(req.files)
      )
        invalid();
      const product = await service.upload(
        identifier(req.params.id, 24),
        revision(body.revision, true),
        req.files.map((file) => ({
          bytes: file.buffer,
          mediaType: file.mimetype,
        })),
      );
      console.info(
        JSON.stringify({
          event: "product_gallery_uploaded",
          productId: product.id,
        }),
      );
      res.status(201).json(product);
    }),
  );
  router.patch(
    "/products/:id/gallery",
    handle(async (req, res) => {
      const body = req.body as Record<string, unknown> | undefined;
      if (
        !body ||
        typeof body !== "object" ||
        Array.isArray(body) ||
        Object.keys(body).some(
          (key) => !["revision", "imageIds", "thumbnailId"].includes(key),
        )
      )
        invalid();
      if (!Array.isArray(body.imageIds) || body.imageIds.length > 5) invalid();
      const ids = body.imageIds.map((id) => identifier(id, 32));
      if (new Set(ids).size !== ids.length) invalid();
      const selected =
        body.thumbnailId === undefined || body.thumbnailId === null
          ? null
          : identifier(body.thumbnailId, 32);
      const product = await service.update(
        identifier(req.params.id, 24),
        revision(body.revision),
        ids,
        selected,
      );
      console.info(
        JSON.stringify({
          event: "product_gallery_updated",
          productId: product.id,
        }),
      );
      res.json(product);
    }),
  );
  router.get(
    "/products/:id/gallery/:imageId",
    handle(async (req, res, next) => {
      const file = await service.file(
        identifier(req.params.id, 24),
        identifier(req.params.imageId, 32),
      );
      res
        .type("image/webp")
        .set("Content-Disposition", "inline")
        .set("X-Content-Type-Options", "nosniff");
      res.sendFile(file, { dotfiles: "allow" }, (error) => {
        if (error && "code" in error && error.code === "ENOENT")
          next(new CatalogError(404, "MEDIA_NOT_FOUND", "Không tìm thấy ảnh."));
        else if (error) next(error);
      });
    }),
  );
  const errors: ErrorRequestHandler = (error, _req, res, next) => {
    if (error instanceof multer.MulterError) {
      res.status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({
        error: {
          code: "UPLOAD_LIMIT",
          message: "Mỗi sản phẩm tối đa năm ảnh, mỗi ảnh tối đa 5 MB.",
        },
      });
    } else if (error instanceof CatalogError || error instanceof MediaError) {
      res
        .status(error.status)
        .json({ error: { code: error.code, message: error.message } });
    } else if (
      error instanceof URIError ||
      (error instanceof Error &&
        /multipart|unexpected end of form/i.test(error.message))
    ) {
      res.status(400).json({
        error: {
          code: "INVALID_UPLOAD",
          message: "Dữ liệu upload không hợp lệ.",
        },
      });
    } else next(error);
  };
  router.use(errors);
  return router;
}
