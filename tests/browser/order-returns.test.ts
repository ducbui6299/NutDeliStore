import { test, expect, type Page } from "@playwright/test";
import { MongoClient } from "mongodb";
import { hash, argon2id } from "argon2";
import sharp from "sharp";
import { loadEnvFile } from "node:process";
import type { AdminProduct } from "@nutdeli/contracts";
loadEnvFile(".env.test");
const dbName = process.env.MONGODB_DB!;
if (!/^nutdeli_test(?:_|$)/.test(dbName))
  throw new Error("Isolated returns suite required");
const client = new MongoClient(process.env.MONGODB_URI!);
test.use({ trace: "off", screenshot: "off", video: "off" });
test.setTimeout(90000);
test.beforeAll(async () => {
  await client.connect();
});
test.afterAll(async () => {
  await client.close();
});
test.beforeEach(async () => {
  const db = client.db(dbName);
  for (const name of [
    "orders",
    "products",
    "categories",
    "admins",
    "adminSessions",
    "adminLoginAttempts",
  ])
    await db.collection(name).deleteMany({});
  await db.collection("admins").insertOne({
    username: "returns-browser",
    passwordHash: await hash("returns-browser-password", { type: argon2id }),
    authVersion: 1,
  });
  await db
    .collection<{ _id: string; [key: string]: unknown }>("settings")
    .replaceOne(
      { _id: "shop" },
      { _id: "shop", shopName: "Hạt lành", shippingFee: 30000 },
      { upsert: true },
    );
});
async function setup(page: Page) {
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
  await page.goto("/admin/login");
  await page.getByLabel("Tên đăng nhập").fill("returns-browser");
  await page.getByLabel(/^Mật khẩu/).fill("returns-browser-password");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
  const csrf = (await (await page.request.get("/api/admin/session")).json())
    .csrfToken;
  const headers = { Origin: process.env.WEB_ORIGIN!, "X-CSRF-Token": csrf };
  const category = await (
    await page.request.post("/api/admin/categories", {
      headers,
      data: { name: "Hạt hoàn hàng" },
    })
  ).json();
  let product: AdminProduct = await (
    await page.request.post("/api/admin/products", {
      headers,
      data: {
        name: "Hạnh nhân hoàn hàng",
        description: "Hạt sạch",
        categoryId: category.id,
      },
    })
  ).json();
  for (const variant of [
    { label: "Túi nhỏ", mode: "in-stock", stock: 5 },
    { label: "Túi lớn", mode: "in-stock", stock: 7 },
    {
      label: "Hũ đặt trước",
      mode: "pre-order",
      preparationEstimate: "2–3 ngày",
    },
  ]) {
    const response = await page.request.post(
      "/api/admin/products/" + product.id + "/variants",
      {
        headers,
        data: {
          revision: product.revision,
          price: 25000,
          active: true,
          ...variant,
        },
      },
    );
    expect(response.status()).toBe(201);
    product = await response.json();
  }
  const png = await sharp({
    create: { width: 24, height: 24, channels: 3, background: "green" },
  })
    .png()
    .toBuffer();
  const upload = await page.request.post(
    "/api/admin/products/" + product.id + "/gallery",
    {
      headers,
      multipart: {
        revision: String(product.revision),
        images: { name: "nuts.png", mimeType: "image/png", buffer: png },
      },
    },
  );
  expect(upload.status()).toBe(201);
  product = await upload.json();
  const publish = await page.request.post(
    "/api/admin/products/" + product.id + "/publish",
    { headers, data: { revision: product.revision } },
  );
  expect(publish.status()).toBe(200);
  await page.goto("/products/" + product.id);
  for (const label of ["Túi nhỏ", "Túi lớn", "Hũ đặt trước"]) {
    await page.getByRole("radio", { name: new RegExp(label) }).check();
    await page
      .getByRole("button", { name: "Thêm vào giỏ", exact: true })
      .click();
  }
  await page.getByRole("link", { name: /Giỏ hàng/ }).click();
  await page.getByRole("link", { name: "Tiến hành đặt hàng" }).click();
  await expect(page.getByTestId("checkout-total")).toContainText("105.000");
  await page
    .getByRole("textbox", { name: /Tên người nhận/ })
    .fill("Khách thử nghiệm");
  await page.getByRole("textbox", { name: /Số điện thoại/ }).fill("0901234567");
  await page
    .getByRole("textbox", { name: /Địa chỉ đầy đủ/ })
    .fill("12 Đường thử, Phường thử, Thành phố thử");
  await page.getByRole("button", { name: "Đặt hàng COD", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Đặt hàng thành công" }),
  ).toBeVisible();
  const receiptUrl = page.url();
  const code = new URL(receiptUrl).pathname.split("/").pop()!;
  const orders = (await (await page.request.get("/api/admin/orders")).json())
    .items;
  const order = orders.find((o: { code: string }) => o.code === code);
  const stock = async () => {
    const current: AdminProduct = await (
      await page.request.get("/api/admin/products/" + product.id)
    ).json();
    return current.variants.map((v) =>
      v.mode === "in-stock" ? v.stock : undefined,
    );
  };
  expect(await stock()).toEqual([4, 6, undefined]);
  await page.goto("/admin/orders");
  const view = page.getByRole("button", { name: "Xem " + code, exact: true });
  await view.click();
  const dialog = page.getByRole("dialog", {
    name: "Chi tiết đơn hàng",
    exact: true,
  });
  return { product, order, receiptUrl, headers, errors, stock, view, dialog };
}
for (const source of ["pending", "confirmed"]) {
  test(
    "Admin cancels " +
      source +
      " mixed checkout with confirmation and visible stock result",
    async ({ page }) => {
      const fixture = await setup(page);
      if (source === "confirmed")
        await fixture.dialog
          .getByRole("button", { name: "Xác nhận đơn", exact: true })
          .click();
      await fixture.dialog
        .getByRole("button", { name: "Hủy đơn", exact: true })
        .click();
      const confirm = page.getByRole("dialog", {
        name: "Xác nhận hủy đơn",
        exact: true,
      });
      await expect(confirm.getByText(/Hàng có sẵn.*cộng trả/)).toBeVisible();
      await confirm
        .getByRole("button", { name: "Quay lại", exact: true })
        .click();
      expect(await fixture.stock()).toEqual([4, 6, undefined]);
      await fixture.dialog
        .getByRole("button", { name: "Hủy đơn", exact: true })
        .click();
      await confirm
        .getByRole("button", { name: "Xác nhận hủy đơn", exact: true })
        .click();
      await expect(
        fixture.dialog.getByText("Đã hủy", { exact: true }),
      ).toBeVisible();
      await expect(fixture.dialog.getByRole("status")).toContainText(
        "Đã hủy đơn",
      );
      expect(await fixture.stock()).toEqual([5, 7, undefined]);
      await expect(
        fixture.dialog.getByRole("button", { name: "Hủy đơn", exact: true }),
      ).toHaveCount(0);
      await fixture.dialog
        .getByRole("button", { name: "Đóng", exact: true })
        .click();
      await expect(fixture.view).toBeFocused();
      await page.goto(fixture.receiptUrl);
      await expect(page.getByText("Đã hủy", { exact: true })).toBeVisible();
      expect(fixture.errors).toEqual([]);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
    },
  );
}
test("Shipping return requires unchecked physical confirmation and shows returned private receipt", async ({
  page,
}) => {
  const fixture = await setup(page);
  await fixture.dialog
    .getByRole("button", { name: "Xác nhận đơn", exact: true })
    .click();
  await fixture.dialog
    .getByRole("button", { name: "Bắt đầu giao hàng", exact: true })
    .click();
  await expect(
    fixture.dialog.getByRole("button", { name: "Hủy đơn", exact: true }),
  ).toHaveCount(0);
  await fixture.dialog
    .getByRole("button", { name: "Nhận hoàn hàng", exact: true })
    .click();
  const confirm = page.getByRole("dialog", {
    name: "Xác nhận nhận hoàn hàng",
    exact: true,
  });
  const checkbox = confirm.getByRole("checkbox", {
    name: "Shop đã thực nhận lại hàng",
    exact: true,
  });
  await expect(checkbox).not.toBeChecked();
  await expect(
    confirm.getByRole("button", {
      name: "Xác nhận nhận hoàn hàng",
      exact: true,
    }),
  ).toBeDisabled();
  await checkbox.check();
  await confirm.getByRole("button", { name: "Quay lại", exact: true }).click();
  await fixture.dialog
    .getByRole("button", { name: "Nhận hoàn hàng", exact: true })
    .click();
  await expect(checkbox).not.toBeChecked();
  await checkbox.check();
  await confirm
    .getByRole("button", { name: "Xác nhận nhận hoàn hàng", exact: true })
    .click();
  await expect(
    fixture.dialog.getByText("Đã hoàn hàng", { exact: true }),
  ).toBeVisible();
  await expect(fixture.dialog.getByRole("status")).toContainText(
    "Đã ghi nhận hoàn hàng",
  );
  expect(await fixture.stock()).toEqual([5, 7, undefined]);
  await expect(
    fixture.dialog.getByRole("button", { name: "Nhận hoàn hàng", exact: true }),
  ).toHaveCount(0);
  await page.goto(fixture.receiptUrl);
  await expect(page.getByText("Đã hoàn hàng", { exact: true })).toBeVisible();
  expect(fixture.errors).toEqual([]);
});
test("Stale cancellation explains conflict and reloads the current order without credit", async ({
  page,
}) => {
  const fixture = await setup(page);
  await fixture.dialog
    .getByRole("button", { name: "Hủy đơn", exact: true })
    .click();
  for (const [expectedStatus, status] of [
    ["pending", "confirmed"],
    ["confirmed", "shipping"],
  ]) {
    const response = await page.request.patch(
      "/api/admin/orders/" + fixture.order.id + "/status",
      { headers: fixture.headers, data: { expectedStatus, status } },
    );
    expect(response.status()).toBe(200);
  }
  await page
    .getByRole("dialog", { name: "Xác nhận hủy đơn", exact: true })
    .getByRole("button", { name: "Xác nhận hủy đơn", exact: true })
    .click();
  await expect(
    fixture.dialog
      .getByRole("alert")
      .filter({ hasText: "Trạng thái đã thay đổi" }),
  ).toContainText("Trạng thái đã thay đổi");
  expect(await fixture.stock()).toEqual([4, 6, undefined]);
  await fixture.dialog
    .getByRole("button", { name: "Tải lại đơn hàng", exact: true })
    .click();
  await expect(
    fixture.dialog.getByText("Đang giao", { exact: true }),
  ).toBeVisible();
});
