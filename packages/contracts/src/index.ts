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

export interface Category {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export type ProductStatus = "draft" | "hidden";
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
}
