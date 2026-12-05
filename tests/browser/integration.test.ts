import { test, expect } from "@playwright/test";
import { MongoClient } from "mongodb";
import { hash, argon2id } from "argon2";
import sharp from "sharp";
import { readFile, mkdir } from "node:fs/promises";
import path from "node:path";
import type { AdminProduct } from "@nutdeli/contracts";
const dbName = process.env.MONGODB_DB!;
if (!/^nutdeli_test(?:_|$)/.test(dbName))
  throw new Error("Isolated integration database required");
const client = new MongoClient(process.env.MONGODB_URI!);
test.use({ trace: "off", screenshot: "off", video: "off" });
test.setTimeout(90000);
test.beforeAll(async () => {
  await client.connect();
});
test.afterAll(async () => {
  await client.close();
});

test("Admin-created 24-hex variants publish, appear in search, checkout through the customer UI and complete COD through the admin UI", async ({
  page,
}, info) => {
  const db = client.db(dbName);
  for (const name of [
    "products",
    "categories",
    "orders",
    "admins",
    "adminSessions",
    "adminLoginAttempts",
  ])
    await db.collection(name).deleteMany({});
  await db.collection("admins").insertOne({
    username: "integration-owner",
    passwordHash: await hash("integration-browser-password", {
      type: argon2id,
    }),
    authVersion: 1,
  });
  await db
    .collection<{ _id: string; [key: string]: unknown }>("settings")
    .replaceOne(
      { _id: "shop" },
      { _id: "shop", shopName: "NutDeli", shippingFee: 30000 },
      { upsert: true },
    );
  const errors: string[] = [];
  page.on("pageerror", () => errors.push("browser error"));
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      /hydration|did not match|server rendered|cannot be a descendant/i.test(
        message.text(),
      )
    )
      errors.push("hydration error");
  });
  const capture = async (name: string) => {
    if (!process.env.ACCEPTANCE_SCREENSHOT_DIR) return;
    await mkdir(process.env.ACCEPTANCE_SCREENSHOT_DIR, { recursive: true });
    await page.screenshot({
      path: path.join(
        process.env.ACCEPTANCE_SCREENSHOT_DIR,
        info.project.name + "-" + name + ".png",
      ),
      fullPage: true,
    });
  };
  await page.goto("/admin/login");
  await page.getByLabel("Tên đăng nhập").fill("integration-owner");
  await page.getByLabel(/^Mật khẩu/).fill("integration-browser-password");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
  const session = await (await page.request.get("/api/admin/session")).json();
  const headers = {
    Origin: process.env.WEB_ORIGIN!,
    "X-CSRF-Token": session.csrfToken,
  };
  const categoryResponse = await page.request.post("/api/admin/categories", {
    headers,
    data: { name: "Hạt nguyên vị" },
  });
  expect(categoryResponse.status()).toBe(201);
  const category = await categoryResponse.json();
  const created = await page.request.post("/api/admin/products", {
    headers,
    data: {
      name: "Hạnh nhân rang mộc",
      description: "Thành phần: hạnh nhân.\nBảo quản nơi khô mát.",
      categoryId: category.id,
    },
  });
  expect(created.status()).toBe(201);
  let product: AdminProduct = await created.json();
  for (const variant of [
    { label: "Túi 250 g", price: 45000, mode: "in-stock", stock: 5 },
    {
      label: "Hũ 500 g",
      price: 80000,
      mode: "pre-order",
      preparationEstimate: "Chuẩn bị 2–3 ngày",
    },
  ]) {
    const response = await page.request.post(
      "/api/admin/products/" + product.id + "/variants",
      {
        headers,
        data: { revision: product.revision, active: true, ...variant },
      },
    );
    expect(response.status()).toBe(201);
    product = await response.json();
  }
  expect(product.variants.every((v) => /^[a-f0-9]{24}$/.test(v.id))).toBe(true);
  for (const name of ["nut-bowl.svg", "nut-pouch.svg"]) {
    const png = await sharp(await readFile(path.resolve("assets/demo", name)))
      .png()
      .toBuffer();
    const response = await page.request.post(
      "/api/admin/products/" + product.id + "/gallery",
      {
        headers,
        multipart: {
          revision: String(product.revision),
          images: { name: "nuts.png", mimeType: "image/png", buffer: png },
        },
      },
    );
    expect(response.status()).toBe(201);
    product = await response.json();
  }
  const published = await page.request.post(
    "/api/admin/products/" + product.id + "/publish",
    { headers, data: { revision: product.revision } },
  );
  expect(published.status()).toBe(200);
  await page.goto("/admin/products");
  await expect(
    page.getByRole("button", { name: "Sửa Hạnh nhân rang mộc", exact: true }),
  ).toBeVisible();
  await capture("admin-products");
  await page.goto("/");
  await page.getByRole("textbox", { name: "Tìm sản phẩm" }).fill("Hạnh nhân");
  await expect(
    page.getByRole("link", { name: /Hạnh nhân rang mộc/ }),
  ).toBeVisible();
  await capture("storefront");
  await page.getByRole("link", { name: /Hạnh nhân rang mộc/ }).click();
  await expect(
    page.getByRole("heading", { name: "Hạnh nhân rang mộc", exact: true }),
  ).toBeVisible();
  const choice = page.getByRole("radio", { name: /Túi 250 g/ });
  await choice.check();
  await expect(choice).toBeChecked();
  const galleryImage = page.getByRole("img", {
    name: "Hạnh nhân rang mộc — ảnh 1",
    exact: true,
  });
  await expect(galleryImage).toBeInViewport();
  await expect
    .poll(() =>
      galleryImage.evaluate(
        (image: HTMLImageElement) => image.complete && image.naturalWidth > 0,
      ),
    )
    .toBe(true);
  await expect(
    page.getByText("Đang tải cửa hàng…", { exact: true }),
  ).toHaveCount(0);
  await capture("product");
  await page.getByRole("button", { name: "Thêm vào giỏ", exact: true }).click();
  await page.getByRole("link", { name: /Giỏ hàng/ }).click();
  await expect(page.getByTestId("quoted-total")).toContainText("75.000");
  await page.reload();
  await expect(page.getByTestId("quoted-total")).toContainText("75.000");
  await page.getByRole("link", { name: "Tiến hành đặt hàng" }).click();
  await page
    .getByRole("textbox", { name: /Tên người nhận/ })
    .fill("Khách thử nghiệm");
  await page.getByRole("textbox", { name: /Số điện thoại/ }).fill("0901234567");
  await page
    .getByRole("textbox", { name: /Địa chỉ đầy đủ/ })
    .fill("12 Đường thử, Thành phố thử");
  await page.getByRole("button", { name: "Đặt hàng COD", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Đặt hàng thành công" }),
  ).toBeVisible();
  const code = new URL(page.url()).pathname.split("/").pop()!;
  const current: AdminProduct = await (
    await page.request.get("/api/admin/products/" + product.id)
  ).json();
  const stock = current.variants.find((v) => v.mode === "in-stock");
  expect(stock?.mode === "in-stock" && stock.stock === 4).toBe(true);
  await page.goto("/admin/orders");
  await page.getByRole("button", { name: "Xem " + code, exact: true }).click();
  const dialog = page.getByRole("dialog", {
    name: "Chi tiết đơn hàng",
    exact: true,
  });
  for (const name of [
    "Xác nhận đơn",
    "Bắt đầu giao hàng",
    "Hoàn tất và đã thu COD",
  ])
    await dialog.getByRole("button", { name, exact: true }).click();
  await expect(dialog.getByText("Hoàn tất", { exact: true })).toBeVisible();
  await capture("admin-order");
  expect(errors).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
