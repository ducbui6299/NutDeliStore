import { StorefrontResults } from "./storefront-results";
import { Alert, Text } from "@mantine/core";
import Link from "next/link";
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
  let result: Page<PublicProductSummary>;
  try {
    result = await publicCatalogRequest("/api/products?" + params);
  } catch {
    return (
      <Alert role="alert" color="red" title="Chưa thể tải sản phẩm">
        Vui lòng kiểm tra trang đang chọn hoặc thử lại.
        <Text>
          <Link href="/">Thử lại danh sách</Link>
        </Text>
      </Alert>
    );
  }
  return <StorefrontResults result={result} query={params.toString()} />;
}
