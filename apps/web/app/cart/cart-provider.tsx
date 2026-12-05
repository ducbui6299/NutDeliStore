"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { Container, Group } from "@mantine/core";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CART_LIMITS,
  VARIANT_LIMITS,
  type PublicProduct,
  type PublicVariant,
  type QuoteLine,
} from "@nutdeli/contracts";
export const CART_STORAGE_KEY = "nutdeli.cart.v1";
type WithoutLineTotal<T> = T extends unknown ? Omit<T, "lineTotal"> : never;
export type CartLine = WithoutLineTotal<QuoteLine>;
type CartContextValue = {
  lines: CartLine[];
  ready: boolean;
  notice: string;
  add: (
    product: PublicProduct,
    variant: PublicVariant,
    quantity: number,
  ) => boolean;
  changeQuantity: (variantId: string, quantity: number) => void;
  remove: (variantIds: string[]) => void;
  applyQuote: (lines: QuoteLine[]) => void;
  completePurchase: (lines: { variantId: string; quantity: number }[]) => void;
};
const CartContext = createContext<CartContextValue | null>(null);
function validQuantity(value: number) {
  return (
    Number.isSafeInteger(value) && value >= 1 && value <= CART_LIMITS.quantity
  );
}
function restore(raw: string | null): CartLine[] {
  if (!raw) return [];
  if (raw.length > 150000) throw new Error();
  const value: unknown = JSON.parse(raw);
  if (!Array.isArray(value) || value.length > CART_LIMITS.lines)
    throw new Error();
  const seen = new Set<string>();
  return value.map((item: unknown) => {
    if (!item || typeof item !== "object") throw new Error();
    const line = item as CartLine;
    if (
      !/^[a-f0-9]{24}$/.test(line.productId) ||
      !/^(?:[a-f0-9]{24}|[a-f0-9]{32})$/.test(line.variantId) ||
      !validQuantity(line.quantity) ||
      !Number.isSafeInteger(line.unitPrice) ||
      line.unitPrice < 0 ||
      line.unitPrice > VARIANT_LIMITS.price ||
      typeof line.productName !== "string" ||
      line.productName.length > 200 ||
      typeof line.variantLabel !== "string" ||
      line.variantLabel.length > 160 ||
      !["in-stock", "pre-order"].includes(line.mode) ||
      (line.mode === "pre-order" &&
        (typeof line.preparationEstimate !== "string" ||
          line.preparationEstimate.length > 240)) ||
      seen.has(line.variantId)
    )
      throw new Error();
    seen.add(line.variantId);
    return {
      productId: line.productId,
      variantId: line.variantId,
      quantity: line.quantity,
      productName: line.productName,
      variantLabel: line.variantLabel,
      unitPrice: line.unitPrice,
      ...(line.mode === "pre-order"
        ? {
            mode: "pre-order" as const,
            preparationEstimate: line.preparationEstimate,
          }
        : { mode: "in-stock" as const }),
    };
  });
}
export function CartProvider({ children }: { children: React.ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    // Hydrate the external browser store after SSR, retaining matching initial HTML.
    Promise.resolve().then(() => {
      try {
        setLines(restore(localStorage.getItem(CART_STORAGE_KEY)));
      } catch {
        setNotice(
          "Dữ liệu giỏ hàng cũ không hợp lệ hoặc không đọc được. Giỏ hàng đã được làm mới.",
        );
      }
      setReady(true);
    });
  }, []);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(lines));
    } catch {
      Promise.resolve().then(() =>
        setNotice(
          "Trình duyệt không lưu được giỏ hàng. Vui lòng giữ trang này mở.",
        ),
      );
    }
  }, [lines, ready]);
  const applyQuote = useCallback((quoted: QuoteLine[]) => {
    setLines((current) =>
      current.map((line) => {
        const next = quoted.find(
          (item) =>
            item.productId === line.productId &&
            item.variantId === line.variantId &&
            item.quantity === line.quantity,
        );
        if (!next) return line;
        return {
          productId: next.productId,
          variantId: next.variantId,
          quantity: next.quantity,
          productName: next.productName,
          variantLabel: next.variantLabel,
          unitPrice: next.unitPrice,
          ...(next.mode === "pre-order"
            ? {
                mode: "pre-order" as const,
                preparationEstimate: next.preparationEstimate,
              }
            : { mode: "in-stock" as const }),
        };
      }),
    );
  }, []);
  const completePurchase = useCallback(
    (purchased: { variantId: string; quantity: number }[]) => {
      setLines((current) =>
        current.filter(
          (line) =>
            !purchased.some(
              (item) =>
                item.variantId === line.variantId &&
                item.quantity === line.quantity,
            ),
        ),
      );
    },
    [],
  );
  const remove = useCallback(
    (ids: string[]) =>
      setLines((current) =>
        current.filter((line) => !ids.includes(line.variantId)),
      ),
    [],
  );
  const changeQuantity = useCallback((id: string, quantity: number) => {
    if (validQuantity(quantity))
      setLines((current) =>
        current.map((line) =>
          line.variantId === id ? { ...line, quantity } : line,
        ),
      );
  }, []);
  function add(
    product: PublicProduct,
    variant: PublicVariant,
    quantity: number,
  ) {
    const offered = product.variants.find(
      (item) => item.id === variant.id && item.available,
    );
    const existing = lines.find((line) => line.variantId === variant.id);
    if (
      !ready ||
      !offered ||
      !validQuantity(quantity) ||
      !validQuantity((existing?.quantity ?? 0) + quantity) ||
      (!existing && lines.length >= CART_LIMITS.lines)
    ) {
      setNotice(
        "Giỏ hàng tối đa 50 quy cách, mỗi quy cách tối đa 1.000 sản phẩm. Vui lòng kiểm tra lựa chọn.",
      );
      return false;
    }
    const next: CartLine = {
      productId: product.id,
      productName: product.name,
      variantId: offered.id,
      variantLabel: offered.label,
      unitPrice: offered.price,
      quantity: (existing?.quantity ?? 0) + quantity,
      ...(offered.mode === "pre-order"
        ? {
            mode: "pre-order",
            preparationEstimate: offered.preparationEstimate,
          }
        : { mode: "in-stock" }),
    };
    setLines((current) => [
      ...current.filter((line) => line.variantId !== next.variantId),
      next,
    ]);
    setNotice("");
    return true;
  }
  return (
    <CartContext.Provider
      value={{
        lines,
        ready,
        notice,
        add,
        changeQuantity,
        remove,
        applyQuote,
        completePurchase,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}
export function useCart() {
  const cart = useContext(CartContext);
  if (!cart) throw new Error("CartProvider required");
  return cart;
}
export function CartNavigation() {
  const { lines } = useCart();
  const pathname = usePathname();
  if (pathname.startsWith("/admin")) return null;
  return (
    <Container size="lg" pt="sm">
      <Group justify="flex-end">
        <Link href="/cart">
          Giỏ hàng ({lines.reduce((sum, line) => sum + line.quantity, 0)})
        </Link>
      </Group>
    </Container>
  );
}
