import { Router, type ErrorRequestHandler } from "express";
import multer from "multer";
import { MAX_IMAGE_BYTES, MediaError } from "../media/storage.js";
import { SettingsError, type settingsService } from "./service.js";
function invalidUpload(): never {
  throw new SettingsError(
    400,
    "INVALID_UPLOAD",
    "Chỉ tải lên một logo, không kèm trường dữ liệu khác.",
  );
}
const errors: ErrorRequestHandler = (error, _req, res, next) => {
  if (error instanceof SettingsError || error instanceof MediaError)
    res
      .status(error.status)
      .json({ error: { code: error.code, message: error.message } });
  else if (error instanceof multer.MulterError)
    res
      .status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400)
      .json({
        error: {
          code: "UPLOAD_LIMIT",
          message: "Chỉ tải lên một logo JPEG, PNG hoặc WebP, tối đa 5 MB.",
        },
      });
  else if (
    error instanceof URIError ||
    (error instanceof Error &&
      /multipart|unexpected end of form/i.test(error.message))
  )
    res
      .status(400)
      .json({
        error: {
          code: "INVALID_UPLOAD",
          message: "Dữ liệu upload không hợp lệ.",
        },
      });
  else next(error);
};
export function settingsRouter(service: ReturnType<typeof settingsService>) {
  const router = Router();
  const parse = multer({
    storage: multer.memoryStorage(),
    limits: {
      files: 1,
      fileSize: MAX_IMAGE_BYTES,
      fields: 0,
      parts: 1,
      fieldNameSize: 32,
    },
  }).single("logo");
  router.get("/settings", async (_req, res) => {
    res.json(await service.getAdmin());
  });
  router.patch("/settings", async (req, res) => {
    const result = await service.update(req.body);
    console.info(JSON.stringify({ event: "shop_settings_updated" }));
    res.json(result);
  });
  // Mounted after the shared admin authorization, origin and CSRF middleware.
  router.post("/settings/logo", parse, async (req, res) => {
    if (!req.file || Object.keys(req.body ?? {}).length) invalidUpload();
    const result = await service.uploadLogo({
      bytes: req.file.buffer,
      mediaType: req.file.mimetype,
    });
    console.info(JSON.stringify({ event: "shop_logo_updated" }));
    res.json(result);
  });
  router.use(errors);
  return router;
}
export function publicSettingsMediaRouter(
  service: ReturnType<typeof settingsService>,
) {
  const router = Router();
  router.get("/settings/logo/:id", async (req, res, next) => {
    const file = await service.logoFile(req.params.id);
    res
      .type("image/webp")
      .set("Cache-Control", "no-store")
      .set("Content-Disposition", "inline")
      .set("X-Content-Type-Options", "nosniff");
    res.sendFile(file, { dotfiles: "allow" }, (error) => {
      if (error && "code" in error && error.code === "ENOENT")
        next(new SettingsError(404, "MEDIA_NOT_FOUND", "Không tìm thấy ảnh."));
      else if (error) next(error);
    });
  });
  router.use(errors);
  return router;
}
