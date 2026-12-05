import { loadConfig } from "../apps/api/src/config.js";
import { connectDatabase } from "../apps/api/src/database.js";
import type { SettingsDocument } from "../apps/api/src/settings/repository.js";
const config = loadConfig();
const { client, database } = await connectDatabase(
  config.mongoUri,
  config.databaseName,
);
try {
  await database
    .collection<SettingsDocument>("settings")
    .updateOne(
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
  console.log("Shop settings initialized; existing settings preserved.");
} finally {
  await client.close();
}
