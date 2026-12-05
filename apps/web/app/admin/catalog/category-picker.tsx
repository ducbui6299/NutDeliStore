"use client";
import {
  Alert,
  Button,
  Group,
  Paper,
  Radio,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { useState } from "react";
import type { Category, Page } from "@nutdeli/contracts";
import { useCatalogResource } from "./client";
export function CategoryPicker({
  value,
  onChange,
  error,
}: {
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const result = useCatalogResource<Page<Category>>(
    "/categories?limit=20&page=" + page + "&q=" + encodeURIComponent(q),
    version,
  );
  const selected = useCatalogResource<Category>(
    value ? "/categories/" + value : null,
  );
  const items = result.data?.items || [];
  const selectedOutsidePage =
    selected.data && !items.some((item) => item.id === value)
      ? selected.data
      : null;
  return (
    <Paper withBorder p="sm">
      <Stack gap="xs">
        <TextInput
          label="Tìm danh mục"
          value={q}
          onChange={(event) => {
            setQ(event.currentTarget.value);
            setPage(1);
          }}
        />
        <Radio.Group
          label="Danh mục sản phẩm"
          value={value}
          onChange={onChange}
          error={error}
          withAsterisk
        >
          <Stack gap="xs" mt="xs">
            {selectedOutsidePage && (
              <Radio
                value={selectedOutsidePage.id}
                label={selectedOutsidePage.name}
              />
            )}
            {items.map((item) => (
              <Radio key={item.id} value={item.id} label={item.name} />
            ))}
          </Stack>
        </Radio.Group>
        {result.loading && (
          <Text size="sm" role="status">
            Đang tải danh mục…
          </Text>
        )}
        {result.error && (
          <Alert color="red">
            {result.error}
            <Button
              variant="subtle"
              onClick={() => setVersion((value) => value + 1)}
            >
              Thử lại
            </Button>
          </Alert>
        )}
        {result.data && !items.length && (
          <Text size="sm">
            Chưa có danh mục phù hợp. Hãy thêm danh mục trước khi lưu sản phẩm.
          </Text>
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
    </Paper>
  );
}
