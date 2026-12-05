import type { PublicSettings } from "@nutdeli/contracts";
import { Group, Image, Text } from "@mantine/core";
import classes from "./shop-brand.module.css";
/** Public settings are the source of truth; the configured name also works without a logo. */
export function ShopBrand({ settings }: { settings: PublicSettings }) {
  return (
    <Group
      gap="sm"
      wrap="nowrap"
      className={classes.brand}
      aria-label="Thương hiệu cửa hàng"
    >
      {settings.logoUrl && (
        <Image
          src={settings.logoUrl}
          alt={"Logo " + settings.shopName}
          w={56}
          h={56}
          fit="contain"
        />
      )}
      <Text fw={700} size="xl" className={classes.name}>
        {settings.shopName}
      </Text>
    </Group>
  );
}
