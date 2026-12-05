import type { PublicSettings } from "@nutdeli/contracts";
import type { settingsRepository } from "./repository.js";
export function settingsService(
  repository: ReturnType<typeof settingsRepository>,
) {
  return {
    async getPublic(): Promise<PublicSettings | null> {
      const shop = await repository.findShop();
      if (!shop) return null;
      return {
        shopName: shop.shopName,
        logoUrl: shop.logoUrl,
        shippingFee: shop.shippingFee,
      };
    },
  };
}
