import type { Db, ClientSession } from "mongodb";
import type { StoredImage } from "../media/storage.js";
export interface SettingsDocument {
  _id: string;
  shopName: string;
  logoUrl: string | null;
  shippingFee: number;
  logo?: StoredImage | null;
}
export function settingsRepository(database: Db) {
  const collection = database.collection<SettingsDocument>("settings");
  return {
    findShop: (session?: ClientSession) =>
      collection.findOne({ _id: "shop" }, session ? { session } : {}),
    async ensureShop() {
      await collection.updateOne(
        { _id: "shop" },
        {
          $setOnInsert: {
            shopName: "NutDeli",
            logoUrl: null,
            shippingFee: 30000,
          },
        },
        { upsert: true },
      );
    },
    updateFields: (fields: { shopName?: string; shippingFee?: number }) =>
      collection.findOneAndUpdate(
        { _id: "shop" },
        { $set: fields },
        { returnDocument: "after" },
      ),
    // Return the actual displaced reference atomically: concurrent uploads never delete a newer winner.
    replaceLogo: (logo: StoredImage) =>
      collection.findOneAndUpdate(
        { _id: "shop" },
        { $set: { logo, logoUrl: null } },
        { returnDocument: "before" },
      ),
  };
}
