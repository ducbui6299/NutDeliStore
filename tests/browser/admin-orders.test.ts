import { test, expect, type Page } from "@playwright/test";
import { MongoClient, ObjectId } from "mongodb";
import { hash, argon2id } from "argon2";
import { loadEnvFile } from "node:process";
loadEnvFile(".env.test");
const dbName = process.env.MONGODB_DB!;
if (!/^nutdeli_test(?:_|$)/.test(dbName))
  throw new Error("Isolated order suite required");
const client = new MongoClient(process.env.MONGODB_URI!);
test.use({ trace: "off", screenshot: "off", video: "off" });
test.setTimeout(60000);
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
    "admins",
    "adminSessions",
    "adminLoginAttempts",
  ])
    await db.collection(name).deleteMany({});
  await db.collection("admins").insertOne({
    username: "orders-browser",
    passwordHash: await hash("orders-browser-password", { type: argon2id }),
    authVersion: 1,
  });
});
async function fixtures(count: number) {
  const at = new Date("2026-01-01T00:00:00Z");
  const orders = Array.from({ length: count }, (_, i) => ({
    _id: new ObjectId(),
    code: "ND-" + String(i).padStart(24, "0"),
    status: "pending",
    paymentMethod: "COD",
    recipient: {
      name: "Người nhận " + i,
      phone: "0901234567",
      address: "12 Đường Mai, phường Bến Thành, TP Hồ Chí Minh",
      note: "Gọi trước",
    },
    lines: [
      {
        productId: new ObjectId().toHexString(),
        variantId: "a".repeat(24),
        quantity: 2,
        productName: "Hạnh nhân gốc",
        variantLabel: "250 g",
        unitPrice: 25000,
        lineTotal: 50000,
        mode: "pre-order",
        preparationEstimate: "2–3 ngày",
        stockTrackedQuantity: 0,
      },
    ],
    shopName: "Hạt lành",
    subtotal: 50000,
    shippingFee: 30000,
    grandTotal: 80000,
    deliveryTogether: false,
    attemptKey: String(i).padStart(64, "0"),
    requestDigest: "a".repeat(64),
    receiptSecretHash: "b".repeat(64),
    createdAt: at,
    updatedAt: at,
  }));
  if (count) await client.db(dbName).collection("orders").insertMany(orders);
  return orders.reverse();
}
async function login(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Tên đăng nhập").fill("orders-browser");
  await page.getByLabel(/^Mật khẩu/).fill("orders-browser-password");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
}
test("Admin opens snapshot detail and records each COD fulfillment step", async ({
  page,
}) => {
  const [order] = await fixtures(1);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await login(page);
  await page.getByRole("link", { name: "Đơn hàng", exact: true }).click();
  await page
    .getByRole("button", { name: "Xem " + order!.code, exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByText(order!.recipient.address, { exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByText("Hạnh nhân gốc · 250 g", { exact: true }),
  ).toBeVisible();
  await expect(dialog.getByText("2–3 ngày", { exact: false })).toBeVisible();
  for (const label of [
    "Xác nhận đơn",
    "Bắt đầu giao hàng",
    "Hoàn tất và đã thu COD",
  ])
    await dialog.getByRole("button", { name: label, exact: true }).click();
  await expect(
    dialog.getByText("Giao thành công · Đã thu COD", { exact: true }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Đóng", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Xem " + order!.code, exact: true }),
  ).toBeFocused();
  await page.reload();
  await expect(
    page.getByRole("cell").getByText("Hoàn tất", { exact: true }),
  ).toBeVisible();
  expect(errors).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("135 orders virtualize stable ID actions, keyboard focus and URL pages", async ({
  page,
}) => {
  const orders = await fixtures(135);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (
      m.type() === "error" &&
      /hydration|did not match|server rendered|cannot be a descendant/i.test(
        m.text(),
      )
    )
      errors.push(m.text());
  });
  await login(page);
  await page.goto("/admin/orders?limit=100");
  const scroller = page.getByRole("region", {
    name: "Bảng đơn hàng có thể cuộn",
    exact: true,
  });
  await expect(scroller).toBeVisible();
  expect(
    await page.getByRole("button", { name: /^Xem ND-/ }).count(),
  ).toBeLessThan(40);
  await scroller.focus();
  await scroller.press("End");
  const target = orders[99]!;
  const view = page.getByRole("button", {
    name: "Xem " + target.code,
    exact: true,
  });
  await expect(view).toBeVisible();
  await view.focus();
  await view.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByText(target.recipient.name, { exact: true }),
  ).toBeVisible();
  await dialog
    .getByRole("button", { name: "Xác nhận đơn", exact: true })
    .click();
  await expect(dialog.getByText("Đã xác nhận", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Đóng", exact: true }).click();
  await expect(view).toBeFocused();
  await page.getByRole("button", { name: "Trang sau", exact: true }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(
    page.getByText("135 kết quả · Trang 2/2", { exact: true }),
  ).toBeVisible();
  const next = page.getByRole("button", {
    name: "Xem " + orders[100]!.code,
    exact: true,
  });
  await next.click();
  await expect(
    dialog.getByText(orders[100]!.recipient.name, { exact: true }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Đóng", exact: true }).click();
  await expect(next).toBeFocused();
  await page.goto("/admin/orders?limit=100&page=3");
  await expect(
    page.getByText("Chưa có đơn hàng.", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("135 kết quả · Trang 3/2", { exact: true }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
test("Short and empty pages are ordinary; failed lists and details retry and stale selections are ignored", async ({
  page,
}) => {
  const orders = await fixtures(10);
  await login(page);
  let fail = true;
  await page.route("**/api/admin/orders?**", async (route) => {
    if (fail) {
      fail = false;
      await route.fulfill({
        status: 503,
        json: {
          error: { code: "UNAVAILABLE", message: "Tạm thời không kết nối." },
        },
      });
    } else await route.continue();
  });
  await page.goto("/admin/orders?limit=20");
  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
  await page.getByRole("button", { name: "Thử lại", exact: true }).click();
  await expect(
    page.getByText("10 kết quả · Trang 1/1", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", {
      name: "Bảng đơn hàng có thể cuộn",
      exact: true,
    }),
  ).toHaveCount(0);
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const first = orders[0]!,
    second = orders[1]!;
  await page.route(
    "**/api/admin/orders/" + first._id.toHexString(),
    async (route) => {
      const response = await route.fetch();
      await gate;
      await route.fulfill({ response }).catch(() => {});
    },
  );
  await page
    .getByRole("button", { name: "Xem " + first.code, exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByText("Đang tải chi tiết…", { exact: true }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Đóng", exact: true }).click();
  await page
    .getByRole("button", { name: "Xem " + second.code, exact: true })
    .click();
  await expect(
    dialog.getByText(second.recipient.name, { exact: true }),
  ).toBeVisible();
  release();
  await expect(
    dialog.getByText(first.recipient.name, { exact: true }),
  ).toHaveCount(0);
  await dialog.getByRole("button", { name: "Đóng", exact: true }).click();
  await client.db(dbName).collection("orders").deleteMany({});
  let requests = 0;
  page.on("request", (req) => {
    if (req.url().includes("/api/admin/orders?")) requests++;
  });
  await page.reload();
  await expect(
    page.getByText("Chưa có đơn hàng.", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("0 kết quả · Trang 1/0", { exact: true }),
  ).toBeVisible();
  await page.getByRole("heading", { name: "Đơn hàng", exact: true }).click();
  expect(requests).toBe(1);
});
