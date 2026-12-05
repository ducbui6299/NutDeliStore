"use client";
import { Button, Group, NativeSelect, Text } from "@mantine/core";
export function ListControls({
  page,
  totalPages,
  total,
  limit,
  onPage,
  onLimit,
}: {
  page: number;
  totalPages: number;
  total: number;
  limit: number;
  onPage: (page: number) => void;
  onLimit: (limit: string) => void;
}) {
  return (
    <Group justify="space-between" wrap="wrap">
      <NativeSelect
        label="Số dòng mỗi trang"
        value={String(limit)}
        data={Array.from(new Set([String(limit), "20", "50", "100"]))}
        onChange={(event) => onLimit(event.currentTarget.value)}
      />
      <Text size="sm">
        {total} kết quả · Trang {page}/{totalPages || 0}
      </Text>
      <Group gap="xs">
        <Button
          variant="default"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
        >
          Trang trước
        </Button>
        <Button
          variant="default"
          disabled={page >= totalPages}
          onClick={() => onPage(page + 1)}
        >
          Trang sau
        </Button>
      </Group>
    </Group>
  );
}
