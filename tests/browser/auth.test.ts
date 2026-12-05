import { test, expect } from "@playwright/test";
import { MongoClient } from "mongodb";
import { hash, argon2id } from "argon2";
import { loadEnvFile } from "node:process";
loadEnvFile(".env.test");
const databaseName = process.env.MONGODB_DB!;
if (!/^nutdeli_test(?:_|$)/.test(databaseName))
  throw new Error("Admin browser fixtures require isolated test DB");
const client = new MongoClient(process.env.MONGODB_URI!);
test.beforeAll(async () => {
  await client.connect();
});
test.afterAll(async () => {
  await client.close();
});
test.beforeEach(async () => {
  const database = client.db(databaseName);
  await database.collection("adminSessions").deleteMany({});
  await database.collection("adminLoginAttempts").deleteMany({});
  await database
    .collection<{ _id: string; [key: string]: unknown }>("admins")
    .replaceOne(
      { _id: "owner" },
      {
        username: "browser-owner",
        passwordHash: await hash("private-browser-test-password", {
          type: argon2id,
        }),
        authVersion: 1,
      },
      { upsert: true },
    );
});
test("Admin signs in and out through the real API with pending and invalid-credentials feedback", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login$/);
  await expect(
    page.getByRole("heading", { name: "Đăng nhập quản trị" }),
  ).toBeVisible();
  await page.getByLabel("Tên đăng nhập").fill("browser-owner");
  await page.getByLabel(/^Mật khẩu/).fill("wrong-password");
  // Hold the network request briefly, then continue it to the real API.
  // This makes the pending state observable without replacing an API response.
  let releaseLogin = () => {};
  const continueLogin = new Promise<void>((resolve) => {
    releaseLogin = resolve;
  });
  await page.route(
    "**/api/admin/login",
    async (route) => {
      await continueLogin;
      await route.continue();
    },
    { times: 1 },
  );
  const signIn = page.getByRole("button", { name: "Đăng nhập", exact: true });
  await signIn.click();
  try {
    await expect(signIn).toBeDisabled();
    await expect(page.getByLabel("Tên đăng nhập")).toBeDisabled();
  } finally {
    releaseLogin();
  }
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Thông tin đăng nhập không đúng",
  );
  await page.getByLabel(/^Mật khẩu/).fill("private-browser-test-password");
  const loginRequest = page.waitForRequest(
    (request) =>
      request.url().endsWith("/api/admin/login") && request.method() === "POST",
  );
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await loginRequest;
  await expect(page).toHaveURL(/\/admin$/);
  await expect(
    page.getByRole("heading", { name: "Khu vực quản trị" }),
  ).toBeVisible();
  const serverRendered = await page.request.get("/admin");
  expect(await serverRendered.text()).toContain("browser-owner");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.reload();
  await expect(page.getByText("browser-owner", { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => document.cookie)).not.toContain(
    "nutdeli_admin_",
  );
  await page.getByRole("button", { name: "Đăng xuất" }).click();
  await expect(page).toHaveURL(/\/admin\/login$/);
  expect((await page.request.get("/api/admin/session")).status()).toBe(401);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login$/);
});

test("an expired Admin session redirects with Vietnamese feedback", async ({
  page,
}) => {
  await page.goto("/admin/login");
  await page.getByLabel("Tên đăng nhập").fill("browser-owner");
  await page.getByLabel(/^Mật khẩu/).fill("private-browser-test-password");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
  // Fixture expiration; behavior remains observed through browser and real API.
  await client
    .db(databaseName)
    .collection("adminSessions")
    .updateMany(
      {},
      { $set: { lastSeenAt: new Date(Date.now() - 31 * 60 * 1000) } },
    );
  await page.reload();
  await expect(page).toHaveURL(/\/admin\/login\?expired=1$/);
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Phiên làm việc đã hết hạn",
  );
});
