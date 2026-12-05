import sharp from "sharp";
import { test, expect, type Page } from "@playwright/test";
import { MongoClient } from "mongodb";
import { hash, argon2id } from "argon2";
import { loadEnvFile } from "node:process";
loadEnvFile(".env.test");
const dbName = process.env.MONGODB_DB!;
if (!/^nutdeli_test(?:_|$)/.test(dbName))
  throw new Error("Settings fixtures require isolated test DB");
const client = new MongoClient(process.env.MONGODB_URI!);
test.setTimeout(60000);
test.beforeAll(async () => {
  await client.connect();
});
test.afterAll(async () => {
  await client.close();
});
test.beforeEach(async () => {
  const db = client.db(dbName);
  await Promise.all([
    db.collection("adminSessions").deleteMany({}),
    db.collection("adminLoginAttempts").deleteMany({}),
  ]);
  await db
    .collection<{ _id: string; [key: string]: unknown }>("admins")
    .replaceOne(
      { _id: "owner" },
      {
        username: "settings-browser",
        passwordHash: await hash("settings-browser-password", {
          type: argon2id,
        }),
        authVersion: 1,
      },
      { upsert: true },
    );
  await db
    .collection<{ _id: string; [key: string]: unknown }>("settings")
    .replaceOne(
      { _id: "shop" },
      { shopName: "Shop ban đầu", shippingFee: 30000, logoUrl: null },
      { upsert: true },
    );
});
async function login(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Tên đăng nhập").fill("settings-browser");
  await page.getByLabel(/^Mật khẩu/).fill("settings-browser-password");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await page
    .getByRole("link", { name: "Cấu hình cửa hàng", exact: true })
    .click();
  await expect(page.getByLabel(/^Tên cửa hàng/)).toHaveValue("Shop ban đầu");
}
const png = await sharp({
  create: { width: 32, height: 24, channels: 3, background: "green" },
})
  .png()
  .toBuffer();
test("Admin saves name, free shipping and replacement logos with reload and public branding on desktop/mobile", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (
      m.type() === "error" &&
      /hydration|did not match|server rendered/i.test(m.text())
    )
      errors.push(m.text());
  });
  await login(page);
  await expect(
    page.getByText("Chưa có logo. Cửa hàng hiển thị tên đã cấu hình."),
  ).toBeVisible();
  const name = "Hạt lành <script>alert(1)</script>";
  await page.getByLabel(/^Tên cửa hàng/).fill(name);
  await page.getByLabel(/^Phí giao hàng/).fill("0");
  await page.getByRole("button", { name: "Lưu cấu hình", exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Đã lưu cấu hình cửa hàng." }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByLabel(/^Tên cửa hàng/)).toHaveValue(name);
  await expect(page.getByLabel(/^Phí giao hàng/)).toHaveValue("0");
  await page.locator("input[type=file]").setInputFiles({
    name: "spoof.png",
    mimeType: "image/png",
    buffer: Buffer.from("not an image"),
  });
  await page.getByRole("button", { name: "Tải logo lên", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Chỉ nhận ảnh JPEG, PNG hoặc WebP hợp lệ",
  );
  await page
    .locator("input[type=file]")
    .setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: png });
  await page.getByRole("button", { name: "Tải logo lên", exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Đã lưu logo cửa hàng." }),
  ).toBeVisible();
  const firstUrl = (await (await page.request.get("/api/settings")).json())
    .logoUrl;
  await page.locator("input[type=file]").setInputFiles({
    name: "replacement.png",
    mimeType: "image/png",
    buffer: png,
  });
  await page.getByRole("button", { name: "Tải logo lên", exact: true }).click();
  await expect
    .poll(
      async () =>
        (await (await page.request.get("/api/settings")).json()).logoUrl,
    )
    .not.toBe(firstUrl);
  await page.reload();
  const image = page.getByRole("img", { name: "Logo " + name, exact: true });
  await expect(image).toBeVisible();
  expect(
    await image.evaluate(
      (img: HTMLImageElement) => img.complete && img.naturalWidth > 0,
    ),
  ).toBe(true);
  expect((await page.request.get(firstUrl)).status()).toBe(404);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  await expect(page).toHaveTitle(name + " · Hạt lành mỗi ngày");
  const publicLogo = page.getByRole("img", {
    name: "Logo " + name,
    exact: true,
  });
  await expect(publicLogo).toBeVisible();
  expect(
    await publicLogo.evaluate(
      (img: HTMLImageElement) => img.complete && img.naturalWidth > 0,
    ),
  ).toBe(true);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
});
test("Settings validate fee and recover from a failed load while exposing save progress", async ({
  page,
}) => {
  await login(page);
  await page.getByLabel(/^Phí giao hàng/).fill("1.5");
  await page.getByRole("button", { name: "Lưu cấu hình", exact: true }).click();
  await expect(
    page.getByText("Nhập số nguyên VND từ 0 đến 1.000.000.000."),
  ).toBeVisible();
  await page.route("**/api/admin/settings", (route) => route.abort());
  await page.reload();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Không thể tải cấu hình",
  );
  await page.unroute("**/api/admin/settings");
  await page
    .getByRole("button", { name: "Tải lại cấu hình", exact: true })
    .click();
  await expect(page.getByLabel(/^Tên cửa hàng/)).toHaveValue("Shop ban đầu");
  await page.getByLabel(/^Phí giao hàng/).fill("25000");
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/admin/settings", async (route) => {
    if (route.request().method() === "PATCH") {
      const response = await route.fetch();
      await held;
      await route.fulfill({ response });
    } else await route.continue();
  });
  await page.getByRole("button", { name: "Lưu cấu hình", exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Đang lưu cấu hình" }),
  ).toBeVisible();
  await expect(page.getByLabel(/^Tên cửa hàng/)).toBeDisabled();
  release();
  await expect(
    page.getByRole("status").filter({ hasText: "Đã lưu cấu hình cửa hàng." }),
  ).toBeVisible();
});

test("Saving one edited field from an open settings form preserves concurrent changes", async ({
  page,
}) => {
  await login(page);
  const session = await (await page.request.get("/api/admin/session")).json();
  const headers = {
    Origin: process.env.WEB_ORIGIN!,
    "X-CSRF-Token": session.csrfToken,
  };
  expect(
    (
      await page.request.patch("/api/admin/settings", {
        headers,
        data: { shopName: "Tên vừa đổi đồng thời" },
      })
    ).status(),
  ).toBe(200);
  await page.getByLabel(/^Phí giao hàng/).fill("40000");
  await page.getByRole("button", { name: "Lưu cấu hình", exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Đã lưu cấu hình cửa hàng." }),
  ).toBeVisible();
  await expect(page.getByLabel(/^Tên cửa hàng/)).toHaveValue(
    "Tên vừa đổi đồng thời",
  );
  expect(
    (
      await page.request.patch("/api/admin/settings", {
        headers,
        data: { shippingFee: 45000 },
      })
    ).status(),
  ).toBe(200);
  await page.getByLabel(/^Tên cửa hàng/).fill("Tên mới trên form");
  await page.getByRole("button", { name: "Lưu cấu hình", exact: true }).click();
  await expect(page.getByLabel(/^Phí giao hàng/)).toHaveValue("45000");
  const saved = await (await page.request.get("/api/settings")).json();
  expect(saved.shopName).toBe("Tên mới trên form");
  expect(saved.shippingFee).toBe(45000);
});
