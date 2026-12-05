"use client";
import {
  Button,
  Card,
  Group,
  Image,
  SimpleGrid,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import Link from "next/link";
import type { Page, PublicProductSummary } from "@nutdeli/contracts";
export function StorefrontResults({
  result,
  query,
}: {
  result: Page<PublicProductSummary>;
  query: string;
}) {
  const params = new URLSearchParams(query);
  const href = (page: number) => {
    const next = new URLSearchParams(params);
    next.set("page", String(page));
    return "/?" + next;
  };
  const start = Math.max(1, Math.min(result.page - 2, result.totalPages - 4));
  const pages = Array.from(
    { length: Math.min(5, result.totalPages) },
    (_, i) => start + i,
  );
  return (
    <Stack gap="xl">
      <Title order={2}>Sản phẩm</Title>
      <Text c="dimmed">
        {result.total} sản phẩm · Trang {result.page}
        {result.totalPages > 0 ? " / " + result.totalPages : ""}
      </Text>
      {result.items.length === 0 ? (
        <Text role="status">Chưa có sản phẩm trên trang này.</Text>
      ) : (
        <SimpleGrid cols={{ base: 1, xs: 2, md: 3, lg: 4 }} spacing="lg">
          {result.items.map((item) => (
            <Card
              key={item.id}
              component={Link}
              href={"/products/" + item.id}
              withBorder
              radius="lg"
              padding="md"
              style={{ textDecoration: "none" }}
            >
              <Image
                src={item.thumbnail.url}
                alt={item.name}
                height={210}
                fit="contain"
                radius="md"
              />
              <Title order={3} size="h4" mt="md">
                {item.name}
              </Title>
              <Text c="green.8" fw={700} mt="sm">
                Từ{" "}
                {new Intl.NumberFormat("vi-VN", {
                  style: "currency",
                  currency: "VND",
                }).format(item.priceFrom)}
              </Text>
            </Card>
          ))}
        </SimpleGrid>
      )}
      {(result.totalPages > 1 || result.page > 1) && (
        <Group
          component="nav"
          aria-label="Phân trang sản phẩm"
          justify="center"
        >
          {result.page > 1 && (
            <Button
              component={Link}
              href={href(result.page - 1)}
              variant="subtle"
            >
              Trang trước
            </Button>
          )}
          {pages.map((page) => (
            <Button
              key={page}
              component={Link}
              href={href(page)}
              variant={page === result.page ? "filled" : "light"}
              aria-current={page === result.page ? "page" : undefined}
              aria-label={"Trang " + page}
            >
              {page}
            </Button>
          ))}
          {result.page < result.totalPages && (
            <Button
              component={Link}
              href={href(result.page + 1)}
              variant="subtle"
            >
              Trang sau
            </Button>
          )}
        </Group>
      )}
    </Stack>
  );
}
