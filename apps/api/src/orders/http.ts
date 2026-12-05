import { Router, type ErrorRequestHandler } from "express";
import { QuoteError } from "../cart/service.js";
import { OrderError, type orderService } from "./service.js";
export function orderRouter(service: ReturnType<typeof orderService>) {
  const router = Router();
  router.use("/orders", (_request, response, next) => {
    response.set({
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    });
    next();
  });
  router.post("/orders", async (request, response) => {
    const result = await service.create(request.body);
    response.status(result.duplicate ? 200 : 201).json({ code: result.code });
  });
  router.get("/orders/:code", async (request, response) => {
    response.json(
      await service.getReceipt(
        request.params.code,
        request.get("X-Receipt-Secret"),
      ),
    );
  });
  const errors: ErrorRequestHandler = (error, _request, response, next) => {
    if (error instanceof URIError) {
      response
        .status(400)
        .json({
          error: {
            code: "INVALID_ORDER",
            message: "Mã xác nhận không hợp lệ.",
          },
        });
      return;
    }
    if (!(error instanceof OrderError) && !(error instanceof QuoteError)) {
      next(error);
      return;
    }
    response.status(error.status).json({
      error: { code: error.code, message: error.message },
      ...(error instanceof OrderError && error.quote
        ? { quote: error.quote }
        : {}),
      ...(error instanceof QuoteError ? { issues: error.issues } : {}),
    });
  };
  router.use(errors);
  return router;
}
