import sharp from "sharp";
import { test, expect, type APIRequestContext } from "@playwright/test";
import { MongoClient } from "mongodb";
import { hash, argon2id } from "argon2";
import { loadEnvFile } from "node:process";
loadEnvFile(".env.test");
const databaseName = process.env.MONGODB_DB!;
if (!/^nutdeli_test(?:_|$)/.test(databaseName))
  throw new Error("Storefront fixtures require test DB");
const client = new MongoClient(process.env.MONGODB_URI!);
let id: string, imageIds: string[];
test.setTimeout(60000);
test.beforeAll(async () => {
  await client.connect();
});
test.afterAll(async () => {
  await client.close();
});
const png = await sharp({
  create: { width: 40, height: 30, channels: 3, background: "green" },
})
  .png()
  .toBuffer();
async function setup(request: APIRequestContext, publish = true) {
  const login = await request.post("/api/admin/login", {
    headers: { Origin: process.env.WEB_ORIGIN!, "X-CSRF-Token": "login" },
    data: { username: "store-browser", password: "store-browser-password" },
  });
  expect(login.status()).toBe(200);
  const { csrfToken } = await login.json();
  const headers = {
    Origin: process.env.WEB_ORIGIN!,
    "X-CSRF-Token": csrfToken,
  };
  const category = await (
    await request.post("/api/admin/categories", {
      headers,
      data: { name: "Hạt" },
    })
  ).json();
  let p = await (
    await request.post("/api/admin/products", {
      headers,
      data: {
        name: "Hạnh nhân rang",
        description:
          "Thành phần: hạt nguyên chất\nBảo quản nơi khô ráo\n<script>chỉ là văn bản</script>",
        categoryId: category.id,
      },
    })
  ).json();
  for (const data of [
    {
      label: "Túi nhỏ hết hàng",
      price: 10000,
      active: true,
      mode: "in-stock",
      stock: 0,
    },
    {
      label: "Túi đặt trước",
      price: 40000,
      active: true,
      mode: "pre-order",
      preparationEstimate: "Chuẩn bị 2–3 ngày",
    },
    {
      label: "Quy cách riêng tư",
      price: 1,
      active: false,
      mode: "in-stock",
      stock: 10,
    },
  ]) {
    p = await (
      await request.post("/api/admin/products/" + p.id + "/variants", {
        headers,
        data: { revision: p.revision, ...data },
      })
    ).json();
  }
  for (let i = 0; i < 3; i++)
    p = await (
      await request.post("/api/admin/products/" + p.id + "/gallery", {
        headers,
        multipart: {
          revision: String(p.revision),
          images: { name: "hat.png", mimeType: "image/png", buffer: png },
        },
      })
    ).json();
  imageIds = p.gallery.map((image: { id: string }) => image.id);
  p = await (
    await request.patch("/api/admin/products/" + p.id + "/gallery", {
      headers,
      data: { revision: p.revision, imageIds, thumbnailId: imageIds[1] },
    })
  ).json();
  id = p.id;
  if (publish)
    expect(
      (
        await request.post("/api/admin/products/" + id + "/publish", {
          headers,
          data: { revision: p.revision },
        })
      ).status(),
    ).toBe(200);
  return headers;
}
test.beforeEach(async () => {
  const db = client.db(databaseName);
  await Promise.all(
    ["products", "categories", "adminSessions", "adminLoginAttempts"].map(
      (name) => db.collection(name).deleteMany({}),
    ),
  );
  await db
    .collection<{ _id: string; [key: string]: unknown }>("admins")
    .replaceOne(
      { _id: "owner" },
      {
        _id: "owner",
        username: "store-browser",
        passwordHash: await hash("store-browser-password", { type: argon2id }),
        authVersion: 1,
      },
      { upsert: true },
    );
  await db
    .collection<{ _id: string; [key: string]: unknown }>("settings")
    .replaceOne(
      { _id: "shop" },
      { _id: "shop", shopName: "Hạt lành", shippingFee: 25000, logoUrl: null },
      { upsert: true },
    );
});
test("Admin publishes from the Product editor and customers browse a safe SSR gallery with explicit selection", async ({
  page,
  request,
  isMobile,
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
  const headers = await setup(request, false);
  await page.goto("/admin/login");
  await page.getByLabel("Tên đăng nhập").fill("store-browser");
  await page.getByLabel(/^Mật khẩu/).fill("store-browser-password");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto("/admin/products");
  await page
    .getByRole("button", { name: "Sửa Hạnh nhân rang", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Công khai sản phẩm", exact: true })
    .click();
  await expect(
    page.getByRole("status").filter({ hasText: "Đã công khai sản phẩm." }),
  ).toBeVisible();
  const initial = await request.get("/products/" + id);
  expect(await initial.text()).toContain("Bảo quản nơi khô ráo");
  const configuredName = "Hạt lành đã cấu hình";
  expect(
    (
      await request.patch("/api/admin/settings", {
        headers,
        data: { shopName: configuredName, shippingFee: 15000 },
      })
    ).status(),
  ).toBe(200);
  expect(
    (
      await request.post("/api/admin/settings/logo", {
        headers,
        multipart: {
          logo: { name: "logo.png", mimeType: "image/png", buffer: png },
        },
      })
    ).status(),
  ).toBe(200);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    configuredName,
  );
  await expect(page).toHaveTitle(configuredName + " · Hạt lành mỗi ngày");
  const logo = page.getByRole("img", {
    name: "Logo " + configuredName,
    exact: true,
  });
  await expect(logo).toBeVisible();
  expect(
    await logo.evaluate(
      (image: HTMLImageElement) => image.complete && image.naturalWidth > 0,
    ),
  ).toBe(true);
  await page.getByRole("link", { name: /Hạnh nhân rang/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Hạnh nhân rang",
  );
  await expect(page.getByText("Từ 10.000 ₫", { exact: true })).toBeVisible();
  await expect(
    page.getByLabel("Túi nhỏ hết hàng", { exact: false }),
  ).toBeDisabled();
  await expect(page.getByText("Quy cách riêng tư")).toHaveCount(0);
  await expect(
    page.getByText("<script>chỉ là văn bản</script>", { exact: false }),
  ).toBeVisible();
  expect(
    await page.locator("script").filter({ hasText: "chỉ là văn bản" }).count(),
  ).toBe(0);
  const preorder = page.getByRole("radio", { name: /Túi đặt trước/ });
  await expect(preorder).not.toBeChecked();
  await preorder.check();
  await expect(preorder).toBeChecked();
  await expect(
    page.getByRole("status").filter({ hasText: "Đã chọn: Túi đặt trước" }),
  ).toContainText("Chuẩn bị 2–3 ngày");
  await page.getByRole("button", { name: "Xem ảnh 3", exact: true }).click();
  await expect(
    page.getByRole("img", { name: "Hạnh nhân rang — ảnh 3", exact: true }),
  ).toBeInViewport();
  if (isMobile) {
    const carousel = page.locator('[class*="viewport"]').first();
    await carousel.scrollIntoViewIfNeeded();
    const box = await carousel.boundingBox();
    expect(box).not.toBeNull();
    const session = await page.context().newCDPSession(page);
    const y = Math.max(40, box!.y + 100),
      start = box!.x + box!.width * 0.15,
      end = box!.x + box!.width * 0.85;
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: start, y }],
    });
    for (let step = 1; step <= 10; step++)
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: start + ((end - start) * step) / 10, y }],
      });
    await session.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await session.detach();
    await expect(
      page.getByRole("img", { name: "Hạnh nhân rang — ảnh 2", exact: true }),
    ).toBeInViewport();
  }
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
});
test("Storefront handles empty, beyond-end and invalid pages and direct private Product links", async ({
  page,
  request,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("status").filter({ hasText: "Chưa có sản phẩm" }),
  ).toContainText("Chưa có sản phẩm");
  await setup(request);
  const template = await client
    .db(databaseName)
    .collection("products")
    .findOne({});
  expect(template).not.toBeNull();
  await client
    .db(databaseName)
    .collection("products")
    .insertMany(
      Array.from({ length: 26 }, (_, index) => {
        const { _id, ...fields } = template!;
        void _id;
        return { ...fields, name: "Hạt khác " + index, createdAt: new Date(0) };
      }),
    );
  await page.goto("/?page=5&limit=20");
  await expect(
    page.getByRole("status").filter({ hasText: "Chưa có sản phẩm" }),
  ).toContainText("Chưa có sản phẩm");
  await expect(
    page.getByRole("navigation", { name: "Phân trang sản phẩm" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Trang 1", exact: true }).click();
  await expect(
    page.getByRole("link", { name: /Hạnh nhân rang/ }),
  ).toBeVisible();
  const thumbnail = page.getByRole("img", {
    name: "Hạnh nhân rang",
    exact: true,
  });
  await expect(thumbnail).toHaveAttribute("src", new RegExp(imageIds[1]!));
  await expect(page.getByRole("heading", { level: 3 })).toHaveCount(20);
  await page.getByRole("link", { name: "Trang 2", exact: true }).click();
  await expect(page.getByRole("heading", { level: 3 })).toHaveCount(7);
  await expect(page).toHaveURL(/page=2/);
  await page.goto("/?limit=0");
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Chưa thể tải sản phẩm",
  );
  await client
    .db(databaseName)
    .collection("products")
    .updateMany({}, { $set: { status: "hidden" } });
  await page.goto("/products/" + id);
  await expect(
    page.getByRole("heading", { name: "Không tìm thấy sản phẩm" }),
  ).toBeVisible();
});
test("A selected option becoming unavailable is cleared without choosing a replacement", async ({
  page,
  request,
}) => {
  const headers = await setup(request);
  await page.goto("/products/" + id);
  await page.getByRole("radio", { name: /Túi đặt trước/ }).check();
  const p = await (await request.get("/api/admin/products/" + id)).json();
  const v = p.variants.find((v: { mode: string }) => v.mode === "pre-order");
  expect(
    (
      await request.patch("/api/admin/products/" + id + "/variants/" + v.id, {
        headers,
        data: {
          revision: p.revision,
          label: v.label,
          price: v.price,
          active: false,
          mode: "pre-order",
          preparationEstimate: v.preparationEstimate,
        },
      })
    ).status(),
  ).toBe(200);
  await page.getByRole("button", { name: "Cập nhật tình trạng" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Vui lòng chọn lại" }),
  ).toBeVisible();
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
});

test("Refreshing Product availability shows pending feedback and a recoverable safe error", async ({
  page,
  request,
}) => {
  await setup(request);
  await page.goto("/products/" + id);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/products/" + id, async (route) => {
    await gate;
    await route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({
        error: { code: "UNAVAILABLE", message: "Tạm gián đoạn" },
      }),
    });
  });
  const button = page.getByRole("button", { name: "Cập nhật tình trạng" });
  await button.click();
  await expect(button).toBeDisabled();
  release();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Chưa thể xác nhận sản phẩm",
  );
  await expect(button).toBeEnabled();
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  await page.unroute("**/api/products/" + id);
  await button.click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
});
