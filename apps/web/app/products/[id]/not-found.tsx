import { Container, Title } from "@mantine/core";
import Link from "next/link";
export default function NotFound() {
  return (
    <main>
      <Container py="xl">
        <Title order={1}>Không tìm thấy sản phẩm</Title>
        <Link href="/">Xem sản phẩm đang bán</Link>
      </Container>
    </main>
  );
}
