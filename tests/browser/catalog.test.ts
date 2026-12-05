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
test("Admin maintains Categories and plain-text draft Products with persistence and hide", async ({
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
  await login(page);
  await page.getByRole("link", { name: "Danh mục", exact: true }).click();
  await expect(page.getByText("Chưa có danh mục phù hợp.")).toBeVisible();
  await page.getByRole("button", { name: "Thêm danh mục" }).click();
  await page.getByRole("button", { name: "Lưu danh mục", exact: true }).click();
  await expect(
    page.getByText("Nhập tên danh mục (tối đa 100 ký tự)."),
  ).toBeVisible();
  await page.getByLabel(/^Tên danh mục/).fill("Hạt dinh dưỡng");
  await page.getByRole("button", { name: "Lưu danh mục", exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Đã lưu danh mục" }),
  ).toBeVisible();
  await page.reload();
  await page
    .getByRole("button", { name: "Sửa Hạt dinh dưỡng", exact: true })
    .click();
  await page.getByLabel(/^Tên danh mục/).fill("Hạt và granola");
  await page.getByRole("button", { name: "Lưu danh mục", exact: true }).click();
  await page.getByRole("link", { name: "Sản phẩm", exact: true }).click();
  await expect(page.getByText("Chưa có sản phẩm phù hợp.")).toBeVisible();
  await page.getByRole("button", { name: "Thêm sản phẩm nháp" }).click();
  await page.getByRole("button", { name: "Lưu sản phẩm", exact: true }).click();
  await expect(
    page.getByText("Nhập tên sản phẩm (tối đa 160 ký tự)."),
  ).toBeVisible();
  await expect(
    page.getByText("Vui lòng chọn danh mục.", { exact: true }),
  ).toBeVisible();
  const name = "<script>window.catalogUnsafe=true</script>";
  const description =
    'Thành phần: hạnh nhân\nKhối lượng: 250g\n<img src=x onerror="window.catalogUnsafe=true">';
  await page.getByLabel(/^Tên sản phẩm/).fill(name);
  await page.getByLabel("Mô tả sản phẩm", { exact: true }).fill(description);
  await page
    .getByRole("radio", { name: "Hạt và granola", exact: true })
    .check();
  await page.getByRole("button", { name: "Lưu sản phẩm", exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Đã lưu sản phẩm" }),
  ).toBeVisible();
  await expect(page.getByRole("cell", { name, exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Sửa " + name, exact: true }).click();
  await expect(page.getByLabel("Mô tả sản phẩm", { exact: true })).toHaveValue(
    description,
  );
  await expect(
    page.getByRole("radio", { name: "Hạt và granola", exact: true }),
  ).toBeChecked();
  await page.getByLabel(/^Tên sản phẩm/).fill("Hạnh nhân rang");
  await page.getByRole("button", { name: "Lưu sản phẩm", exact: true }).click();
  await page
    .getByRole("button", { name: "Ẩn Hạnh nhân rang", exact: true })
    .click();
  await expect(
    page.getByRole("cell", { name: "Đã ẩn", exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("cell", { name: "Hạnh nhân rang", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("cell", { name: "Đã ẩn", exact: true }),
  ).toBeVisible();
  expect(await page.evaluate(() => "catalogUnsafe" in window)).toBe(false);
  expect(errors).toEqual([]);
  const publicList = await page.request.get("/api/products");
  expect(publicList.status()).toBe(200);
  expect((await publicList.json()).items).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

async function fixtureProducts(count: number) {
  const categoryId = new ObjectId();
  const at = new Date("2026-01-01T00:00:00Z");
  await client.db(databaseName).collection("categories").insertOne({
    _id: categoryId,
    name: "Danh mục kiểm thử",
    createdAt: at,
    updatedAt: at,
  });
  const products = Array.from({ length: count }, (_, index) => ({
    _id: new ObjectId(),
    name: "Hạt " + String(index).padStart(3, "0"),
    description: "Mô tả " + index,
    categoryId: categoryId.toHexString(),
    status: "draft",
    createdAt: at,
    updatedAt: at,
  }));
  await client.db(databaseName).collection("products").insertMany(products);
  return products;
}
test("large server pages virtualize rows and preserve ID actions and keyboard focus", async ({
  page,
}) => {
  const fixture = await fixtureProducts(135);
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
  await login(page);
  await page.goto("/admin/products?limit=100&sort=name-asc");
  const scroller = page.getByRole("region", {
    name: "Bảng sản phẩm có thể cuộn",
    exact: true,
  });
  await expect(scroller).toBeVisible();
  expect(
    await page.getByRole("button", { name: /^Sửa Hạt/ }).count(),
  ).toBeLessThan(40);
  await scroller.focus();
  await scroller.press("End");
  await expect(
    page.getByRole("button", { name: "Sửa Hạt 099", exact: true }),
  ).toBeVisible();
  const edit = page.getByRole("button", { name: "Sửa Hạt 099", exact: true });
  await edit.focus();
  await edit.press("Enter");
  await expect(page.getByLabel(/^Tên sản phẩm/)).toHaveValue("Hạt 099");
  await expect(page.getByLabel("Mô tả sản phẩm", { exact: true })).toHaveValue(
    "Mô tả 99",
  );
  await page.getByRole("button", { name: "Đóng", exact: true }).click();
  await expect(edit).toBeFocused();
  await edit.press("Enter");
  await page
    .getByLabel("Mô tả sản phẩm", { exact: true })
    .fill("Đã sửa đúng ID 99");
  await page.getByRole("button", { name: "Lưu sản phẩm", exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Đã lưu sản phẩm" }),
  ).toBeVisible();
  await expect(edit).toBeFocused();
  const target = await (
    await page.request.get(
      "/api/admin/products/" + fixture[99]!._id.toHexString(),
    )
  ).json();
  expect(target.description).toBe("Đã sửa đúng ID 99");
  const neighbor = await (
    await page.request.get(
      "/api/admin/products/" + fixture[98]!._id.toHexString(),
    )
  ).json();
  expect(neighbor.description).toBe("Mô tả 98");
  await scroller.focus();
  await scroller.press("End");
  await page.getByRole("button", { name: "Ẩn Hạt 099", exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Đã ẩn sản phẩm" }),
  ).toBeVisible();
  await expect(edit).toBeFocused();
  expect(
    (
      await (
        await page.request.get(
          "/api/admin/products/" + fixture[99]!._id.toHexString(),
        )
      ).json()
    ).status,
  ).toBe("hidden");
  await page.getByRole("button", { name: "Trang sau", exact: true }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(
    page.getByRole("cell", { name: "Hạt 100", exact: true }),
  ).toBeVisible();
  await page.getByLabel("Tìm tên sản phẩm").fill("Hạt 13");
  await page.getByRole("button", { name: "Áp dụng", exact: true }).click();
  await expect(page).toHaveURL(/page=1/);
  await expect(page.getByText("5 kết quả", { exact: false })).toBeVisible();
  await expect(
    page.getByRole("region", {
      name: "Bảng sản phẩm có thể cuộn",
      exact: true,
    }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Trang sau", exact: true }),
  ).toBeDisabled();
  expect(errors).toEqual([]);
});
test("short, zero, beyond-end and delayed old results keep the latest URL and render normally", async ({
  page,
}) => {
  await fixtureProducts(10);
  await login(page);
  await page.goto("/admin/products?limit=20");
  await expect(page.getByRole("button", { name: /^Sửa Hạt/ })).toHaveCount(10);
  await expect(page.getByText("10 kết quả", { exact: false })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Trang sau", exact: true }),
  ).toBeDisabled();
  await page.goto("/admin/products?limit=20&page=3");
  await expect(page.getByText("Chưa có sản phẩm phù hợp.")).toBeVisible();
  await page.getByRole("button", { name: "Trang trước", exact: true }).click();
  await expect(page).toHaveURL(/page=2/);
  let release = () => {};
  let seen = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const received = new Promise<void>((resolve) => {
    seen = resolve;
  });
  await page.route("**/api/admin/products?**", async (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.get("q") === "Hạt 0") {
      const response = await route.fetch();
      seen();
      await held;
      try {
        await route.fulfill({ response });
      } catch {
        /* Query was cancelled after criteria changed. */
      }
    } else await route.continue();
  });
  await page.getByLabel("Tìm tên sản phẩm").fill("Hạt 0");
  await page.getByRole("button", { name: "Áp dụng", exact: true }).click();
  await received;
  await expect(
    page.getByRole("status").filter({ hasText: "Đang tải sản phẩm" }),
  ).toBeVisible();
  await page.getByLabel("Tìm tên sản phẩm").fill("Không khớp");
  await page.getByRole("button", { name: "Áp dụng", exact: true }).click();
  await expect(page.getByText("0 kết quả", { exact: false })).toBeVisible();
  release();
  await expect(page.getByText("Chưa có sản phẩm phù hợp.")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Sửa Hạt/ })).toHaveCount(0);
  await page.reload();
  await expect(page.getByText("0 kết quả", { exact: false })).toBeVisible();
});
test("Category options remain paged while selecting an entry beyond the first hundred", async ({
  page,
}) => {
  const at = new Date();
  await client
    .db(databaseName)
    .collection("categories")
    .insertMany(
      Array.from({ length: 110 }, (_, index) => ({
        name: "Nhóm " + String(index).padStart(3, "0"),
        createdAt: at,
        updatedAt: at,
      })),
    );
  await login(page);
  await page.goto("/admin/products");
  await page.getByRole("button", { name: "Thêm sản phẩm nháp" }).click();
  await page.getByLabel(/^Tên sản phẩm/).fill("Sản phẩm nhóm cuối");
  await expect(page.getByRole("radio")).toHaveCount(20);
  await page.getByLabel("Tìm danh mục").fill("Nhóm 10");
  await expect(page.getByRole("radio")).toHaveCount(10);
  await page.getByRole("radio", { name: "Nhóm 104", exact: true }).check();
  await page.getByRole("button", { name: "Lưu sản phẩm", exact: true }).click();
  await expect(
    page.getByRole("cell", { name: "Sản phẩm nhóm cuối", exact: true }),
  ).toBeVisible();
  await page.reload();
  await page
    .getByRole("button", { name: "Sửa Sản phẩm nhóm cuối", exact: true })
    .click();
  await expect(
    page.getByRole("radio", { name: "Nhóm 104", exact: true }),
  ).toBeChecked();
});

test("a failed list request shows safe feedback and retries against the real API", async ({
  page,
}) => {
  await fixtureProducts(10);
  await login(page);
  await page.route(
    "**/api/admin/products?**",
    (route) => route.abort("failed"),
    { times: 1 },
  );
  await page.goto("/admin/products");
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Chưa thể tải dữ liệu. Vui lòng thử lại.",
  );
  await page.getByRole("button", { name: "Thử lại", exact: true }).click();
  await expect(page.getByRole("button", { name: /^Sửa Hạt/ })).toHaveCount(10);
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
});
