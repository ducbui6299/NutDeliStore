// Real compiled-server persistence acceptance. Only the dedicated test database
// may receive synthetic purchases. Development smoke remains read-only.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { randomBytes, createHash } from "node:crypto";
import path from "node:path";
import { chromium } from "@playwright/test";
import { MongoClient } from "mongodb";
import { hash, argon2id } from "argon2";
if (!/^nutdeli_test(?:_|$)/.test(process.env.MONGODB_DB ?? ""))
  throw new Error("Persistence acceptance requires an isolated test database");
const root = process.cwd();
const api = "http://127.0.0.1:" + Number(process.env.API_PORT);
const web = "http://127.0.0.1:" + Number(process.env.TEST_WEB_PORT);
assert.equal(process.env.WEB_ORIGIN, web);
const children = new Set();
let browser;
const client = new MongoClient(process.env.MONGODB_URI);
const username = "persistence-" + randomBytes(5).toString("hex");
const password = randomBytes(24).toString("base64url");
function launch(args, cwd = root, env = process.env) {
  const child = spawn(process.execPath, args, {
    cwd,
    env,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  children.add(child);
  // Application logs contain only event names/IDs; never print request data.
  child.stdout.on("data", () => {});
  child.stderr.on("data", () => {});
  return child;
}
async function run(args, cwd = root) {
  const child = launch(args, cwd, { ...process.env, API_INTERNAL_URL: api });
  const [code] = await once(child, "exit");
  children.delete(child);
  assert.equal(code, 0, "Acceptance subprocess must succeed: " + args[0]);
}
async function stop() {
  for (const child of [...children].reverse()) {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill();
      await Promise.race([
        once(child, "exit"),
        new Promise((_, reject) =>
          setTimeout(
            () => reject(new Error("Owned server did not stop")),
            10000,
          ),
        ),
      ]);
    }
    children.delete(child);
  }
}
async function ready(url) {
  for (let n = 0; n < 100; n++) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      /* bounded startup retry */
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("Compiled acceptance server did not start");
}
async function start() {
  launch(["--env-file=.env.test", "apps/api/dist/server.js"]);
  await ready(api + "/api/health");
  launch(
    [
      path.join(root, "node_modules/next/dist/bin/next"),
      "start",
      "--hostname",
      "127.0.0.1",
      "--port",
      String(process.env.TEST_WEB_PORT),
    ],
    path.join(root, "apps/web"),
    { ...process.env, API_INTERNAL_URL: api },
  );
  await ready(web);
}
async function json(url, options) {
  const response = await fetch(url, options);
  assert.ok(response.ok, "HTTP acceptance response " + response.status);
  return response.json();
}
async function signIn() {
  const response = await fetch(api + "/api/admin/login", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: web,
      "X-CSRF-Token": "login",
    },
    body: JSON.stringify({ username, password }),
  });
  assert.equal(response.status, 200);
  return response.headers.get("set-cookie").split(";")[0];
}
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
try {
  for (const origin of [api, web]) {
    let occupied = false;
    try {
      await fetch(origin);
      occupied = true;
    } catch {
      /* free */
    }
    assert.equal(occupied, false, "Dedicated acceptance ports must be free");
  }
  await client.connect();
  const db = client.db(process.env.MONGODB_DB);
  // Explicit isolation guard above precedes this test-only fixture cleanup.
  for (const name of [
    "products",
    "categories",
    "orders",
    "settings",
    "admins",
    "adminSessions",
    "adminLoginAttempts",
  ])
    await db.collection(name).deleteMany({});
  await db
    .collection("admins")
    .insertOne({
      username,
      passwordHash: await hash(password, { type: argon2id }),
      authVersion: 1,
    });
  await run([
    "--env-file=.env.test",
    "--import",
    "tsx",
    "scripts/seed-demo.ts",
  ]);
  await start();
  const pageProducts = await json(api + "/api/products?limit=20");
  const product = await json(api + "/api/products/" + pageProducts.items[0].id);
  const lines = [
    {
      productId: product.id,
      variantId: product.variants.find(
        (v) => v.mode === "in-stock" && v.available,
      ).id,
      quantity: 1,
    },
  ];
  const quote = await json(api + "/api/cart/quote", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ lines }),
  });
  const receiptSecret = randomBytes(32).toString("hex");
  const request = {
    lines,
    recipient: {
      name: "Khách thử persistence",
      phone: "0901234567",
      address: "12 Đường thử, Thành phố thử",
    },
    acceptedFingerprint: quote.fingerprint,
    attemptKey: randomBytes(32).toString("hex"),
    receiptSecret,
  };
  const order = await json(api + "/api/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
  const cookie = await signIn();
  const snapshot = async () => {
    const settings = await json(api + "/api/settings");
    const publicProduct = await json(api + "/api/products/" + product.id);
    const adminProduct = await json(api + "/api/admin/products/" + product.id, {
      headers: { Cookie: cookie },
    });
    const receipt = await json(api + "/api/orders/" + order.code, {
      headers: { "X-Receipt-Secret": receiptSecret },
    });
    const media = [];
    for (const image of publicProduct.gallery) {
      const response = await fetch(web + image.url);
      assert.equal(response.status, 200);
      media.push(digest(Buffer.from(await response.arrayBuffer())));
    }
    return { settings, publicProduct, adminProduct, receipt, media };
  };
  const before = await snapshot();
  browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", () => errors.push("browser error"));
  await page.goto(web + "/products/" + product.id);
  assert.equal(
    await page
      .getByRole("heading", { name: product.name, exact: true })
      .textContent(),
    product.name,
  );
  await page.goto(web + "/admin/login");
  await page.getByLabel("Tên đăng nhập").fill(username);
  await page.getByLabel(/^Mật khẩu/).fill(password);
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await page.waitForURL(web + "/admin");
  await page.goto(web + "/admin/orders");
  await page
    .getByRole("button", { name: "Xem " + order.code, exact: true })
    .click();
  await page
    .getByRole("dialog", { name: "Chi tiết đơn hàng", exact: true })
    .waitFor();
  assert.deepEqual(errors, []);
  await browser.close();
  browser = undefined;
  await stop();
  // Both actual production outputs are rebuilt while servers are stopped.
  await run([
    path.join(root, "node_modules/typescript/bin/tsc"),
    "-p",
    "apps/api/tsconfig.json",
  ]);
  await run(
    [path.join(root, "node_modules/next/dist/bin/next"), "build"],
    path.join(root, "apps/web"),
  );
  await start();
  assert.deepEqual(
    await snapshot(),
    before,
    "HTTP Product/stock, Order, settings and served image bytes survive actual stop/build/start",
  );
  const retried = await json(api + "/api/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
  assert.equal(retried.code, order.code);
  assert.deepEqual(
    await snapshot(),
    before,
    "Retry after restart creates no new deduction",
  );
  assert.equal(
    (await json(api + "/api/admin/orders", { headers: { Cookie: cookie } }))
      .total,
    1,
  );
  console.log(
    "PASS compiled API + production browser admin/customer access, actual stop/build/start, identical HTTP Product/Order/settings/media hashes, persisted session and duplicate retry (one Order). Test database/media only.",
  );
} finally {
  await browser?.close();
  await stop();
  await client.close();
}
