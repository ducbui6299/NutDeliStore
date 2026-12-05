import { Alert, Container, Text } from "@mantine/core";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicProduct } from "../../../lib/catalog";
import { ProductDetail } from "./product-detail";
export const dynamic = "force-dynamic";
export default async function ProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^[a-f0-9]{24}$/.test(id)) notFound();
  let product;
  try {
    product = await getPublicProduct(id);
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") notFound();
    return (
      <main>
        <Container py="xl">
          <Alert role="alert" color="red" title="Chưa thể tải sản phẩm">
            <Text>Vui lòng thử lại sau ít phút.</Text>
            <Link href={"/products/" + id}>Thử lại</Link>
          </Alert>
        </Container>
      </main>
    );
  }
  return (
    <main>
      <Container size="lg" py="xl">
        <Link href="/">← Xem tất cả sản phẩm</Link>
        <ProductDetail initial={product} />
      </Container>
    </main>
  );
}
