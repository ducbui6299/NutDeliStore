import { test, expect, type Page } from "@playwright/test";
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
  stockId = "d".repeat(24),
  preId = "e".repeat(32),
  imageId = "f".repeat(32);
test.use({ trace: "off", screenshot: "off", video: "off" }); // Receipt capabilities must not enter test artifacts.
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
  const db = client.db(dbName);
  await db.collection("orders").deleteMany({});
  await db.collection("products").deleteMany({});
  await db.collection("products").insertOne({
    _id: id,
    name: "Hạnh nhân thanh toán",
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
        label: "Túi có sẵn",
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
        inventoryBalance: 0,
        preparationEstimate: "Chuẩn bị 2–3 ngày",
      },
    ],
  });
  await db
    .collection<{ _id: string; [key: string]: unknown }>("settings")
    .replaceOne(
      { _id: "shop" },
      { _id: "shop", shopName: "Hạt lành", shippingFee: 30000 },
      { upsert: true },
    );
});
async function add(page: Page, choice: "stock" | "pre" | "mixed" = "stock") {
  await page.goto("/products/" + id.toHexString());
  for (const label of choice === "mixed"
    ? ["Túi có sẵn", "Hũ đặt trước"]
    : [choice === "pre" ? "Hũ đặt trước" : "Túi có sẵn"]) {
    await page.getByRole("radio", { name: new RegExp(label) }).check();
    await page
      .getByRole("button", { name: "Thêm vào giỏ", exact: true })
      .click();
  }
  await page.getByRole("link", { name: /Giỏ hàng/ }).click();
  await page.getByRole("link", { name: "Tiến hành đặt hàng" }).click();
  await expect(page.getByTestId("checkout-total")).toBeVisible();
}
async function recipient(page: Page) {
  await page
    .getByRole("textbox", { name: /Tên người nhận/ })
    .fill("Khách thử nghiệm");
  await page.getByRole("textbox", { name: /Số điện thoại/ }).fill("0901234567");
  await page
    .getByRole("textbox", { name: /Địa chỉ đầy đủ/ })
    .fill("12 Đường thử, Phường thử, Thành phố thử");
  await page
    .getByRole("textbox", { name: "Ghi chú" })
    .fill("Gọi trước khi giao");
}
test("Guest receives a private COD receipt for a mixed cart with one delivery fee", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", () => errors.push("browser error"));
  await add(page, "mixed");
  await expect(page.getByTestId("checkout-total")).toContainText("95.000");
  await expect(page.getByText(/giao chung khi đủ hàng/)).toBeVisible();
  await recipient(page);
  await page.getByRole("button", { name: "Đặt hàng COD", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Đặt hàng thành công" }),
  ).toBeVisible();
  await expect(page.getByText("Chờ xác nhận", { exact: true })).toBeVisible();
  await expect(page.getByTestId("receipt-total")).toContainText("95.000");
  await expect(
    page.getByText("Chuẩn bị 2–3 ngày", { exact: true }),
  ).toBeVisible();
  const url = new URL(page.url());
  expect(url.search).toBe("");
  expect(/^#[a-f0-9]{64}$/.test(url.hash)).toBe(true);
  const response = await page.request.get(url.pathname);
  expect(response.headers()["cache-control"]).toContain("no-store");
  expect(response.headers()["referrer-policy"]).toBe("no-referrer");
  const code = url.pathname.split("/").pop()!;
  const denied = await page.request.get("/api/orders/" + code);
  expect(denied.status()).toBe(404);
  expect((await denied.text()).includes("Khách thử nghiệm")).toBe(false);
  await page.goto(url.pathname);
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Liên kết xác nhận không hợp lệ",
  );
  await page.goto("/cart");
  await expect(page.getByText("Giỏ hàng đang trống.")).toBeVisible();
  expect(errors).toEqual([]);
});

test("Lost committed response survives reload and cart changes, then retries the exact saved purchase", async ({
  page,
}) => {
  await add(page);
  await recipient(page);
  const requests: string[] = [];
  let originalCode = "";
  let storedBeforeSend = false;
  await page.route("**/api/orders", async (route) => {
    const request = route.request().postData()!;
    requests.push(request);
    if (requests.length === 1) {
      storedBeforeSend = await page.evaluate(
        (body) => localStorage.getItem("nutdeli.checkout-attempt.v1") === body,
        request,
      );
      const response = await route.fetch(); // Real API commits before we simulate the lost response.
      expect(response.status()).toBe(201);
      originalCode = (await response.json()).code;
      await route.abort("failed");
    } else {
      const response = await route.fetch();
      expect(response.status()).toBe(requests.length === 2 ? 200 : 201);
      if (requests.length === 2)
        expect((await response.json()).code === originalCode).toBe(true);
      await route.fulfill({ response });
    }
  });
  await page.getByRole("button", { name: "Đặt hàng COD", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Gửi lại lần đặt hàng đã lưu" }),
  ).toBeVisible();
  await expect(page.getByText(/Chưa nhận được phản hồi/)).toBeVisible();
  expect(storedBeforeSend).toBe(true);
  const sent = JSON.parse(requests[0]);
  expect(sent.attemptKey !== sent.receiptSecret).toBe(true);
  expect(
    /^[a-f0-9]{64}$/.test(sent.attemptKey) &&
      /^[a-f0-9]{64}$/.test(sent.receiptSecret),
  ).toBe(true);
  await page.getByRole("link", { name: "Quay lại giỏ hàng" }).click();
  await page.getByRole("textbox", { name: "Số lượng Túi có sẵn" }).fill("2");
  await expect(page.getByTestId("quoted-total")).toContainText("80.000");
  await page.getByRole("link", { name: "Tiến hành đặt hàng" }).click();
  await expect(
    page.getByRole("heading", { name: "Đặt hàng COD", exact: true }),
  ).toBeVisible();
  let repriced = false;
  await page.route("**/api/cart/quote", async (route) => {
    repriced = true;
    await route.continue();
  });
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Gửi lại lần đặt hàng đã lưu" }),
  ).toBeVisible();
  expect(repriced).toBe(false);
  await expect(
    page.getByRole("button", { name: "Đặt hàng COD", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Gửi lại lần đặt hàng đã lưu" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Đặt hàng thành công" }),
  ).toBeVisible();
  expect(requests.length === 2 && requests[0] === requests[1]).toBe(true);
  const privateUrl = new URL(page.url());
  expect(privateUrl.pathname.endsWith(originalCode)).toBe(true);
  expect(
    privateUrl.hash.slice(1) === sent.receiptSecret && privateUrl.search === "",
  ).toBe(true);
  await expect(page.getByTestId("receipt-total")).toContainText("55.000");
  await page.goto("/cart");
  await expect(
    page.getByRole("textbox", { name: "Số lượng Túi có sẵn" }),
  ).toHaveValue("2");
  await page.getByRole("link", { name: "Tiến hành đặt hàng" }).click();
  await expect(page.getByTestId("checkout-total")).toContainText("80.000");
  await recipient(page);
  await page.getByRole("button", { name: "Đặt hàng COD", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Đặt hàng thành công" }),
  ).toBeVisible();
  expect(requests.length === 3).toBe(true);
  const next = JSON.parse(requests[2]);
  expect(
    next.attemptKey !== sent.attemptKey &&
      next.receiptSecret !== sent.receiptSecret &&
      next.lines[0].quantity === 2,
  ).toBe(true);
  await expect(page.getByTestId("receipt-total")).toContainText("80.000");
});

test("Offsetting price and delivery fee changes require explicit acceptance and receipts keep the accepted snapshot", async ({
  page,
}) => {
  await add(page);
  await recipient(page);
  await expect(page.getByTestId("checkout-total")).toContainText("55.000");
  await client
    .db(dbName)
    .collection("products")
    .updateOne(
      { _id: id, "variants.id": stockId },
      { $set: { "variants.$.price": 35000 }, $inc: { revision: 1 } },
    );
  await client
    .db(dbName)
    .collection<{ _id: string; [key: string]: unknown }>("settings")
    .updateOne({ _id: "shop" }, { $set: { shippingFee: 20000 } });
  await page.getByRole("button", { name: "Đặt hàng COD", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Tôi xác nhận báo giá mới" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Đặt hàng COD", exact: true }),
  ).toBeDisabled();
  await expect(page.getByTestId("checkout-total")).toContainText("55.000");
  await expect(
    page.getByText("Phí giao hàng (một lần): 20.000 ₫", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/1 × 35.000/)).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: /Tên người nhận/ }),
  ).toHaveValue("Khách thử nghiệm");
  await page.getByRole("button", { name: "Tôi xác nhận báo giá mới" }).click();
  await page.getByRole("button", { name: "Đặt hàng COD", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Đặt hàng thành công" }),
  ).toBeVisible();
  await client
    .db(dbName)
    .collection("products")
    .updateOne(
      { _id: id },
      { $set: { name: "Tên mới", "variants.$[].price": 99000 } },
    );
  await client
    .db(dbName)
    .collection<{ _id: string; [key: string]: unknown }>("settings")
    .updateOne(
      { _id: "shop" },
      { $set: { shopName: "Cửa hàng mới", shippingFee: 50000 } },
    );
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Đặt hàng thành công" }),
  ).toBeVisible();
  await expect(page.getByTestId("receipt-total")).toContainText("55.000");
  await expect(page.getByText("Hạt lành", { exact: true })).toBeVisible();
  await expect(
    page.getByText(/Hạnh nhân thanh toán · Túi có sẵn/),
  ).toBeVisible();
  await expect(
    page.getByText("Phí giao hàng (một lần): 20.000 ₫", { exact: true }),
  ).toBeVisible();
});

test("Pre-order checkout validates recipient details before submission and preserves the preparation estimate", async ({
  page,
}) => {
  await add(page, "pre");
  await page.getByRole("button", { name: "Đặt hàng COD", exact: true }).click();
  await expect(
    page.getByText("Nhập tên người nhận từ 2 đến 100 ký tự.", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Nhập số điện thoại Việt Nam hợp lệ.", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(/Nhập địa chỉ đầy đủ từ 10 đến 500 ký tự/),
  ).toBeVisible();
  await recipient(page);
  await page.getByRole("button", { name: "Đặt hàng COD", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Đặt hàng thành công" }),
  ).toBeVisible();
  await expect(page.getByTestId("receipt-total")).toContainText("70.000");
  await expect(
    page.getByText("Chuẩn bị 2–3 ngày", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/giao chung khi đủ hàng/)).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
