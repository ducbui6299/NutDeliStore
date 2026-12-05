import { Alert, Container } from "@mantine/core";
import { ShopBrand } from "../../components/shop-brand";
import { getPublicSettings } from "../../lib/settings";
import { CartContent } from "./cart-content";
export const dynamic = "force-dynamic";
export default async function CartPage() {
  let settings;
  try {
    settings = await getPublicSettings();
  } catch {
    /* The cart remains editable during a shop-data outage. */
  }
  return (
    <main>
      <Container size="sm" py="xl">
        {settings ? (
          <ShopBrand settings={settings} />
        ) : (
          <Alert color="yellow">Chưa thể tải thông tin cửa hàng.</Alert>
        )}
        <CartContent />
      </Container>
    </main>
  );
}
