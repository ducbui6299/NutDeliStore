import { adminOrderRouter } from "./orders/admin-http.js";
import { orderRouter } from "./orders/http.js";
import { orderRepository } from "./orders/repository.js";
import { orderService } from "./orders/service.js";
import { quoteRouter } from "./cart/http.js";
import { quoteRepository } from "./cart/repository.js";
import { quoteService } from "./cart/service.js";
import { publicCatalogRouter } from "./catalog/public-http.js";

import { settingsRouter, publicSettingsMediaRouter } from "./settings/http.js";
import { mediaStorage } from "./media/storage.js";
import { galleryService } from "./catalog/gallery-service.js";
import { galleryRouter } from "./catalog/gallery-http.js";
import { catalogRepository } from "./catalog/repository.js";
import { catalogService } from "./catalog/service.js";
import { catalogRouter } from "./catalog/http.js";
import { createAdminAuth, type AuthOptions } from "./auth/http.js";
import express, { type ErrorRequestHandler } from "express";
import helmet from "helmet";
import cors from "cors";
import type { Db } from "mongodb";
import { settingsRepository } from "./settings/repository.js";
import { settingsService } from "./settings/service.js";
export function createApp(
  database: Db,
  options: { webOrigin: string; uploadDir?: string } & Partial<
    Omit<AuthOptions, "webOrigin">
  >,
) {
  const app = express();
  app.disable("x-powered-by");
  app.set("query parser", "simple");
  app.use(helmet());
  app.use(
    cors({
      origin: options.webOrigin,
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
      allowedHeaders: ["Content-Type", "X-CSRF-Token", "X-Receipt-Secret"],
    }),
  );
  app.use("/api/admin", (_request, response, next) => {
    response.set("Cache-Control", "no-store");
    next();
  });
  app.use(express.json({ limit: "64kb" }));
  const settings = settingsService(
    settingsRepository(database),
    mediaStorage(options.uploadDir ?? process.env.UPLOAD_DIR ?? ""),
  );
  app.use("/api", publicSettingsMediaRouter(settings));
  app.get("/api/health", async (_request, response) => {
    await database.command({ ping: 1 });
    response.json({ status: "ok" });
  });
  app.get("/api/settings", async (_request, response) => {
    response.set("Cache-Control", "no-store");
    const shop = await settings.getPublic();
    if (!shop) {
      response.status(503).json({
        error: {
          code: "SETTINGS_UNAVAILABLE",
          message: "Chưa thể tải thông tin cửa hàng.",
        },
      });
      return;
    }
    response.json(shop);
  });
  app.use(
    "/api",
    publicCatalogRouter(
      catalogService(catalogRepository(database)),
      galleryService(
        catalogRepository(database),
        mediaStorage(options.uploadDir ?? process.env.UPLOAD_DIR ?? ""),
      ),
    ),
  );
  app.use(
    "/api",
    quoteRouter(quoteService(quoteRepository(database), settings)),
  );
  app.use(
    "/api",
    orderRouter(
      orderService(
        orderRepository(database),
        quoteService(quoteRepository(database), settings),
      ),
    ),
  );
  const auth = createAdminAuth(database, {
    webOrigin: options.webOrigin,
    sessionSecret: options.sessionSecret ?? process.env.SESSION_SECRET ?? "",
    cookieSecure: options.cookieSecure ?? process.env.COOKIE_SECURE === "true",
    ...(options.now ? { now: options.now } : {}),
  });
  app.post("/api/admin/login", auth.login);
  app.use("/api/admin", auth.requireAdmin);
  app.get("/api/admin/session", auth.session);
  app.post("/api/admin/logout", auth.logout);
  app.use(
    "/api/admin",
    catalogRouter(catalogService(catalogRepository(database))),
  );
  app.use(
    "/api/admin",
    galleryRouter(
      galleryService(
        catalogRepository(database),
        mediaStorage(options.uploadDir ?? process.env.UPLOAD_DIR ?? ""),
      ),
    ),
  );
  app.use("/api/admin", settingsRouter(settings));
  // This mount follows auth.requireAdmin above: all reads require a session,
  // every mutation requires the existing session-bound CSRF and trusted origin.
  app.use(
    "/api/admin",
    adminOrderRouter(
      orderService(
        orderRepository(database),
        quoteService(quoteRepository(database), settings),
      ),
    ),
  );
  app.post("/api/admin/password", auth.changePassword);
  app.use((_request, response) => {
    response.status(404).json({
      error: { code: "NOT_FOUND", message: "Không tìm thấy nội dung." },
    });
  });
  const errorHandler: ErrorRequestHandler = (
    error,
    _request,
    response,
    _next,
  ) => {
    const badJson =
      error instanceof SyntaxError && "status" in error && error.status === 400;
    const tooLarge =
      error && typeof error === "object" && error.type === "entity.too.large";
    response.status(tooLarge ? 413 : badJson ? 400 : 500).json({
      error: {
        code: tooLarge
          ? "PAYLOAD_TOO_LARGE"
          : badJson
            ? "INVALID_JSON"
            : "INTERNAL_ERROR",
        message: tooLarge
          ? "Dữ liệu gửi lên quá lớn."
          : badJson
            ? "Dữ liệu không hợp lệ."
            : "Có lỗi xảy ra. Vui lòng thử lại.",
      },
    });
    if (!badJson && !tooLarge)
      console.error(
        JSON.stringify({ event: "request_failed", code: "INTERNAL_ERROR" }),
      );
  };
  app.use(errorHandler);
  return app;
}
