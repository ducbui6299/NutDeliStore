import { Router, type ErrorRequestHandler } from "express";
import { OrderError, type orderService } from "./service.js";
function invalid(): never {
  throw new OrderError(
    400,
    "INVALID_ORDER_INPUT",
    "Dữ liệu đơn hàng không hợp lệ.",
  );
}
function integer(value: unknown, fallback: number, max: number) {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^\d+$/.test(value)) invalid();
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1 || number > max) invalid();
  return number;
}
/** Mounted only after shared requireAdmin, which authenticates and verifies origin/CSRF for mutations. */
function identifier(value: unknown): string {
  if (typeof value !== "string" || !/^[a-f0-9]{24}$/.test(value)) invalid();
  return value;
}
export function adminOrderRouter(service: ReturnType<typeof orderService>) {
  const router = Router();
  router.get("/orders", async (request, response) => {
    if (
      Object.keys(request.query).some((key) => !["page", "limit"].includes(key))
    )
      invalid();
    const page = integer(request.query.page, 1, Number.MAX_SAFE_INTEGER);
    const limit = integer(request.query.limit, 50, 100);
    const skip = (page - 1) * limit;
    if (!Number.isSafeInteger(skip) || skip > 1_000_000) invalid();
    response.json(await service.listAdmin({ page, limit, skip }));
  });
  router.get("/orders/:id", async (request, response) => {
    response.json(await service.getAdmin(identifier(request.params.id)));
  });
  router.patch("/orders/:id/status", async (request, response) => {
    const id = identifier(request.params.id);
    const body: unknown = request.body;
    if (!body || typeof body !== "object" || Array.isArray(body)) invalid();
    const command = body as Record<string, unknown>;
    if (
      (Object.keys(command).length !== 2 &&
        Object.keys(command).length !== 3) ||
      Object.keys(command).some(
        (key) =>
          !["expectedStatus", "status", "physicallyReceived"].includes(key),
      ) ||
      typeof command.expectedStatus !== "string" ||
      typeof command.status !== "string" ||
      ![
        "pending",
        "confirmed",
        "shipping",
        "completed",
        "cancelled",
        "returned",
      ].includes(command.expectedStatus) ||
      !["confirmed", "shipping", "completed", "cancelled", "returned"].includes(
        command.status,
      ) ||
      (command.status === "returned"
        ? command.physicallyReceived !== true
        : "physicallyReceived" in command)
    )
      invalid();
    response.json(
      await service.advance(
        id,
        command.expectedStatus,
        command.status,
        command.physicallyReceived as boolean | undefined,
      ),
    );
    console.info(
      JSON.stringify({
        event: "order_status_changed",
        orderId: id,
        from: command.expectedStatus,
        to: command.status,
      }),
    );
  });
  const errors: ErrorRequestHandler = (error, _request, response, next) => {
    if (error instanceof URIError)
      error = new OrderError(
        400,
        "INVALID_ORDER_INPUT",
        "Dữ liệu đơn hàng không hợp lệ.",
      );
    if (!(error instanceof OrderError)) {
      next(error);
      return;
    }
    response
      .status(error.status)
      .json({ error: { code: error.code, message: error.message } });
  };
  router.use(errors);
  return router;
}
