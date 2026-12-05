import { Container } from "@mantine/core";
import { CheckoutContent } from "./checkout-content";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Đặt hàng COD",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};
export default function CheckoutPage() {
  return (
    <main>
      <Container size="sm" py="xl">
        <CheckoutContent />
      </Container>
    </main>
  );
}
