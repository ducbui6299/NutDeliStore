import { Router, type ErrorRequestHandler } from "express";
import type { catalogService } from "./service.js";
import type { galleryService } from "./gallery-service.js";
import { CatalogError } from "./service.js";
import { listQuery } from "./http.js";
function identifier(value: unknown, length = 24) {
  if (
    typeof value !== "string" ||
    !new RegExp("^[a-f0-9]{" + length + "}$").test(value)
  )
    throw new CatalogError(
      400,
      "INVALID_CATALOG_INPUT",
      "Dữ liệu sản phẩm không hợp lệ.",
    );
  return value;
}
export function publicCatalogRouter(
  service: ReturnType<typeof catalogService>,
  gallery: ReturnType<typeof galleryService>,
) {
  const router = Router();
  router.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  router.get("/products", async (req, res, next) => {
    try {
      const query = listQuery(req.query, [], 24);
      if (query.q)
        throw new CatalogError(
          400,
          "INVALID_CATALOG_INPUT",
          "Dữ liệu sản phẩm không hợp lệ.",
        );
      res.json(await service.listPublicProducts(query));
    } catch (error) {
      next(error);
    }
  });
  router.get("/products/:id", async (req, res, next) => {
    try {
      res.json(await service.getPublicProduct(identifier(req.params.id)));
    } catch (error) {
      next(error);
    }
  });
  router.get("/products/:id/gallery/:imageId", async (req, res, next) => {
    try {
      const file = await gallery.file(
        identifier(req.params.id),
        identifier(req.params.imageId, 32),
        true,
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
    } catch (error) {
      next(error);
    }
  });
  const errors: ErrorRequestHandler = (error, _req, res, next) => {
    if (error instanceof CatalogError)
      res
        .status(error.status)
        .json({ error: { code: error.code, message: error.message } });
    else if (error instanceof URIError)
      res
        .status(400)
        .json({
          error: {
            code: "INVALID_CATALOG_INPUT",
            message: "Dữ liệu sản phẩm không hợp lệ.",
          },
        });
    else next(error);
  };
  router.use(errors);
  return router;
}
