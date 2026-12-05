import { test, expect } from "@playwright/test";
import { MongoClient } from "mongodb";
import { loadEnvFile } from "node:process";
import { provisionAdmin } from "../../apps/api/src/auth/provision.js";
loadEnvFile(".env.test");
if (!/^nutdeli_test(?:_|$)/.test(process.env.MONGODB_DB!))
  throw new Error("Password browser fixtures require isolated test DB");
const client = new MongoClient(process.env.MONGODB_URI!);
const password = "browser-password-old-private";
const replacement = "browser-password-new-private";
test.beforeAll(async () => {
  await client.connect();
});
test.afterAll(async () => {
  await client.close();
});
test.beforeEach(async () => {
  const database = client.db(process.env.MONGODB_DB);
  for (const name of ["admins", "adminSessions", "adminLoginAttempts"])
    await database.collection(name).deleteMany({});
  await provisionAdmin(database, { username: "password-owner", password });
});

test("Admin corrects a wrong current password, changes it and signs in again while previous sessions fail", async ({
  page,
  browser,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/admin/login");
  await page.getByLabel("Tên đăng nhập").fill("password-owner");
  await page.getByLabel(/^Mật khẩu/).fill(password);
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
  // The browser's real session still cannot mutate without its CSRF header.
  expect(
    (
      await page.request.post("/api/admin/password", {
        headers: { Origin: process.env.WEB_ORIGIN! },
        data: { currentPassword: password, newPassword: replacement },
      })
    ).status(),
  ).toBe(403);
  const previousCookies = await page.context().cookies();
  await page.getByRole("link", { name: "Đổi mật khẩu", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Đổi mật khẩu" }),
  ).toBeVisible();
  await page.getByLabel(/^Mật khẩu hiện tại/).fill("wrong-current-password");
  await page.getByLabel(/^Mật khẩu mới/).fill(replacement);
  await page.getByLabel(/^Nhập lại mật khẩu mới/).fill(replacement);
  await page.getByRole("button", { name: "Đổi mật khẩu", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Mật khẩu hiện tại không đúng",
  );
  await page.getByLabel(/^Mật khẩu hiện tại/).fill(password);
  await page.getByLabel(/^Mật khẩu mới/).fill(replacement);
  await page.getByLabel(/^Nhập lại mật khẩu mới/).fill(replacement);
  await page.getByRole("button", { name: "Đổi mật khẩu", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/login\?passwordChanged=1$/);
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Đã đổi mật khẩu",
  );
  const oldContext = await browser.newContext();
  try {
    await oldContext.addCookies(previousCookies);
    expect(
      (
        await oldContext.request.get(
          process.env.WEB_ORIGIN! + "/api/admin/session",
        )
      ).status(),
    ).toBe(401);
  } finally {
    await oldContext.close();
  }
  await page.getByLabel("Tên đăng nhập").fill("password-owner");
  await page.getByLabel(/^Mật khẩu/).fill(password);
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Thông tin đăng nhập không đúng",
  );
  await page.getByLabel(/^Mật khẩu/).fill(replacement);
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
});
test("local recovery ends an active browser session and permits login only with the recovered password", async ({
  page,
}) => {
  const { execFile } = await import("node:child_process");
  const { promisify } = await import("node:util");
  const { mkdtemp, writeFile, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const path = await import("node:path");
  const directory = await mkdtemp(
    path.join(tmpdir(), "nutdeli-browser-reset-"),
  );
  const file = path.join(directory, "reset.json");
  try {
    await page.goto("/admin/password");
    await expect(page).toHaveURL(/\/admin\/login$/);
    await page.getByLabel("Tên đăng nhập").fill("password-owner");
    await page.getByLabel(/^Mật khẩu/).fill(password);
    await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await writeFile(
      file,
      JSON.stringify({ username: "password-owner", password: replacement }),
      { mode: 0o600 },
    );
    await promisify(execFile)(process.execPath, [
      "--env-file=.env.test",
      "--import",
      "tsx",
      "scripts/reset-admin-password.ts",
      "--file",
      file,
    ]);
    await page.reload();
    await expect(page).toHaveURL(/\/admin\/login\?expired=1$/);
    await expect(page.getByRole("main").getByRole("alert")).toContainText(
      "Phiên làm việc đã hết hạn",
    );
    expect((await page.request.get("/api/admin/session")).status()).toBe(401);
    await page.getByLabel("Tên đăng nhập").fill("password-owner");
    await page.getByLabel(/^Mật khẩu/).fill(replacement);
    await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
    await expect(page).toHaveURL(/\/admin$/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
