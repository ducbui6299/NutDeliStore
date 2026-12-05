import "server-only";
import type { PublicProduct } from "@nutdeli/contracts";
export async function publicCatalogRequest<T>(path: string): Promise<T> {
  const response = await fetch(process.env.API_INTERNAL_URL + path, {
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok)
    throw new Error(
      response.status === 404 ? "NOT_FOUND" : "CATALOG_UNAVAILABLE",
    );
  return response.json() as Promise<T>;
}
export const getPublicProduct = (id: string) =>
  publicCatalogRequest<PublicProduct>(
    "/api/products/" + encodeURIComponent(id),
  );
