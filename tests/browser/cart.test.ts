import { test, expect } from "@playwright/test";
import { MongoClient, ObjectId } from "mongodb";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { loadEnvFile } from "node:process";
loadEnvFile(".env.test");
const dbName = process.env.MONGODB_DB!;
if (!/^nutdeli_test(?:_|$)/.test(dbName)) throw new Error("Test DB required");
const client = new MongoClient(process.env.MONGODB_URI!);
const id = new ObjectId(),
  stockId = "a".repeat(32),
  preId = "b".repeat(32),
  imageId = "c".repeat(32);
test.beforeAll(async () => {
  await client.connect();
  await mkdir(process.env.UPLOAD_DIR!, { recursive: true });
  await writeFile(
    path.join(process.env.UPLOAD_DIR!, imageId + ".webp"),
    await sharp({
      create: { width: 30, height: 30, channels: 3, background: "green" },
    })
      .webp()
      .toBuffer(),
  );
});
test.afterAll(async () => {
  await client.close();
});
test.beforeEach(async () => {
  await client.db(dbName).collection("products").deleteMany({});
  await client
    .db(dbName)
    .collection("products")
    .insertOne({
      _id: id,
      name: "Hạnh nhân giỏ hàng",
      description: "Hạt nguyên chất",
      categoryId: new ObjectId().toHexString(),
      status: "published",
      revision: 0,
      gallery: [{ id: imageId, width: 30, height: 30 }],
      thumbnailId: imageId,
      priceFrom: 25000,
      createdAt: new Date(),
      updatedAt: new Date(),
      variants: [
        {
          id: stockId,
          label: "Túi 250 g",
          price: 25000,
          active: true,
          mode: "in-stock",
          inventoryBalance: 10,
        },
        {
          id: preId,
          label: "Hũ đặt trước",
          price: 40000,
          active: true,
          mode: "pre-order",
          inventoryBalance: 99,
          preparationEstimate: "Chuẩn bị 2–3 ngày",
        },
      ],
    });
  await client
    .db(dbName)
    .collection<{ _id: string; [key: string]: unknown }>("settings")
    .replaceOne(
      { _id: "shop" },
      { _id: "shop", shopName: "Hạt lành", shippingFee: 30000 },
      { upsert: true },
    );
});
test("Guest adds only a selected variant, changes quantity, reloads and removes the persisted cart", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/products/" + id.toHexString());
  await expect(
    page.getByRole("button", { name: "Thêm vào giỏ" }),
  ).toBeDisabled();
  await page.getByRole("radio", { name: /Túi 250 g/ }).check();
  await page.getByRole("button", { name: "Thêm vào giỏ" }).click();
  await page.getByRole("link", { name: /Giỏ hàng/ }).click();
  await expect(
    page.getByText("Báo giá đã cập nhật", { exact: true }),
  ).toBeVisible();
  await page.getByRole("textbox", { name: "Số lượng Túi 250 g" }).fill("3");
  await expect(page.getByTestId("estimated-subtotal")).toContainText("75.000");
  await expect(page.getByTestId("quoted-total")).toContainText("105.000");
  await page.reload();
  await expect(
    page.getByRole("textbox", { name: "Số lượng Túi 250 g" }),
  ).toHaveValue("3");
  await page.getByRole("button", { name: "Xóa Túi 250 g" }).click();
  await expect(page.getByText("Giỏ hàng đang trống.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Giỏ hàng đang trống.")).toBeVisible();
  expect(errors).toEqual([]);
});

const snapshot = (variantId = stockId, quantity = 1) => ({
  productId: id.toHexString(),
  variantId,
  quantity,
  productName: "Hạnh nhân giỏ hàng",
  variantLabel: variantId === stockId ? "Túi 250 g" : "Hũ đặt trước",
  unitPrice: variantId === stockId ? 25000 : 40000,
  ...(variantId === stockId
    ? { mode: "in-stock" }
    : { mode: "pre-order", preparationEstimate: "Chuẩn bị 2–3 ngày" }),
});
test("Mixed cart shows preparation time and one current shipping fee, refreshing changed server prices", async ({
  page,
}) => {
  await page.goto("/products/" + id.toHexString());
  await page.getByRole("radio", { name: /Túi 250 g/ }).check();
  await page.getByRole("button", { name: "Thêm vào giỏ" }).click();
  await page.getByRole("radio", { name: /Hũ đặt trước/ }).check();
  await page.getByRole("button", { name: "Thêm vào giỏ" }).click();
  await page.getByRole("link", { name: /Giỏ hàng/ }).click();
  await expect(page.getByTestId("quoted-total")).toContainText("95.000");
  await expect(page.getByText(/được giao chung khi đủ hàng/)).toBeVisible();
  await expect(
    page.getByText("Hàng đặt trước · Chuẩn bị 2–3 ngày"),
  ).toBeVisible();
  await client
    .db(dbName)
    .collection("products")
    .updateOne({ _id: id }, { $set: { "variants.0.price": 30000 } });
  await client
    .db(dbName)
    .collection<{ _id: string; shippingFee: number }>("settings")
    .updateOne({ _id: "shop" }, { $set: { shippingFee: 20000 } });
  await page
    .getByRole("button", { name: "Cập nhật báo giá", exact: true })
    .click();
  await expect(page.getByTestId("quoted-total")).toContainText("90.000");
  await expect(page.getByTestId("estimated-subtotal")).toContainText("70.000");
  await expect(page.getByText(/Phí giao hàng \(một lần\):/)).toContainText(
    "20.000",
  );
});
test("Corrupt browser data resets safely, and an old unavailable line can be removed with clear feedback", async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("cart-corruption-tested")) {
      localStorage.setItem("nutdeli.cart.v1", "{broken");
      sessionStorage.setItem("cart-corruption-tested", "yes");
    }
  });
  await page.goto("/cart");
  await expect(page.getByText("Giỏ hàng đang trống.")).toBeVisible();
  await expect(
    page.getByText(/Dữ liệu giỏ hàng cũ không hợp lệ/),
  ).toBeVisible();
  await page.evaluate(
    (line) => localStorage.setItem("nutdeli.cart.v1", JSON.stringify([line])),
    snapshot(),
  );
  await client
    .db(dbName)
    .collection("products")
    .updateOne({ _id: id }, { $set: { "variants.0.active": false } });
  // Remove the init script by navigating in a new document after explicitly overriding its value.
  await page.addInitScript(
    (line) => localStorage.setItem("nutdeli.cart.v1", JSON.stringify([line])),
    snapshot(),
  );
  await page.reload();
  await expect(
    page.getByText(/Sản phẩm hoặc quy cách không còn bán/),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Xóa các dòng không còn phù hợp" })
    .click();
  await expect(page.getByText("Giỏ hàng đang trống.")).toBeVisible();
});
test("Out-of-stock persisted selection receives line feedback and keeps quantity editable", async ({
  page,
}) => {
  await page.addInitScript(
    (line) => localStorage.setItem("nutdeli.cart.v1", JSON.stringify([line])),
    snapshot(stockId, 11),
  );
  await page.goto("/cart");
  await expect(
    page.getByText(/Quy cách đã hết hàng hoặc không đủ số lượng/),
  ).toBeVisible();
  await page.getByRole("textbox", { name: "Số lượng Túi 250 g" }).fill("2");
  await expect(page.getByTestId("quoted-total")).toContainText("80.000");
  await expect(
    page.getByText(/Quy cách đã hết hàng hoặc không đủ số lượng/),
  ).toHaveCount(0);
});
test("Immediate estimates and newest quantities survive a delayed older real quote", async ({
  page,
}) => {
  await page.addInitScript(
    (line) => localStorage.setItem("nutdeli.cart.v1", JSON.stringify([line])),
    snapshot(),
  );
  let release: (() => void) | undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let received: (() => void) | undefined;
  const waiting = new Promise<void>((resolve) => {
    received = resolve;
  });
  let calls = 0;
  await page.route("**/api/cart/quote", async (route) => {
    calls++;
    const body = route.request().postDataJSON();
    const response = await route.fetch();
    if (body.lines[0].quantity === 2) {
      received!();
      await held;
    }
    try {
      await route.fulfill({ response });
    } catch {
      /* The superseded fetch can already be aborted. */
    }
  });
  await page.goto("/cart");
  await expect(page.getByTestId("quoted-total")).toContainText("55.000");
  await page.getByRole("textbox", { name: "Số lượng Túi 250 g" }).fill("2");
  await waiting;
  await expect(page.getByTestId("estimated-subtotal")).toContainText("50.000");
  await expect(page.getByTestId("quoted-total")).toHaveCount(0);
  await page.getByRole("textbox", { name: "Số lượng Túi 250 g" }).fill("3");
  await expect(page.getByTestId("quoted-total")).toContainText("105.000");
  release!();
  await page
    .getByRole("button", { name: "Cập nhật báo giá", exact: true })
    .click();
  await expect(page.getByTestId("quoted-total")).toContainText("105.000");
  await expect(
    page.getByRole("textbox", { name: "Số lượng Túi 250 g" }),
  ).toHaveValue("3");
  expect(calls).toBe(4);
});
