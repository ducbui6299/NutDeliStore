import { StorefrontDiscovery } from "./storefront-discovery";
import type { Page, PublicProductSummary } from "@nutdeli/contracts";
import { publicCatalogRequest } from "../lib/catalog";
export async function StorefrontGrid({
  query,
}: {
  query: Record<string, string | string[] | undefined>;
}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (Array.isArray(value)) value.forEach((item) => params.append(key, item));
    else if (value !== undefined) params.set(key, value);
  }
  let result: Page<PublicProductSummary> | undefined;
  let error: string | undefined;
  try {
    result = await publicCatalogRequest("/api/products?" + params);
  } catch {
    error = "Vui lòng kiểm tra bộ lọc hoặc thử lại.";
  }
  return (
    <StorefrontDiscovery
      initial={result}
      key={params.toString()}
      error={error}
    />
  );
}
