import sharp from "sharp";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { loadEnvFile } from "node:process";
import { test, expect } from "@playwright/test";
import { MongoClient, ObjectId } from "mongodb";
loadEnvFile(".env.test");
const databaseName = process.env.MONGODB_DB!;
if (!/^nutdeli_test(?:_|$)/.test(databaseName))
  throw new Error("Test DB required");
const client = new MongoClient(process.env.MONGODB_URI!);
const categoryId = "aaaaaaaaaaaaaaaaaaaaaaaa";
test.beforeAll(async () => {
  await client.connect();
  await mkdir(process.env.UPLOAD_DIR!, { recursive: true });
  const image = await sharp({
    create: { width: 20, height: 20, channels: 3, background: "green" },
  })
    .webp()
    .toBuffer();
  await writeFile(
    path.join(process.env.UPLOAD_DIR!, "a".repeat(32) + ".webp"),
    image,
  );
});
test.afterAll(async () => {
  await client.close();
});
test.beforeEach(async () => {
  const db = client.db(databaseName);
  await Promise.all(
    ["products", "categories"].map((name) =>
      db.collection(name).deleteMany({}),
    ),
  );
  await db
    .collection<{ _id: string; [key: string]: unknown }>("settings")
    .replaceOne(
      { _id: "shop" },
      { _id: "shop", shopName: "Hạt lành", shippingFee: 25000, logoUrl: null },
      { upsert: true },
    );
  await db.collection("categories").insertMany(
    Array.from({ length: 26 }, (_, i) => ({
      _id: new ObjectId(
        i === 0 ? categoryId : i.toString(16).padStart(24, "0"),
      ),
      name: i === 0 ? "Hạt đặc biệt" : "Danh mục " + String(i).padStart(2, "0"),
      createdAt: new Date(),
      updatedAt: new Date(),
    })),
  );
  await db.collection("products").insertMany(
    Array.from({ length: 32 }, (_, i) => ({
      name: "Hạt " + String(i).padStart(2, "0"),
      categoryId,
      status: "published",
      priceFrom: i * 1000,
      description: "Mô tả",
      variants: [],
      gallery: [{ id: "a".repeat(32), width: 20, height: 20 }],
      thumbnailId: "a".repeat(32),
      createdAt: new Date(100000 - i),
      updatedAt: new Date(),
    })),
  );
});
test("Customers combine server criteria, retain URL on reload, page globally and clear filters on desktop/mobile", async ({
  page,
  request,
}) => {
  const rendered = await (
    await request.get("/?q=Hạt%2030&sort=price-desc")
  ).text();
  expect(rendered).toMatch(/<h3[^>]*>Hạt 30<\/h3>/);
  expect(rendered).not.toContain("Hạt 00");
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/?page=2&limit=3");
  await page.getByLabel("Tìm sản phẩm").fill("Hạt");
  await expect(page).toHaveURL(/page=1/);
  await page.getByLabel("Giá từ (đ)").fill("20000");
  await page.getByLabel("Giá đến (đ)").fill("29000");
  await page.getByLabel("Sắp xếp").selectOption("price-desc");
  await expect(page.getByRole("heading", { level: 3 })).toHaveText([
    "Hạt 29",
    "Hạt 28",
    "Hạt 27",
  ]);
  await page.getByLabel("Tìm danh mục").fill("đặc biệt");
  await page.getByLabel("Danh mục", { exact: true }).selectOption(categoryId);
  await expect(page.getByRole("heading", { level: 3 })).toHaveText([
    "Hạt 29",
    "Hạt 28",
    "Hạt 27",
  ]);
  await page.getByRole("link", { name: "Trang 2", exact: true }).click();
  await expect(page.getByRole("heading", { level: 3 })).toHaveText([
    "Hạt 26",
    "Hạt 25",
    "Hạt 24",
  ]);
  await page.reload();
  // The streamed Suspense fragment may still contain hidden, identically labelled controls.
  const main = page.getByRole("main");
  const minimumPrice = main.getByRole("spinbutton", {
    name: "Giá từ (đ)",
    exact: true,
  });
  await expect(minimumPrice).toHaveCount(1);
  await expect(minimumPrice).toHaveValue("20000");
  await expect(main.getByLabel("Danh mục", { exact: true })).toHaveValue(
    categoryId,
  );
  await expect(page.getByRole("heading", { level: 3 })).toHaveText([
    "Hạt 26",
    "Hạt 25",
    "Hạt 24",
  ]);
  await page.getByRole("button", { name: "Xóa bộ lọc" }).click();
  await expect(page.getByLabel("Tìm sản phẩm")).toHaveValue("");
  await expect(page.getByRole("heading", { level: 3 })).toHaveCount(24);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
});

test("Superseded real API responses cannot replace a newer query; errors retry and invalid filters recover", async ({
  page,
}) => {
  await page.goto("/");
  let release!: () => void, received!: () => void, finished!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const requested = new Promise<void>((resolve) => {
    received = resolve;
  });
  const completed = new Promise<void>((resolve) => {
    finished = resolve;
  });
  await page.route("**/api/products?**", async (route) => {
    if (new URL(route.request().url()).searchParams.get("q") !== "Hạt 2")
      return route.continue();
    const response = await route.fetch();
    received();
    await gate;
    try {
      await route.fulfill({ response });
    } catch {
      /* The superseded request may already be aborted. */
    } finally {
      finished();
    }
  });
  await page.getByLabel("Tìm sản phẩm").fill("Hạt 2");
  await requested;
  await expect(page.getByLabel("Đang tải sản phẩm")).toBeVisible();
  await page.getByLabel("Tìm sản phẩm").fill("Hạt 30");
  await expect(page.getByRole("heading", { level: 3 })).toHaveText(["Hạt 30"]);
  release();
  await completed;
  await expect(page.getByRole("heading", { level: 3 })).toHaveText(["Hạt 30"]);
  await expect(page).toHaveURL(/q=H%E1%BA%A1t\+30/);
  await page.unroute("**/api/products?**");
  await page.route("**/api/products?**", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: '{"error":{"code":"UNAVAILABLE","message":"Tạm gián đoạn"}}',
    }),
  );
  await page.getByLabel("Tìm sản phẩm").fill("Hạt 31");
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Chưa thể tải sản phẩm",
  );
  await page.unroute("**/api/products?**");
  await page.getByRole("button", { name: "Thử lại danh sách" }).click();
  await expect(page.getByRole("heading", { level: 3 })).toHaveText(["Hạt 31"]);
  await page.getByLabel("Tìm sản phẩm").fill("Không tồn tại");
  await expect(
    page.getByRole("status").filter({ hasText: "Chưa có sản phẩm" }),
  ).toContainText("Chưa có sản phẩm");
  await page.goto("/?minPrice=2&maxPrice=1");
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Chưa thể tải sản phẩm",
  );
  await page.getByRole("button", { name: "Xóa bộ lọc" }).click();
  await expect(page.getByRole("heading", { level: 3 })).toHaveCount(24);
});
test("Category options request bounded pages and browser history restores criteria and page", async ({
  page,
}) => {
  await page.goto("/?categoryId=" + categoryId + "&q=Hạt&limit=3");
  await expect(page.getByLabel("Danh mục", { exact: true })).toHaveValue(
    categoryId,
  );
  await expect(page.getByLabel("Danh mục", { exact: true })).toContainText(
    "Hạt đặc biệt",
  );
  const response = page.waitForResponse((response) =>
    response.url().includes("/api/categories?limit=20&page=2"),
  );
  await page.getByRole("button", { name: "Danh mục sau" }).click();
  const categoryPage = await (await response).json();
  expect(categoryPage.items).toHaveLength(6);
  expect(categoryPage.total).toBe(26);
  await page.getByRole("link", { name: "Trang 2", exact: true }).click();
  await expect(page.getByRole("heading", { level: 3 })).toHaveText([
    "Hạt 03",
    "Hạt 04",
    "Hạt 05",
  ]);
  await page.goBack();
  await expect(page.getByRole("heading", { level: 3 })).toHaveText([
    "Hạt 00",
    "Hạt 01",
    "Hạt 02",
  ]);
  await expect(page.getByLabel("Tìm sản phẩm")).toHaveValue("Hạt");
  await page.goForward();
  await expect(page.getByRole("heading", { level: 3 })).toHaveText([
    "Hạt 03",
    "Hạt 04",
    "Hạt 05",
  ]);
  await page.reload();
  await expect(page.getByRole("heading", { level: 3 })).toHaveText([
    "Hạt 03",
    "Hạt 04",
    "Hạt 05",
  ]);
});

test("A timed out catalog request shows retry feedback and recovers without late data replacing the retry", async ({
  page,
}) => {
  await page.goto("/");
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/products?**", async (route) => {
    const response = await route.fetch();
    await held;
    try {
      await route.fulfill({ response });
    } catch {
      /* Timeout already aborted the request. */
    }
  });
  try {
    await page.getByLabel("Tìm sản phẩm").fill("Hạt 30");
    await expect(page.getByLabel("Đang tải sản phẩm")).toBeVisible();
    await expect(page.getByRole("main").getByRole("alert")).toContainText(
      "Chưa thể tải sản phẩm",
      { timeout: 15000 },
    );
    await page.unroute("**/api/products?**");
    await page.getByRole("button", { name: "Thử lại danh sách" }).click();
    await expect(page.getByRole("heading", { level: 3 })).toHaveText([
      "Hạt 30",
    ]);
    release();
    await expect(page.getByRole("heading", { level: 3 })).toHaveText([
      "Hạt 30",
    ]);
    await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
  } finally {
    release();
  }
});
