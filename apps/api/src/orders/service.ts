import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { MongoServerError, ObjectId } from "mongodb";
import {
  CART_LIMITS,
  type CartQuote,
  type OrderReceipt,
  type OrderRequest,
} from "@nutdeli/contracts";
import { parseCart, QuoteError, type quoteService } from "../cart/service.js";
import type { orderRepository, OrderDocument } from "./repository.js";
export class OrderError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public quote?: CartQuote,
  ) {
    super(message);
  }
}
function invalid(): never {
  throw new OrderError(
    400,
    "INVALID_ORDER",
    "Vui lòng nhập tên người nhận (2–100 ký tự), số điện thoại Việt Nam hợp lệ, địa chỉ đầy đủ (10–500 ký tự) và ghi chú tối đa 1.000 ký tự. Chỉ gửi các trường được phép.",
  );
}
function object(value: unknown, allowed: string[]) {
  if (!value || typeof value !== "object" || Array.isArray(value)) invalid();
  const result = value as Record<string, unknown>;
  if (Object.keys(result).some((key) => !allowed.includes(key))) invalid();
  return result;
}
function text(value: unknown, min: number, max: number) {
  if (typeof value !== "string") invalid();
  const result = value.trim();
  if (
    result.length < min ||
    result.length > max ||
    /\p{Cc}/u.test(result.replace(/[\r\n\t]/g, ""))
  )
    invalid();
  return result;
}
function parse(input: unknown): OrderRequest {
  const body = object(input, [
    "lines",
    "recipient",
    "acceptedFingerprint",
    "attemptKey",
    "receiptSecret",
  ]);
  const person = object(body.recipient, ["name", "phone", "address", "note"]);
  const recipient = {
    name: text(person.name, 2, 100),
    phone: text(person.phone, 10, 25).replace(/[\s().-]/g, ""),
    address: text(person.address, 10, 500),
    note: person.note === undefined ? "" : text(person.note, 0, 1000),
  };
  if (
    !/^(?:0|\+84)[35789]\d{8}$/.test(recipient.phone) ||
    /[\r\n\t]/.test(recipient.name)
  )
    invalid();
  for (const key of ["acceptedFingerprint", "attemptKey", "receiptSecret"])
    if (
      typeof body[key] !== "string" ||
      !/^[a-f0-9]{64}$/.test(body[key] as string)
    )
      invalid();
  return {
    lines: parseCart({ lines: body.lines }),
    recipient,
    acceptedFingerprint: body.acceptedFingerprint as string,
    attemptKey: body.attemptKey as string,
    receiptSecret: body.receiptSecret as string,
  };
}
const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
function sameHash(left: string, right: string) {
  return timingSafeEqual(Buffer.from(left, "hex"), Buffer.from(right, "hex"));
}
function receipt(order: OrderDocument): OrderReceipt {
  return {
    code: order.code,
    status: order.status,
    paymentMethod: order.paymentMethod,
    recipient: order.recipient,
    lines: order.lines.map((line) => ({
      productId: line.productId,
      variantId: line.variantId,
      quantity: line.quantity,
      productName: line.productName,
      variantLabel: line.variantLabel,
      unitPrice: line.unitPrice,
      lineTotal: line.lineTotal,
      ...(line.mode === "pre-order"
        ? {
            mode: "pre-order" as const,
            preparationEstimate: line.preparationEstimate,
          }
        : { mode: "in-stock" as const }),
    })),
    shopName: order.shopName,
    subtotal: order.subtotal,
    shippingFee: order.shippingFee,
    grandTotal: order.grandTotal,
    deliveryTogether: order.deliveryTogether,
    createdAt: order.createdAt.toISOString(),
  };
}
export function orderService(
  repository: ReturnType<typeof orderRepository>,
  quotes: ReturnType<typeof quoteService>,
) {
  return {
    async getAdmin(id: string) {
      const order = await repository.findId(id);
      if (!order)
        throw new OrderError(
          404,
          "ORDER_NOT_FOUND",
          "Không tìm thấy đơn hàng.",
        );
      return { ...receipt(order), id: order._id.toHexString() };
    },
    async advance(
      id: string,
      expectedStatus: string,
      status: string,
      physicallyReceived?: boolean,
    ) {
      if (status === "cancelled" || status === "returned") {
        if (
          (status === "cancelled" &&
            !["pending", "confirmed"].includes(expectedStatus)) ||
          (status === "returned" &&
            (expectedStatus !== "shipping" || physicallyReceived !== true))
        )
          throw new OrderError(
            409,
            "ORDER_STATE_CONFLICT",
            "Chỉ được hủy trước khi giao hoặc ghi nhận hoàn hàng từ Đang giao khi đã thực nhận lại hàng. Vui lòng tải lại đơn hàng.",
          );
        const order = await repository.transaction(async (session) => {
          const updated = await repository.advance(
            id,
            expectedStatus as OrderDocument["status"],
            status,
            session,
          );
          if (!updated)
            throw new OrderError(
              409,
              "ORDER_STATE_CONFLICT",
              "Trạng thái đã thay đổi. Vui lòng tải lại đơn hàng.",
            );
          for (const line of [...updated.lines].sort((a, b) =>
            (a.productId + a.variantId).localeCompare(
              b.productId + b.variantId,
            ),
          )) {
            const quantity = line.stockTrackedQuantity;
            if (
              !Number.isSafeInteger(quantity) ||
              quantity < 0 ||
              quantity > CART_LIMITS.quantity ||
              !Number.isSafeInteger(line.quantity) ||
              (quantity > 0 && quantity !== line.quantity) ||
              !/^[a-f0-9]{24}$/.test(line.productId) ||
              !/^(?:[a-f0-9]{24}|[a-f0-9]{32})$/.test(line.variantId)
            )
              throw new OrderError(
                409,
                "ORDER_STOCK_CONFLICT",
                "Không thể hoàn tồn cho đơn hàng này. Vui lòng kiểm tra quy cách và tồn kho trước khi thử lại.",
              );
            if (quantity > 0 && !(await repository.restore(line, session)))
              throw new OrderError(
                409,
                "ORDER_STOCK_CONFLICT",
                "Chưa thể hoàn tồn: quy cách không còn hoặc tồn kho vượt giới hạn. Hãy kiểm tra và điều chỉnh tồn kho rồi thử lại; đơn hàng chưa thay đổi.",
              );
          }
          return updated;
        });
        return { ...receipt(order), id: order._id.toHexString() };
      }
      const next: Record<string, string> = {
        pending: "confirmed",
        confirmed: "shipping",
        shipping: "completed",
      };
      if (next[expectedStatus] !== status)
        throw new OrderError(
          409,
          "ORDER_STATE_CONFLICT",
          "Chỉ có thể chuyển sang bước tiếp theo. Vui lòng tải lại đơn hàng.",
        );
      const order = await repository.advance(
        id,
        expectedStatus as OrderDocument["status"],
        status as OrderDocument["status"],
      );
      if (!order)
        throw new OrderError(
          409,
          "ORDER_STATE_CONFLICT",
          "Trạng thái đã thay đổi. Vui lòng tải lại đơn hàng.",
        );
      return { ...receipt(order), id: order._id.toHexString() };
    },
    async listAdmin(query: { page: number; limit: number; skip: number }) {
      await repository.ensureIndexes();
      const result = await repository.listAdmin(query);
      return {
        items: result.items.map(({ _id, createdAt, ...item }) => ({
          ...item,
          id: _id.toHexString(),
          createdAt: createdAt.toISOString(),
        })),
        page: query.page,
        limit: query.limit,
        total: result.total,
        totalPages: Math.ceil(result.total / query.limit),
      };
    },
    async create(input: unknown) {
      const body = parse(input);
      const requestDigest = hash(
        JSON.stringify({
          lines: body.lines,
          recipient: body.recipient,
          acceptedFingerprint: body.acceptedFingerprint,
        }),
      );
      const receiptSecretHash = hash(body.receiptSecret);
      function duplicate(existing: OrderDocument) {
        if (
          !sameHash(existing.requestDigest, requestDigest) ||
          !sameHash(existing.receiptSecretHash, receiptSecretHash)
        )
          throw new OrderError(
            409,
            "ATTEMPT_CONFLICT",
            "Không thể dùng lại lần mua này. Vui lòng kiểm tra thông tin và bắt đầu lần mua mới.",
          );
        return { code: existing.code, duplicate: true };
      }
      await repository.ensureIndexes();
      const previous = await repository.findAttempt(body.attemptKey);
      if (previous) return duplicate(previous);
      const identity = new ObjectId(),
        code = "ND-" + randomBytes(12).toString("hex").toUpperCase(),
        now = new Date();
      try {
        return await repository.transaction(async (session) => {
          const existing = await repository.findAttempt(
            body.attemptKey,
            session,
          );
          if (existing) return duplicate(existing);
          const quote = await quotes.quote({ lines: body.lines }, session);
          if (quote.fingerprint !== body.acceptedFingerprint)
            throw new OrderError(
              409,
              "QUOTE_CHANGED",
              "Giá, phí giao hàng hoặc cách chuẩn bị đã thay đổi. Vui lòng xem và xác nhận báo giá mới.",
              quote,
            );
          for (const line of quote.lines) {
            if (
              line.mode === "in-stock" &&
              !(await repository.deduct(line, session))
            )
              throw new QuoteError(
                409,
                "CART_UNAVAILABLE",
                "Hàng vừa thay đổi. Vui lòng kiểm tra lại giỏ hàng.",
                [
                  {
                    productId: line.productId,
                    variantId: line.variantId,
                    code: "INSUFFICIENT_STOCK",
                    message:
                      "Không đủ hàng. Vui lòng giảm số lượng hoặc xóa dòng này.",
                  },
                ],
              );
          }
          const snapshot = {
            shopName: quote.shopName,
            subtotal: quote.subtotal,
            shippingFee: quote.shippingFee,
            grandTotal: quote.grandTotal,
            deliveryTogether: quote.deliveryTogether,
          };
          await repository.insert(
            {
              ...snapshot,
              _id: identity,
              code,
              status: "pending",
              paymentMethod: "COD",
              recipient: body.recipient,
              lines: quote.lines.map((line) => ({
                ...line,
                stockTrackedQuantity:
                  line.mode === "in-stock" ? line.quantity : 0,
              })),
              createdAt: now,
              updatedAt: now,
              attemptKey: body.attemptKey,
              requestDigest,
              receiptSecretHash,
            },
            session,
          );
          return { code, duplicate: false };
        });
      } catch (error) {
        // A concurrent unique-key loser must leave its aborted transaction before looking up the winner.
        if (error instanceof MongoServerError && error.code === 11000) {
          const existing = await repository.findAttempt(body.attemptKey);
          if (existing) return duplicate(existing);
        }
        throw error;
      }
    },
    async getReceipt(code: unknown, secret: unknown) {
      const denied = () =>
        new OrderError(
          404,
          "RECEIPT_UNAVAILABLE",
          "Không thể mở xác nhận. Vui lòng dùng đầy đủ liên kết riêng tư của đơn hàng.",
        );
      if (
        typeof code !== "string" ||
        !/^ND-[A-F0-9]{24}$/.test(code) ||
        typeof secret !== "string" ||
        !/^[a-f0-9]{64}$/.test(secret)
      )
        throw denied();
      const order = await repository.findCode(code);
      if (!order || !sameHash(order.receiptSecretHash, hash(secret)))
        throw denied();
      return receipt(order);
    },
  };
}
