"use client";
import {
  Alert,
  Button,
  Group,
  NativeSelect,
  Paper,
  SimpleGrid,
  Skeleton,
  Stack,
  TextInput,
} from "@mantine/core";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import type { Page, PublicProductSummary } from "@nutdeli/contracts";
import { StorefrontResults } from "./storefront-results";
import { PublicCategoryPicker } from "./public-category-picker";
import { usePublicCatalog } from "./public-catalog-client";
export function StorefrontDiscovery({
  initial,
  error,
}: {
  initial?: Page<PublicProductSummary>;
  error?: string;
}) {
  const search = useSearchParams();
  const criteria = search.toString();
  const [version, setVersion] = useState(0);
  const result = usePublicCatalog<Page<PublicProductSummary>>(
    "/api/products?" + criteria,
    version,
    { data: initial, error },
  );
  const change = (key: string, value: string) => {
    const next = new URLSearchParams(window.location.search);
    if (value) next.set(key, value);
    else next.delete(key);
    next.set("page", "1");
    window.history.replaceState(null, "", "/?" + next);
  };
  // The URL drives criteria; history updates keep the SSR seed while the bounded API request runs.
  return (
    <Stack gap="xl">
      <Paper withBorder p="md" radius="md">
        <Stack>
          <TextInput
            label="Tìm sản phẩm"
            placeholder="Tên sản phẩm"
            maxLength={160}
            value={search.get("q") ?? ""}
            onChange={(event) => change("q", event.currentTarget.value)}
          />
          <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }}>
            <PublicCategoryPicker
              value={search.get("categoryId") ?? ""}
              onChange={(value) => change("categoryId", value)}
            />
            <TextInput
              type="number"
              label="Giá từ (đ)"
              min={0}
              max={1000000000}
              step={1}
              value={search.get("minPrice") ?? ""}
              onChange={(event) =>
                change("minPrice", event.currentTarget.value)
              }
            />
            <TextInput
              type="number"
              label="Giá đến (đ)"
              min={0}
              max={1000000000}
              step={1}
              value={search.get("maxPrice") ?? ""}
              onChange={(event) =>
                change("maxPrice", event.currentTarget.value)
              }
            />
            <Stack>
              <NativeSelect
                label="Sắp xếp"
                value={search.get("sort") ?? "newest"}
                onChange={(event) => change("sort", event.currentTarget.value)}
                data={[
                  { value: "newest", label: "Mới nhất" },
                  { value: "price-asc", label: "Giá tăng dần" },
                  { value: "price-desc", label: "Giá giảm dần" },
                ]}
              />
              <NativeSelect
                label="Sản phẩm mỗi trang"
                value={search.get("limit") ?? "24"}
                onChange={(event) => change("limit", event.currentTarget.value)}
                data={[
                  ...new Set([
                    "3",
                    "20",
                    "24",
                    "48",
                    "100",
                    search.get("limit") ?? "24",
                  ]),
                ].map((value) => ({ value, label: value }))}
              />
            </Stack>
          </SimpleGrid>
          <Group>
            <Button
              variant="light"
              onClick={() => window.history.replaceState(null, "", "/")}
            >
              Xóa bộ lọc
            </Button>
          </Group>
        </Stack>
      </Paper>
      {result.loading && (
        <Skeleton height={320} aria-label="Đang tải sản phẩm" />
      )}
      {result.error && (
        <Alert role="alert" color="red" title="Chưa thể tải sản phẩm">
          {result.error}
          <Button
            variant="subtle"
            onClick={() => setVersion((value) => value + 1)}
          >
            Thử lại danh sách
          </Button>
        </Alert>
      )}
      {result.data && (
        <StorefrontResults result={result.data} query={criteria} />
      )}
    </Stack>
  );
}
