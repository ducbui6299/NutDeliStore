import { ShopBrand } from "../components/shop-brand";
import { Suspense } from "react";
import { Skeleton } from "@mantine/core";
import { StorefrontGrid } from "./storefront-grid";
import { Alert, Badge, Container, Text, Title } from "@mantine/core";
import Link from "next/link";
import { getPublicSettings } from "../lib/settings";
import classes from "./home.module.css";
export const dynamic = "force-dynamic";
export async function generateMetadata() {
  try {
    const settings = await getPublicSettings();
    return { title: settings.shopName + " · Hạt lành mỗi ngày" };
  } catch {
    return { title: "Cửa hàng · Hạt lành mỗi ngày" };
  }
}
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  let settings;
  try {
    settings = await getPublicSettings();
  } catch {
    return (
      <main className={classes.shell}>
        <Container size="sm" py="xl">
          <Alert
            color="green"
            title="Chưa thể tải thông tin cửa hàng"
            role="alert"
          >
            Kết nối đang gián đoạn. Bạn vui lòng thử lại sau ít phút.
            <Text mt="md">
              <Link href="/">Thử lại</Link>
            </Text>
          </Alert>
        </Container>
      </main>
    );
  }
  return (
    <main className={classes.shell}>
      <header className={classes.header}>
        <ShopBrand settings={settings} />
        <Badge color="green" variant="light" size="lg">
          Từ những điều tự nhiên
        </Badge>
      </header>
      <section className={classes.intro}>
        <Text
          tt="uppercase"
          fw={700}
          size="sm"
          c="green.8"
          style={{ letterSpacing: ".16em" }}
        >
          Hạt lành · Vị ngon · Mỗi ngày
        </Text>
        <Title order={1} className={classes.title}>
          {settings.shopName}
        </Title>
        <Text size="xl" c="dimmed" className={classes.caption}>
          Một chút giòn bùi, một ngày thêm lành. Cùng khám phá những loại hạt và
          thực phẩm từ hạt được chọn cho bữa ăn của bạn.
        </Text>
      </section>
      <Text mb="lg" size="sm" c="green.8">
        Phí giao hàng cố định:{" "}
        {new Intl.NumberFormat("vi-VN", {
          style: "currency",
          currency: "VND",
        }).format(settings.shippingFee)}
      </Text>
      <Suspense
        key={JSON.stringify(query)}
        fallback={<Skeleton height={320} aria-label="Đang tải sản phẩm" />}
      >
        <StorefrontGrid query={query} />
      </Suspense>
      <footer className={classes.footer}>
        {settings.shopName} · Chăm chút từ những điều nhỏ.
      </footer>
    </main>
  );
}
