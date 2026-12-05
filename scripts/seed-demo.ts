import { createHash } from "node:crypto";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { ObjectId } from "mongodb";
import { loadConfig } from "../apps/api/src/config.js";
import { connectDatabase } from "../apps/api/src/database.js";
import type {
  ProductDocument,
  CategoryDocument,
} from "../apps/api/src/catalog/repository.js";
import type { SettingsDocument } from "../apps/api/src/settings/repository.js";
import { mediaStorage } from "../apps/api/src/media/storage.js";

// Stable, namespaced identities: reruns insert missing records, never update a
// Product, its inventory, settings, authentication records or Order history.
const identity = (key: string, length = 24) =>
  createHash("sha256")
    .update("nutdeli-demo-v1:" + key)
    .digest("hex")
    .slice(0, length);
const config = loadConfig();
const storage = mediaStorage(config.uploadDir); // enforce persistent, non-webroot storage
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
          shippingFee: 30000,
          logoUrl: null,
        },
      },
      { upsert: true },
    );
  const categories = [
    "Hạt dinh dưỡng",
    "Granola và hỗn hợp",
    "Quà tặng từ hạt",
  ];
  const now = new Date();
  for (const [index, name] of categories.entries()) {
    await database
      .collection<CategoryDocument>("categories")
      .updateOne(
        { _id: new ObjectId(identity("category:" + index)) },
        { $setOnInsert: { name, createdAt: now, updatedAt: now } },
        { upsert: true },
      );
  }
  const names = [
    "Hạnh nhân rang mộc",
    "Hạt điều nguyên vị",
    "Óc chó tách vỏ",
    "Hạt dẻ cười",
    "Mắc ca nguyên vỏ",
    "Hạt bí xanh",
    "Granola yến mạch",
    "Hỗn hợp hạt và nho",
    "Hộp quà hạt mùa mới",
    "Granola cacao",
  ];
  const assets = await Promise.all(
    ["nut-bowl.svg", "nut-pouch.svg"].map(async (name) =>
      sharp(
        await readFile(
          fileURLToPath(new URL("../assets/demo/" + name, import.meta.url)),
        ),
      )
        .webp({ quality: 85 })
        .toBuffer(),
    ),
  );
  let inserted = 0;
  for (const [index, name] of names.entries()) {
    const _id = new ObjectId(identity("product:" + index));
    const products = database.collection<ProductDocument>("products");
    if (await products.findOne({ _id }, { projection: { _id: 1 } })) continue;
    const gallery = assets.map((_, image) => ({
      id: identity(`image:${index}:${image}`, 32),
      width: 800,
      height: 640,
    }));
    await mkdir(config.uploadDir, { recursive: true });
    for (const [image, bytes] of assets.entries()) {
      try {
        await writeFile(storage.filePath(gallery[image].id), bytes, {
          flag: "wx",
        });
      } catch (error) {
        if (!(
          error &&
          typeof error === "object" &&
          "code" in error &&
          error.code === "EEXIST"
        ))
          throw error;
      }
    }
    const price = 45000 + index * 5000;
    const variants: ProductDocument["variants"] = [
      {
        id: identity(`variant:${index}:stock`),
        label: "Túi 250 g",
        price,
        active: true,
        mode: "in-stock",
        inventoryBalance: index === 5 ? 0 : 20,
      },
      {
        id: identity(`variant:${index}:pre`),
        label: "Hũ 500 g — đặt trước",
        price: price * 2 - 5000,
        active: true,
        mode: "pre-order",
        inventoryBalance: 0,
        preparationEstimate: "Chuẩn bị trong 2–3 ngày",
      },
      {
        id: identity(`variant:${index}:inactive`),
        label: "Túi dùng thử 100 g",
        price: 20000,
        active: false,
        mode: "in-stock",
        inventoryBalance: 0,
      },
    ];
    const categoryIndex = index < 6 ? 0 : index === 8 ? 2 : 1;
    const product: Omit<ProductDocument, "_id"> = {
      name,
      description: `${name}.\nThành phần: hạt và nguyên liệu như tên sản phẩm. Quy cách: túi 250 g hoặc hũ 500 g.\nBảo quản nơi khô mát, đậy kín sau khi mở. Có thể chứa hạt gây dị ứng.\nHình minh họa; kiểm tra thông tin thực tế trước khi kinh doanh.`,
      categoryId: identity("category:" + categoryIndex),
      status: index === 8 ? "draft" : index === 9 ? "hidden" : "published",
      revision: 0,
      gallery,
      thumbnailId: gallery[index % 2].id,
      variants,
      priceFrom: price,
      createdAt: now,
      updatedAt: now,
    };
    const result = await products.updateOne(
      { _id },
      { $setOnInsert: product },
      { upsert: true },
    );
    inserted += result.upsertedCount;
  }
  console.log(
    `Demo seed complete: ${inserted} missing Products inserted; existing catalog, inventory, settings, admin sessions and Orders preserved.`,
  );
} finally {
  await client.close();
}
