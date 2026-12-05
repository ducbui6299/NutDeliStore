"use client";
import {
  Alert,
  Button,
  Group,
  NativeSelect,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { useState } from "react";
import type { Page, PublicCategory } from "@nutdeli/contracts";
import { usePublicCatalog } from "./public-catalog-client";
export function PublicCategoryPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const result = usePublicCatalog<Page<PublicCategory>>(
    "/api/categories?limit=20&page=" + page + "&q=" + encodeURIComponent(q),
    version,
  );
  const selected = usePublicCatalog<PublicCategory>(
    value ? "/api/categories/" + encodeURIComponent(value) : null,
  );
  const items = result.data?.items ?? [];
  const options =
    selected.data && !items.some((item) => item.id === value)
      ? [selected.data, ...items]
      : items;
  return (
    <Stack gap="xs">
      <TextInput
        label="Tìm danh mục"
        maxLength={160}
        value={q}
        onChange={(event) => {
          setQ(event.currentTarget.value);
          setPage(1);
        }}
      />
      <NativeSelect
        label="Danh mục"
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
        data={[
          { value: "", label: "Tất cả danh mục" },
          ...options.map((item) => ({ value: item.id, label: item.name })),
        ]}
      />
      {result.loading && (
        <Text size="sm" role="status">
          Đang tải danh mục…
        </Text>
      )}
      {result.error && (
        <Alert color="red" role="alert">
          {result.error}
          <Button
            variant="subtle"
            onClick={() => setVersion((value) => value + 1)}
          >
            Thử lại danh mục
          </Button>
        </Alert>
      )}
      {result.data && !items.length && (
        <Text size="sm">Không tìm thấy danh mục.</Text>
      )}
      {result.data && result.data.totalPages > 1 && (
        <Group gap="xs">
          <Button
            size="xs"
            variant="default"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            Danh mục trước
          </Button>
          <Text size="xs">
            {page}/{result.data.totalPages}
          </Text>
          <Button
            size="xs"
            variant="default"
            disabled={page >= result.data.totalPages}
            onClick={() => setPage(page + 1)}
          >
            Danh mục sau
          </Button>
        </Group>
      )}
    </Stack>
  );
}
