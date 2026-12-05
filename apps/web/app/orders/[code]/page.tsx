import { Container } from "@mantine/core";
import { ReceiptContent } from "./receipt-content";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Xác nhận đơn hàng",
  referrer: "no-referrer",
  robots: { index: false, follow: false, nocache: true },
};
export default async function ReceiptPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  return (
    <main>
      <Container size="sm" py="xl">
        <ReceiptContent code={code} />
      </Container>
    </main>
  );
}
