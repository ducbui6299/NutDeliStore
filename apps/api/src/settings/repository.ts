import type { Db } from "mongodb";
export interface SettingsDocument {
  _id: string;
  shopName: string;
  logoUrl: string | null;
  shippingFee: number;
}
export function settingsRepository(database: Db) {
  const collection = database.collection<SettingsDocument>("settings");
  return {
    findShop: () =>
      collection.findOne(
        { _id: "shop" },
        { projection: { _id: 0, shopName: 1, logoUrl: 1, shippingFee: 1 } },
      ),
  };
}
