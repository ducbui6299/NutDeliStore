import sharp from "sharp";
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
        username: "gallery-browser",
        passwordHash: await hash("gallery-browser-password", {
          type: argon2id,
        }),
        authVersion: 1,
      },
      { upsert: true },
    );
});
async function login(page: BrowserPage) {
  await page.goto("/admin/login");
  await page.getByLabel("Tên đăng nhập").fill("gallery-browser");
  await page.getByLabel(/^Mật khẩu/).fill("gallery-browser-password");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

const png = await sharp({
  create: { width: 32, height: 24, channels: 3, background: "green" },
})
  .png()
  .toBuffer();
async function openGallery(page: BrowserPage) {
  const at = new Date();
  const categoryId = new ObjectId();
  const id = new ObjectId();
  await client
    .db(databaseName)
    .collection("categories")
    .insertOne({ _id: categoryId, name: "Hạt", createdAt: at, updatedAt: at });
  await client
    .db(databaseName)
    .collection("products")
    .insertOne({
      _id: id,
      name: "Hạnh nhân",
      description: "Thành phần hạnh nhân",
      categoryId: categoryId.toHexString(),
      status: "draft",
      revision: 0,
      gallery: [],
      thumbnailId: null,
      createdAt: at,
      updatedAt: at,
    });
  await login(page);
  await page.goto("/admin/products");
  await page
    .getByRole("button", { name: "Sửa Hạnh nhân", exact: true })
    .click();
  return id.toHexString();
}
test("Admin previews uploads, chooses one thumbnail, reorders and removes images with persistence", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      /hydration|did not match|server rendered|cannot be a descendant/i.test(
        message.text(),
      )
    )
      errors.push(message.text());
  });
  const id = await openGallery(page);
  await expect(
    page.getByText("Chưa có ảnh. Sản phẩm nháp có thể để trống thư viện."),
  ).toBeVisible();
  const input = page.locator("input[type=file]");
  await input.setInputFiles([
    { name: "anh-1.png", mimeType: "image/png", buffer: png },
    { name: "anh-2.png", mimeType: "image/png", buffer: png },
    { name: "anh-3.png", mimeType: "image/png", buffer: png },
  ]);
  await expect(page.getByRole("img", { name: /Xem trước/ })).toHaveCount(3);
  await page.getByRole("button", { name: "Tải ảnh lên", exact: true }).click();
  await expect(page.getByRole("radio", { name: /Ảnh đại diện/ })).toHaveCount(
    3,
  );
  await expect(
    page.getByRole("radio", { name: "Ảnh đại diện 1", exact: true }),
  ).toBeChecked();
  await page
    .getByRole("radio", { name: "Ảnh đại diện 2", exact: true })
    .click();
  await expect(
    page.getByRole("radio", { name: "Ảnh đại diện 2", exact: true }),
  ).toBeChecked();
  await expect(
    page.getByRole("status").filter({ hasText: "Đã lưu thư viện ảnh." }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Chuyển ảnh 3 lên", exact: true })
    .click();
  await expect(
    page.getByRole("radio", { name: "Ảnh đại diện 3", exact: true }),
  ).toBeChecked();
  await page.getByRole("button", { name: "Xóa ảnh 3", exact: true }).click();
  await expect(page.getByRole("radio", { name: /Ảnh đại diện/ })).toHaveCount(
    2,
  );
  await expect(
    page.getByRole("radio", { name: "Ảnh đại diện 1", exact: true }),
  ).toBeChecked();
  await page.reload();
  await page
    .getByRole("button", { name: "Sửa Hạnh nhân", exact: true })
    .click();
  await expect(page.getByRole("radio", { name: /Ảnh đại diện/ })).toHaveCount(
    2,
  );
  await expect(
    page.getByRole("radio", { name: "Ảnh đại diện 1", exact: true }),
  ).toBeChecked();
  const images = page.getByRole("img", { name: /Ảnh sản phẩm/ });
  await expect(images).toHaveCount(2);
  expect(
    await images
      .first()
      .evaluate(
        (img: HTMLImageElement) => img.complete && img.naturalWidth > 0,
      ),
  ).toBe(true);
  expect(
    (await (await page.request.get("/api/admin/products/" + id)).json())
      .description,
  ).toBe("Thành phần hạnh nhân");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
});

test("Upload processing, validation errors and stale revisions recover by reloading and retrying", async ({
  page,
}) => {
  const id = await openGallery(page);
  const input = page.locator("input[type=file]");
  await input.setInputFiles({
    name: "spoof.png",
    mimeType: "image/png",
    buffer: Buffer.from("not a real image"),
  });
  await page.getByRole("button", { name: "Tải ảnh lên", exact: true }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "Chỉ nhận ảnh JPEG, PNG hoặc WebP hợp lệ",
  );
  await expect(page.getByRole("radio", { name: /Ảnh đại diện/ })).toHaveCount(
    0,
  );
  await input.setInputFiles(
    Array.from({ length: 6 }, (_, i) => ({
      name: "anh-" + i + ".png",
      mimeType: "image/png",
      buffer: png,
    })),
  );
  await page.getByRole("button", { name: "Tải ảnh lên", exact: true }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "Mỗi sản phẩm có tối đa năm ảnh.",
  );
  await input.setInputFiles({
    name: "valid.png",
    mimeType: "image/png",
    buffer: png,
  });
  const session = await (await page.request.get("/api/admin/session")).json();
  const updated = await page.request.patch("/api/admin/products/" + id, {
    headers: {
      Origin: process.env.WEB_ORIGIN!,
      "X-CSRF-Token": session.csrfToken,
    },
    data: { description: "Mô tả cập nhật đồng thời" },
  });
  expect(updated.status()).toBe(200);
  await page.getByRole("button", { name: "Tải ảnh lên", exact: true }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "Sản phẩm vừa thay đổi.",
  );
  await page
    .getByRole("button", { name: "Tải lại sản phẩm", exact: true })
    .click();
  await expect(page.getByRole("dialog").getByRole("alert")).toHaveCount(0);
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    "**/api/admin/products/" + id + "/gallery",
    async (route) => {
      if (route.request().method() === "POST") {
        const response = await route.fetch();
        await held;
        await route.fulfill({ response });
      } else await route.continue();
    },
  );
  await page.getByRole("button", { name: "Tải ảnh lên", exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Đang xử lý thư viện ảnh" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Tải ảnh lên", exact: true }),
  ).toBeDisabled();
  release();
  await expect(
    page.getByRole("radio", { name: "Ảnh đại diện 1", exact: true }),
  ).toBeChecked();
  await expect(page.getByRole("img", { name: /Xem trước/ })).toHaveCount(0);
  const reloaded = await (
    await page.request.get("/api/admin/products/" + id)
  ).json();
  expect(reloaded.description).toBe("Mô tả cập nhật đồng thời");
  expect(reloaded.gallery).toHaveLength(1);
});
