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
