import { test, expect } from "@playwright/test";
import { MongoClient } from "mongodb";
import { loadEnvFile } from "node:process";
loadEnvFile(".env.test");
const client = new MongoClient(process.env.MONGODB_URI!);
const databaseName = process.env.MONGODB_DB!;
if (!/^nutdeli_test(?:_|$)/.test(databaseName))
  throw new Error("Browser fixtures require test database");
test.beforeAll(async () => {
  await client.connect();
});
test.afterAll(async () => {
  await client.close();
});
test.beforeEach(async () => {
  await client
    .db(databaseName)
    .collection<{ _id: string; [key: string]: unknown }>("settings")
    .replaceOne(
      { _id: "shop" },
      {
        _id: "shop",
        shopName: "Hạt lành từ MongoDB",
        logoUrl: null,
        shippingFee: 25000,
      },
      { upsert: true },
    );
});
test("homepage renders database branding on the server and hydrates with the shared theme", async ({
  page,
  request,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  const initial = await request.get("/");
  expect(await initial.text()).toContain("Hạt lành từ MongoDB");
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Hạt lành từ MongoDB",
  );
  await expect(page.getByRole("main")).toBeVisible();
  expect(
    await page
      .locator("body")
      .evaluate((element) => getComputedStyle(element).backgroundColor),
  ).toBe("rgb(250, 247, 239)");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await client
    .db(databaseName)
    .collection<{ _id: string; [key: string]: unknown }>("settings")
    .updateOne({ _id: "shop" }, { $set: { shopName: "Tên shop vừa đổi" } });
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Tên shop vừa đổi",
  );
  expect(errors).toEqual([]);
});
test("missing settings give safe Vietnamese feedback and allow a retry", async ({
  page,
}) => {
  await client
    .db(databaseName)
    .collection<{ _id: string; [key: string]: unknown }>("settings")
    .deleteOne({ _id: "shop" });
  await page.goto("/");
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Chưa thể tải thông tin cửa hàng",
  );
  await expect(page.getByRole("link", { name: "Thử lại" })).toBeVisible();
  await expect(page.locator("body")).not.toContainText("MongoServerError");
});
