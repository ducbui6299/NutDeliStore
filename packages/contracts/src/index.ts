/** Browser-safe HTTP contracts only; never server configuration. */
export interface PublicSettings {
  shopName: string;
  logoUrl: string | null;
  shippingFee: number;
}
export interface Page<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
export interface ApiError {
  error: { code: string; message: string };
}
export const PAGE_LIMITS = { storefront: 24, admin: 50, max: 100 } as const;
export interface AdminSession {
  admin: { username: string };
  csrfToken: string;
}

export interface PublicCategory {
  id: string;
  name: string;
}

export interface Category {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export type ProductStatus = "draft" | "hidden" | "published";
export interface AdminProductSummary {
  id: string;
  name: string;
  categoryId: string;
  status: ProductStatus;
  createdAt: string;
  updatedAt: string;
}
export interface ProductImage {
  id: string;
  url: string;
  width: number;
  height: number;
}
export interface AdminProduct extends AdminProductSummary {
  revision: number;
  gallery: ProductImage[];
  thumbnailId: string | null;
  description: string;
  variants: ProductVariant[];
  priceFrom: number | null;
}

export const VARIANT_LIMITS = {
  price: 1_000_000_000,
  stock: 1_000_000,
  count: 100,
} as const;
interface VariantBase {
  id: string;
  label: string;
  price: number;
  active: boolean;
  available: boolean;
}
export type ProductVariant = VariantBase &
  (
    | { mode: "in-stock"; stock: number }
    | { mode: "pre-order"; preparationEstimate: string }
  );

export interface PublicProductSummary {
  id: string;
  name: string;
  categoryId: string;
  priceFrom: number;
  thumbnail: ProductImage;
}
export type PublicVariant = {
  id: string;
  label: string;
  price: number;
  available: boolean;
} & ({ mode: "in-stock" } | { mode: "pre-order"; preparationEstimate: string });
export interface PublicProduct extends PublicProductSummary {
  description: string;
  gallery: ProductImage[];
  variants: PublicVariant[];
}

export const CART_LIMITS = {
  lines: 50,
  quantity: 1000,
  money: Number.MAX_SAFE_INTEGER,
} as const;
export interface CartSelection {
  productId: string;
  variantId: string;
  quantity: number;
}
export type QuoteLine = CartSelection & {
  productName: string;
  variantLabel: string;
  unitPrice: number;
  lineTotal: number;
} & ({ mode: "in-stock" } | { mode: "pre-order"; preparationEstimate: string });
export interface CartQuote {
  lines: QuoteLine[];
  shopName: string;
  subtotal: number;
  shippingFee: number;
  grandTotal: number;
  deliveryTogether: boolean;
  fingerprint: string;
}
export interface CartLineIssue {
  productId: string;
  variantId: string;
  code: "UNAVAILABLE" | "INSUFFICIENT_STOCK";
  message: string;
}

export interface OrderRecipient {
  name: string;
  phone: string;
  address: string;
  note: string;
}
export interface OrderRequest {
  lines: CartSelection[];
  recipient: OrderRecipient;
  acceptedFingerprint: string;
  attemptKey: string;
  receiptSecret: string;
}
export type OrderStatus =
  "pending" | "confirmed" | "shipping" | "completed" | "cancelled" | "returned";
export interface OrderReceipt extends Omit<CartQuote, "fingerprint"> {
  code: string;
  status: OrderStatus;
  paymentMethod: "COD";
  recipient: OrderRecipient;
  createdAt: string;
}
export interface AdminOrderSummary {
  id: string;
  code: string;
  createdAt: string;
  recipientName: string;
  grandTotal: number;
  status: OrderStatus;
}
export interface AdminOrder extends OrderReceipt {
  id: string;
}
export type OrderProgressCommand =
  | {
      expectedStatus: "pending" | "confirmed" | "shipping";
      status: "confirmed" | "shipping" | "completed";
    }
  | { expectedStatus: "pending" | "confirmed"; status: "cancelled" }
  | {
      expectedStatus: "shipping";
      status: "returned";
      physicallyReceived: true;
    };
