import express, { type ErrorRequestHandler } from "express";
import helmet from "helmet";
import cors from "cors";
import type { Db } from "mongodb";
import { settingsRepository } from "./settings/repository.js";
import { settingsService } from "./settings/service.js";
export function createApp(database: Db, options: { webOrigin: string }) {
  const app = express();
  app.disable("x-powered-by");
  app.set("query parser", "simple");
  app.use(helmet());
  app.use(
    cors({
      origin: options.webOrigin,
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
      allowedHeaders: ["Content-Type", "X-CSRF-Token"],
    }),
  );
  app.use(express.json({ limit: "64kb" }));
  const settings = settingsService(settingsRepository(database));
  app.get("/api/health", async (_request, response) => {
    await database.command({ ping: 1 });
    response.json({ status: "ok" });
  });
  app.get("/api/settings", async (_request, response) => {
    response.set("Cache-Control", "no-store");
    const shop = await settings.getPublic();
    if (!shop) {
      response
        .status(503)
        .json({
          error: {
            code: "SETTINGS_UNAVAILABLE",
            message: "Chưa thể tải thông tin cửa hàng.",
          },
        });
      return;
    }
    response.json(shop);
  });
  app.use((_request, response) => {
    response
      .status(404)
      .json({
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
    response
      .status(badJson ? 400 : 500)
      .json({
        error: {
          code: badJson ? "INVALID_JSON" : "INTERNAL_ERROR",
          message: badJson
            ? "Dữ liệu không hợp lệ."
            : "Có lỗi xảy ra. Vui lòng thử lại.",
        },
      });
    if (!badJson)
      console.error(
        JSON.stringify({ event: "request_failed", code: "INTERNAL_ERROR" }),
      );
  };
  app.use(errorHandler);
  return app;
}
