import { test, expect, type Page as BrowserPage } from "@playwright/test";
import { MongoClient, ObjectId } from "mongodb";
import { hash, argon2id } from "argon2";
import { loadEnvFile } from "node:process";
loadEnvFile(".env.test");
const databaseName = process.env.MONGODB_DB!;
if (!/^nutdeli_test(?:_|$)/.test(databaseName))
  throw new Error("Catalog fixtures require isolated test DB");
test.setTimeout(60000);
const client = new MongoClient(process.env.MONGODB_URI!);
test.beforeAll(async () => {
  await client.connect();
});
test.afterAll(async () => {
  await client.close();
});
test.beforeEach(async () => {
  const db = client.db(databaseName);
  await Promise.all([
    db.collection("categories").deleteMany({}),
    db.collection("products").deleteMany({}),
    db.collection("adminSessions").deleteMany({}),
    db.collection("adminLoginAttempts").deleteMany({}),
  ]);
  await db
    .collection<{ _id: string; [key: string]: unknown }>("admins")
    .replaceOne(
      { _id: "owner" },
      {
        username: "catalog-browser",
        passwordHash: await hash("catalog-browser-password", {
          type: argon2id,
        }),
        authVersion: 1,
      },
      { upsert: true },
    );
});
async function login(page: BrowserPage) {
  await page.goto("/admin/login");
  await page.getByLabel("Tên đăng nhập").fill("catalog-browser");
  await page.getByLabel(/^Mật khẩu/).fill("catalog-browser-password");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

test("Admin manages variant modes, preview, validation, hiding and persistence", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const at = new Date();
  const categoryId = new ObjectId();
  const productId = new ObjectId();
  await client
    .db(databaseName)
    .collection("categories")
    .insertOne({ _id: categoryId, name: "Hạt", createdAt: at, updatedAt: at });
  await client.db(databaseName).collection("products").insertOne({
    _id: productId,
    name: "Hạnh nhân",
    description: "Mô tả",
    categoryId: categoryId.toHexString(),
    status: "draft",
    createdAt: at,
    updatedAt: at,
  });
  await login(page);
  await page.goto("/admin/products");
  await page
    .getByRole("button", { name: "Sửa Hạnh nhân", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Thêm quy cách", exact: true })
    .click();
  await page.getByRole("button", { name: "Lưu quy cách", exact: true }).click();
  await expect(
    page.getByText("Nhập nhãn quy cách (tối đa 160 ký tự)."),
  ).toBeVisible();
  await page.getByLabel(/^Nhãn quy cách/).fill("Túi 250g");
  await page.getByLabel(/^Giá VND/).fill("-1");
  await page.getByRole("button", { name: "Lưu quy cách", exact: true }).click();
  await expect(
    page.getByText("Giá phải là số nguyên từ 0 đến 1.000.000.000 VND."),
  ).toBeVisible();
  await page.getByLabel(/^Giá VND/).fill("65000");
  await page.getByLabel(/^Tồn kho/).fill("-1");
  await page.getByRole("button", { name: "Lưu quy cách", exact: true }).click();
  await expect(
    page.getByText("Tồn kho phải là số nguyên từ 0 đến 1.000.000."),
  ).toBeVisible();
  await page.getByLabel(/^Tồn kho/).fill("0");
  await page.getByRole("button", { name: "Lưu quy cách", exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Đã lưu quy cách" }),
  ).toBeVisible();
  await expect(
    page.getByText("Hàng có sẵn · Hết hàng", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Sửa quy cách Túi 250g", exact: true })
    .click();
  await page
    .getByLabel("Chế độ bán", { exact: true })
    .selectOption("pre-order");
  await expect(page.getByLabel(/^Tồn kho/)).toHaveCount(0);
  await page.getByRole("button", { name: "Lưu quy cách", exact: true }).click();
  await expect(
    page.getByText("Nhập thời gian chuẩn bị (tối đa 240 ký tự)."),
  ).toBeVisible();
  await page.getByLabel(/^Thời gian chuẩn bị dự kiến/).fill("3–5 ngày");
  await page.getByRole("button", { name: "Lưu quy cách", exact: true }).click();
  await expect(
    page.getByText("Hàng đặt trước · Chuẩn bị: 3–5 ngày", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await page
    .getByRole("button", { name: "Sửa Hạnh nhân", exact: true })
    .click();
  await expect(
    page.getByText("Hàng đặt trước · Chuẩn bị: 3–5 ngày", { exact: true }),
  ).toBeVisible();
  const response = await page.request.get(
    "/api/admin/products/" + productId.toHexString(),
  );
  const loaded = await response.json();
  expect(loaded.variants[0].stock).toBeUndefined();
  await page
    .getByRole("button", { name: "Ẩn quy cách Túi 250g", exact: true })
    .click();
  await expect(
    page.getByText("Đã ẩn · Không khả dụng", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await page
    .getByRole("button", { name: "Sửa Hạnh nhân", exact: true })
    .click();
  await expect(
    page.getByText("Đã ẩn · Không khả dụng", { exact: true }),
  ).toBeVisible();
  expect(errors).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
