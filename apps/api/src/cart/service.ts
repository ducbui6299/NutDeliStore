import { createHash } from "node:crypto";
import type { ClientSession } from "mongodb";
import {
  CART_LIMITS,
  VARIANT_LIMITS,
  type CartSelection,
  type CartQuote,
  type QuoteLine,
  type CartLineIssue,
} from "@nutdeli/contracts";
import type { quoteRepository } from "./repository.js";
import type { settingsService } from "../settings/service.js";
export class QuoteError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public issues: CartLineIssue[] = [],
  ) {
    super(message);
  }
}
function invalid(): never {
  throw new QuoteError(
    400,
    "INVALID_CART",
    "Giỏ hàng phải có 1–50 quy cách riêng biệt; số lượng nguyên từ 1 đến 1.000. Chỉ gửi mã sản phẩm, mã quy cách và số lượng.",
  );
}
export function parseCart(input: unknown): CartSelection[] {
  if (!input || typeof input !== "object" || Array.isArray(input)) invalid();
  const body = input as Record<string, unknown>;
  if (
    Object.keys(body).length !== 1 ||
    !Array.isArray(body.lines) ||
    body.lines.length < 1 ||
    body.lines.length > CART_LIMITS.lines
  )
    invalid();
  const seen = new Set<string>();
  return body.lines
    .map((line: unknown) => {
      if (!line || typeof line !== "object" || Array.isArray(line)) invalid();
      const item = line as Record<string, unknown>;
      if (
        Object.keys(item).length !== 3 ||
        Object.keys(item).some(
          (key) => !["productId", "variantId", "quantity"].includes(key),
        ) ||
        typeof item.productId !== "string" ||
        !/^[a-f0-9]{24}$/.test(item.productId) ||
        typeof item.variantId !== "string" ||
        !/^(?:[a-f0-9]{24}|[a-f0-9]{32})$/.test(item.variantId) ||
        !Number.isSafeInteger(item.quantity) ||
        (item.quantity as number) < 1 ||
        (item.quantity as number) > CART_LIMITS.quantity
      )
        invalid();
      const key = item.variantId;
      if (seen.has(key)) invalid();
      seen.add(key);
      return {
        productId: item.productId,
        variantId: item.variantId,
        quantity: item.quantity as number,
      };
    })
    .sort((a, b) =>
      (a.productId + a.variantId).localeCompare(b.productId + b.variantId),
    );
}
export function quoteService(
  repository: ReturnType<typeof quoteRepository>,
  settings: Pick<ReturnType<typeof settingsService>, "getPublic">,
) {
  return {
    // Session is passed to every read so checkout can recalculate within its transaction.
    async quote(input: unknown, session?: ClientSession): Promise<CartQuote> {
      const selections = parseCart(input);
      const products = await repository.findPublishedProducts(
        [...new Set(selections.map((line) => line.productId))],
        session,
      );
      const shop = await settings.getPublic(session);
      if (!shop)
        throw new QuoteError(
          503,
          "SETTINGS_UNAVAILABLE",
          "Chưa thể tải phí giao hàng. Vui lòng thử lại.",
        );
      const issues: CartLineIssue[] = [];
      const lines: QuoteLine[] = [];
      for (const selection of selections) {
        const product = products.find(
          (item) => item._id.toHexString() === selection.productId,
        );
        const variant = product?.variants.find(
          (item) => item.id === selection.variantId && item.active,
        );
        if (!product || !variant) {
          issues.push({
            ...selection,
            code: "UNAVAILABLE",
            message:
              "Sản phẩm hoặc quy cách không còn bán. Vui lòng xóa dòng này.",
          });
          continue;
        }
        if (
          variant.mode === "in-stock" &&
          variant.inventoryBalance < selection.quantity
        ) {
          issues.push({
            ...selection,
            code: "INSUFFICIENT_STOCK",
            message:
              "Quy cách đã hết hàng hoặc không đủ số lượng. Vui lòng giảm số lượng hoặc xóa dòng này.",
          });
          continue;
        }
        if (
          !Number.isSafeInteger(variant.price) ||
          variant.price < 0 ||
          variant.price > VARIANT_LIMITS.price ||
          (variant.mode !== "in-stock" && variant.mode !== "pre-order") ||
          (variant.mode === "pre-order" && !variant.preparationEstimate?.trim())
        )
          throw new QuoteError(
            409,
            "INVALID_CATALOG",
            "Thông tin quy cách đã thay đổi. Vui lòng chọn lại sản phẩm.",
          );
        const lineTotal = variant.price * selection.quantity;
        if (!Number.isSafeInteger(lineTotal)) invalid();
        lines.push({
          ...selection,
          productName: product.name,
          variantLabel: variant.label,
          unitPrice: variant.price,
          lineTotal,
          ...(variant.mode === "pre-order"
            ? {
                mode: "pre-order" as const,
                preparationEstimate: variant.preparationEstimate!,
              }
            : { mode: "in-stock" as const }),
        });
      }
      if (issues.length)
        throw new QuoteError(
          409,
          "CART_UNAVAILABLE",
          "Một số dòng giỏ hàng cần được cập nhật.",
          issues,
        );
      const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);
      if (
        !Number.isSafeInteger(shop.shippingFee) ||
        shop.shippingFee < 0 ||
        shop.shippingFee > VARIANT_LIMITS.price ||
        !Number.isSafeInteger(subtotal) ||
        !Number.isSafeInteger(subtotal + shop.shippingFee)
      )
        invalid();
      const fingerprint = createHash("sha256")
        .update(
          JSON.stringify({
            lines: lines.map((line) => [
              line.productId,
              line.variantId,
              line.quantity,
              line.unitPrice,
              line.mode,
              line.mode === "pre-order" ? line.preparationEstimate : null,
            ]),
            shippingFee: shop.shippingFee,
          }),
        )
        .digest("hex");
      return {
        lines,
        shopName: shop.shopName,
        subtotal,
        shippingFee: shop.shippingFee,
        grandTotal: subtotal + shop.shippingFee,
        deliveryTogether:
          lines.some((line) => line.mode === "in-stock") &&
          lines.some((line) => line.mode === "pre-order"),
        fingerprint,
      };
    },
  };
}
