import { Router, type ErrorRequestHandler } from "express";
import { QuoteError, type quoteService } from "./service.js";
export function quoteRouter(service: ReturnType<typeof quoteService>) {
  const router = Router();
  router.post("/cart/quote", async (request, response) => {
    response.set("Cache-Control", "no-store");
    response.json(await service.quote(request.body));
  });
  const errors: ErrorRequestHandler = (error, _request, response, next) => {
    if (!(error instanceof QuoteError)) {
      next(error);
      return;
    }
    response
      .status(error.status)
      .json({
        error: { code: error.code, message: error.message },
        issues: error.issues,
      });
  };
  router.use(errors);
  return router;
}
